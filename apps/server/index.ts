import {gameRulesVersion} from '../../packages/rules.ts';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { performance, monitorEventLoopDelay } from 'node:perf_hooks';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { openDatabase, migrate } from './database.ts';
import { CarnivalService, ServiceError } from './service.ts';
import { CarnivalRoom, configureRoom, nearNpc, revokeEmployeeSeats } from './room.ts';
import { CarnivalRequestLimits } from './request-limits.ts';
import type { Action, GameId } from '../../packages/protocol.ts';
import { drawsCsv } from './gift-export.ts';

const production = process.env.NODE_ENV === 'production';
// Validate the deployment before opening a database or running migrations.
if (production && !process.env.DATABASE_URL?.startsWith('postgres')) throw new Error('正式活动必须配置独立 PostgreSQL DATABASE_URL');
if (production && !process.env.ADMIN_KEY) throw new Error('正式活动必须配置 ADMIN_KEY');
const database = await openDatabase(); await migrate(database);
const service = new CarnivalService(database); configureRoom(service);
let adminKey = process.env.ADMIN_KEY;
if (!adminKey) {
  await mkdir('.local-data', { recursive: true });
  adminKey = await readFile('.local-data/admin-key.txt', 'utf8').catch(() => '');
  if (!adminKey) { adminKey = randomBytes(24).toString('base64url'); await writeFile('.local-data/admin-key.txt', adminKey, { mode: 0o600 }); }
}
const app = Fastify({ logger: true, bodyLimit: 250_000 });
const origins = (process.env.ALLOWED_ORIGIN || '').split(',').filter(Boolean);
await app.register(cors, { origin: production ? origins : true });
app.setErrorHandler((error, _request, reply) => {
  const e=error as Error & {statusCode?:number};
  if(!(e instanceof ServiceError))app.log.error(e);
  // Unexpected failures can include an interrupted commit. Do not describe
  // them to the gift and redemption clients as an invalid request.
  const status=e instanceof ServiceError?e.status:e.statusCode&&e.statusCode>=400&&e.statusCode<600?e.statusCode:500;
  reply.status(status).send({error:e instanceof ServiceError||!production?e.message:'请求未完成，请稍后重试'});
});
const rates = new CarnivalRequestLimits();
app.addHook('onRequest', async (request, reply) => {
  if(!rates.allow(request.ip,request.routeOptions.url))return reply.status(429).send({error:'操作有点快，请稍等片刻'});
});
const cleanRates = setInterval(()=>rates.clean(),120_000); cleanRates.unref();
async function employee(request: { headers: { authorization?: string } }) { return service.authenticate(request.headers.authorization?.replace(/^Bearer /, '') || ''); }
function admin(request: { headers: Record<string, unknown> }) { const value = Buffer.from(String(request.headers['x-admin-key'] || '')), expected = Buffer.from(adminKey!); if (value.length !== expected.length || !timingSafeEqual(value, expected)) throw new ServiceError('管理密钥不正确', 403); }
app.get('/api/health', async () => ({ ok: true, storage: database.mode, demo: (await service.event()).demo }));
if (process.env.NODE_ENV === 'test') { const delay = monitorEventLoopDelay({ resolution: 20 }); delay.enable(); let last = performance.eventLoopUtilization(); app.get('/api/test-metrics', async () => { const utilization = performance.eventLoopUtilization(last); last = performance.eventLoopUtilization(); const value = { utilization: utilization.utilization, delayP99Ms: delay.percentile(99) / 1e6, rssMiB: process.memoryUsage().rss / 1024 / 1024 }; delay.reset(); return value; }); }
app.get('/api/event', () => service.event());
app.post<{ Body: { name: string; attempt?:string } }>('/api/demo-login', async request => service.demoLogin(request.body?.name,request.body?.attempt));
app.post<{ Body: { invite: string } }>('/api/login', async request => {
  const result=await service.login(request.body?.invite);
  revokeEmployeeSeats(result.profile.id);
  return result;
});
app.get('/api/me', async request => service.profile(await employee(request)));
app.post('/api/gifts/compose',async request=>service.compose(await employee(request)));
app.post<{ Body: { game: GameId; practice?: boolean; rulesVersion?:number;resumable?:boolean } }>('/api/challenges/start', async request => { const id = await employee(request);if(request.body.rulesVersion!==gameRulesVersion(request.body.game))throw new ServiceError('游园会玩法已更新，请刷新页面后再开始挑战',409); if (!nearNpc(id, request.body.game)) throw new ServiceError('请先走到对应 NPC 身边，再开始这场奇遇'); return service.start(id, request.body.game, request.body.practice === true,request.body.resumable===true); });
app.post<{Params:{id:string};Body:{action:import('../../packages/challenge-clock.ts').ChallengeClockAction}}>('/api/challenges/:id/clock',async request=>service.challengeClock(await employee(request),request.params.id,request.body.action));
app.post<{ Params: { id: string }; Body: { actions: Action[] } }>('/api/challenges/:id/finish', async request => service.finish(await employee(request), request.params.id, request.body.actions));
app.get('/api/admin/summary', async request => { admin(request); return service.summary(); });
app.get('/api/admin/drop-records',async request=>{admin(request);return service.dropRecords();});
app.post<{Body:import('../../packages/protocol.ts').DropPolicy}>('/api/admin/drops',async request=>{admin(request);return service.configureDrops(request.body,'管理员');});
app.post<{Body:{gifts:{id:string;name:string;total:number}[];paused:boolean}}>('/api/admin/gifts',async request=>{admin(request);return service.configureGifts(request.body.gifts,request.body.paused,'管理员');});
app.post<{Body:{search?:string;giftId?:string}}>('/api/admin/draws',async request=>{admin(request);return{records:await service.drawRecords(request.body.search||'',request.body.giftId||'')};});
app.post<{Body:{search?:string;giftId?:string}}>('/api/admin/draws/export',async request=>{admin(request);return{csv:drawsCsv(await service.drawRecords(request.body.search||'',request.body.giftId||'')),fileName:'九吨双旦礼物中奖记录.csv'};});
app.post<{ Body: { total: number; paused: boolean } }>('/api/admin/configure', async request => { admin(request); return service.configure(request.body.total, request.body.paused, '管理员'); });
app.post<{ Body: { name: string } }>('/api/admin/invite', async request => { admin(request); return service.invite(String(request.body.name || '')); });
app.post<{ Body: { code: string } }>('/api/admin/redeem', async request => { admin(request); return service.redeem(request.body.code, '现场核销员'); });
const host = process.env.HOST || '0.0.0.0';
// A scheduled opening can put hundreds of first connections in the accept queue.
const connectionBacklog=1024;
await app.listen({ port: Number(process.env.PORT || 3190), host, backlog: connectionBacklog });
// One signal handler must close the room, HTTP server and database in order.
const realtime = new Server({ transport: new WebSocketTransport(), greet: false, gracefullyShutdown: false });
realtime.define('carnival', CarnivalRoom);
await realtime.listen(Number(process.env.REALTIME_PORT || 3191), host, connectionBacklog);
console.log(`九吨圣诞游园会服务就绪 · ${database.mode} · ${process.env.ADMIN_KEY?'使用环境变量 ADMIN_KEY':'管理密钥保存在 .local-data/admin-key.txt'}`);
let closing = false;
async function close() { if (closing) return; closing = true; await realtime.gracefullyShutdown(false); await app.close(); await database.close(); process.exit(0); }
process.on('SIGTERM', close); process.on('SIGINT', close);
