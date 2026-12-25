import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Client, type Room } from '@colyseus/sdk';
import { decodeMotion } from '../packages/network.ts';
import { NEARBY_PLAYER_LIMIT } from '../packages/presence.ts';

const count = Number(process.env.LOAD_CLIENTS || 350), seconds = Number(process.env.LOAD_SECONDS || 30);
const apiPort=process.env.LOAD_API_PORT||'3290',wsPort=process.env.LOAD_WS_PORT||'3291',api = 'http://127.0.0.1:'+apiPort, ws = 'ws://127.0.0.1:'+wsPort;
const child = spawn(process.execPath, ['--import', 'tsx', 'apps/server/index.ts'], { cwd: process.cwd(), windowsHide: true, env: { ...process.env, PORT: apiPort, REALTIME_PORT: wsPort, HOST: '127.0.0.1', DATABASE_URL: ':memory:', NODE_ENV: 'test' }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverOutput = ''; child.stdout.on('data', data => { serverOutput = (serverOutput + data.toString()).slice(-15000); }); child.stderr.on('data', data => { serverOutput = (serverOutput + data.toString()).slice(-15000); });
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const rooms: Room[] = [], latencies: number[] = [], intervals: number[] = [], roomTokens = new Map<Room,string>();
let received = 0, payloadBytes = 0, maxOnline = 0, errors = 0, maxPeers = 0, maxMoves = 0, emotes = 0, removals = 0;
let shadowFrames=0;const greetingBurst=process.env.LOAD_GREETING_BURST==='1';let customGreetings=0;
const peers = new Map<Room, Set<string>>(), online = new Map<Room, number>(), positions = new Map<Room, { x: number; y: number }>();
function observe(room: Room) {
  rooms.push(room); const visible = new Set<string>(); peers.set(room, visible); let last = 0;
  room.onMessage('welcome', (data:{crowd?:boolean}) => {visible.clear();if(data.crowd===true)errors++;});
  room.onMessage('crowd',()=>{shadowFrames++;errors++;});
  room.onMessage('emote', (data: { id: string;value:string;text?:string }) => { emotes++;payloadBytes+=Buffer.byteLength(JSON.stringify(data));if(data.value==='custom'){customGreetings++;if(!data.text||data.text.length>48)errors++;} if (data.id !== room.sessionId && !visible.has(data.id) && data.id !== (room as any)._parkSelf) errors++; });
  room.onMessage('presence', (data: any) => {
    payloadBytes += Buffer.byteLength(JSON.stringify(data));
    for (const id of data.remove) { visible.delete(id); removals++; }
    for (const p of data.players) visible.add(p.id);
    maxPeers = Math.max(maxPeers, visible.size); if (visible.size > NEARBY_PLAYER_LIMIT) errors++;
  });
  room.onMessage('positions', (bytes: Uint8Array) => {
    const data = decodeMotion(bytes), now = performance.now(); (room as any)._parkSelf = data.self.id;
    if (last) intervals.push(now - last); last = now; received++; payloadBytes += bytes.byteLength;
    maxOnline = Math.max(maxOnline, data.online); online.set(room, data.online); positions.set(room, data.self);
    maxMoves = Math.max(maxMoves, data.moves.length);
    if (data.moves.length > NEARBY_PLAYER_LIMIT || data.moves.some(([id]) => !visible.has(id)) || visible.has(data.self.id)) errors++;
  });
  room.onMessage('pong', (sent: number) => latencies.push(performance.now() - sent));
  room.onError(() => errors++);room.send('resync');
}
const output = resolve(process.env.LOAD_OUT||'test-results/load-solid'); await mkdir(output, { recursive: true });
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(api + '/api/health')).ok) break; } catch {} await sleep(150); }
  console.log(`Connecting ${count} real clients to an isolated test event...`);
  const started = performance.now();
  for (let offset = 0; offset < count; offset += 25) {
    await Promise.all(Array.from({ length: Math.min(25, count - offset) }, async (_, j) => {
      const index = offset + j, response = await fetch(api + '/api/demo-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: `load-${index}` }) });
      if (!response.ok) throw new Error(`Login ${response.status}`); const { token } = await response.json() as { token: string };
      const room = await new Client(ws).joinOrCreate('carnival', { token }); roomTokens.set(room,token);observe(room);
    }));
  }
  const connectionSeconds = (performance.now() - started) / 1000; console.log(`Connected ${rooms.length} clients in ${connectionSeconds.toFixed(2)}s. Moving for ${seconds}s...`);
  await fetch(api + '/api/test-metrics'); const initialUtilization = performance.eventLoopUtilization();
  let tick = 0; const timer = setInterval(() => { tick++; for (let i = 0; i < rooms.length; i++) { const angle = (i % 20) / 20 * Math.PI * 2 + tick / 50; rooms[i].send('move', { dx: Math.cos(angle), dy: Math.sin(angle) }); if (tick % 5 === 0) { const p = positions.get(rooms[i]); if(p) rooms[i].send('viewport', { x:p.x-320,y:p.y-800,width:640,height:1400,crowd:i%2===0 }); } if (tick % 10 === 0 && i < 20) rooms[i].send('ping', performance.now()); if (tick % 50 === 0 && (greetingBurst||i%20===0)) rooms[i].send('emote',greetingBurst?{text:'伙伴'+i+'祝大家双旦快乐！'}:'wave'); } }, 100);
  const phase = performance.now(); await sleep(seconds * 1000); clearInterval(timer);
  const quantile = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))] || 0;
  const serverMetrics = await (await fetch(api + '/api/test-metrics')).json();
  for(const room of rooms)room.send('move',{dx:0,dy:0});
  const departed=rooms.pop()!;await departed.leave();peers.delete(departed);online.delete(departed);await sleep(1400);
  const sawLeave=online.get(rooms[0])===count-1;
  const rejoined=await new Client(ws).joinOrCreate('carnival',{token:roomTokens.get(departed)});observe(rejoined);await sleep(1400);
  const sawRejoin=online.get(rooms[0])===count;
  const report = { date: new Date().toISOString(), clients: rooms.length, uniqueRoomIds: [...new Set(rooms.map(r => r.roomId))], maxOnline, maxNearbyPeers:maxPeers, maxMovesPerFrame:maxMoves,shadowFrames, emotes, greetingBurst, customGreetings, removals, sawLeave,sawRejoin, durationSeconds: (performance.now() - phase) / 1000, connectionSeconds, snapshots: received, snapshotIntervalP95Ms: quantile(intervals, .95), roundTripP95Ms: quantile(latencies, .95), approximateApplicationPayloadMiB: payloadBytes / 1024 / 1024, errors, serverMetrics, harnessUtilization: performance.eventLoopUtilization(initialUtilization).utilization, scope: 'Local protocol test with real connections, up to 39 detailed peers, no shadow frames even for legacy requests, movement, camera AOI, nearby greetings, departure and re-entry. Not mobile rendering, Wi-Fi, weak-network, or long-duration acceptance.' };
  await writeFile(resolve(output, `${count}-clients.json`), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
  if (report.uniqueRoomIds.length !== 1 || maxOnline < count || errors || maxPeers>NEARBY_PLAYER_LIMIT || maxPeers<Math.min(30,count-1) || shadowFrames || !sawLeave || !sawRejoin || !removals || !emotes || report.snapshotIntervalP95Ms > 300) process.exitCode = 1;
} catch (error) { console.error(error); console.error(serverOutput); process.exitCode = 1; }
finally { await Promise.all(rooms.map(room => room.leave().catch(() => {}))); child.kill(); }
