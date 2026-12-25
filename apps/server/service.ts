import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { PIECES, gameInfo, type Action, type Challenge, type EventInfo, type GameId, type Profile, type GiftStock, type GiftDraw, type DrawRecord, type DropPolicy, type DropProgress } from '../../packages/protocol.ts';
import { evaluate, RULES_VERSION, gameRulesVersion } from '../../packages/rules.ts';
import {evaluate as evaluateV2} from '../../packages/rules-v2.ts';
import {evaluate as evaluateV3} from '../../packages/rules-v3.ts';
import { evaluate as evaluateLegacy } from '../../packages/rules-v1.ts';
import {decideDrop} from '../../packages/drops.ts';
import type { Database, Query } from './database.ts';
import {CHALLENGE_READY_MS,CHALLENGE_PAUSE_MS,newChallengeClock,changeChallengeClock,challengeClockReply,type ChallengeClockAction,type ChallengeClock} from '../../packages/challenge-clock.ts';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const giftRows='SELECT id,name,total,allocated,total-allocated AS remaining FROM carnival_gift_types ORDER BY id';
const policyRow='SELECT version,rate,pity,duplicates,max_misses AS "maxMisses" FROM carnival_drop_config WHERE id=1';
const participantRows=`SELECT e.id,e.name, COUNT(a.piece)::int AS pieces,r.code,r.redeemed_at
  FROM carnival_employees e
  LEFT JOIN carnival_awards a ON e.id=a.employee_id
  LEFT JOIN carnival_redemptions r ON e.id=r.employee_id
  GROUP BY e.id,e.name,r.code,r.redeemed_at ORDER BY e.name,e.id`;
type Participant={id:string;name:string;pieces:number;code:string|null;redeemed_at:number|null};
export class ServiceError extends Error { constructor(message: string, public status = 400) { super(message); } }

export class CarnivalService {
  constructor(public db: Database, private now: () => number = Date.now, private randomTicket:(max:number)=>number=max=>randomInt(max), private dropRandom:()=>number=()=>randomInt(1_000_000_000)/1_000_000_000) {}
  // The persisted activity may have been initialized in a different environment.
  private get allowsDemo(){return process.env.NODE_ENV!=='production';}
  private async activity(query: Query) { const r = await query('SELECT * FROM carnival_activity WHERE id=1 FOR UPDATE'); return r.rows[0]; }
  private async expire(query: Query) { await query(`DELETE FROM carnival_allocations WHERE status='temporary' AND reserved_until < $1`, [this.now()]); }

  private async activitySnapshot(includePeople:boolean) {
    // Read all figures at one database snapshot even during a stock edit,
    // draw or redemption. Public polling never reads the employee list.
    const at=this.now();
    const {rows:[a]}=await this.db.query(`SELECT a.*,
      (SELECT COUNT(*)::int FROM carnival_allocations WHERE status <> 'temporary' OR reserved_until >= $1) AS allocated,
      (SELECT COUNT(*)::int FROM carnival_redemptions WHERE redeemed_at IS NOT NULL) AS redeemed,
      (SELECT json_agg(g) FROM (${giftRows}) g) AS gifts,
      (SELECT row_to_json(d) FROM (${policyRow}) d) AS policy
      ${includePeople?`,(SELECT json_agg(p) FROM (${participantRows}) p) AS people`:''}
      FROM carnival_activity a WHERE id=1`, [at]);
    const gifts:GiftStock[]=a.gifts??[],people:Participant[]=a.people??[];
    const event:EventInfo={
      title:'九吨奇遇记',demo:this.allowsDemo&&a.demo,total:a.total,
      available:Math.max(0,a.total-a.allocated),active:a.allocated,redeemed:a.redeemed,
      paused:a.paused||Number(a.deadline)<at,dropPolicy:a.policy,gifts,
      drawn:gifts.reduce((n,g)=>n+g.allocated,0),
    };
    return {event,participants:people.length,people};
  }
  async event():Promise<EventInfo>{return (await this.activitySnapshot(false)).event;}
  async giftStock(query:Query=this.db.query):Promise<GiftStock[]>{return(await query(giftRows)).rows;}

  async demoLogin(name: string, attempt?: string) {
    if (!this.allowsDemo || !(await this.db.query('SELECT demo FROM carnival_activity WHERE id=1')).rows[0]?.demo) throw new ServiceError('正式活动请使用员工邀请码', 403);
    name = String(name || '').trim().slice(0, 12) || '九吨游园客';
    // A lost response can trigger one retry. Keep the same demo player for
    // the same random click ID while keeping separate visits independent.
    const id = typeof attempt==='string'&&/^[a-f0-9]{32}$/.test(attempt)?hash('demo-visit:'+attempt).slice(0,32):randomUUID();
    await this.db.query(`INSERT INTO carnival_employees (id,name,created_at) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`, [id, name, this.now()]);
    return this.issueSession(id);
  }
  async login(invite: string) {
    const result = await this.db.query('SELECT id FROM carnival_employees WHERE invite_hash=$1', [hash(String(invite).trim())]);
    if (!result.rows[0]) throw new ServiceError('邀请码不正确，请检查后重试', 401);
    return this.issueSession(result.rows[0].id);
  }
  async invite(name: string) {
    name=name.trim().slice(0,24);
    if (!name) throw new ServiceError('请填写员工姓名');
    const id = randomUUID(), invite = randomBytes(18).toString('base64url');
    await this.db.query(`INSERT INTO carnival_employees (id,name,invite_hash,created_at) VALUES ($1,$2,$3,$4)`, [id, name, hash(invite), this.now()]);
    return { id, name, invite };
  }
  async issueSession(employee: string) {
    const token = randomBytes(32).toString('base64url');
    return this.db.transaction(async query => {
      // Lock this employee before replacing their session, including on
      // simultaneous first logins when there is no existing session to lock.
      const profile=await this.readProfile(employee,query,true);
      await query('DELETE FROM carnival_sessions WHERE employee_id=$1', [employee]);
      await query('INSERT INTO carnival_sessions VALUES ($1,$2,$3)', [hash(token), employee, this.now() + 7 * 86400_000]);
      return {token,profile};
    });
  }
  async sessionIdentity(token: string): Promise<{id:string;name:string}> {
    if (!token || token.length > 180) throw new ServiceError('请重新登录', 401);
    const result = await this.db.query('SELECT e.id,e.name FROM carnival_sessions s JOIN carnival_employees e ON e.id=s.employee_id WHERE s.token_hash=$1 AND s.expires_at>$2', [hash(token), this.now()]);
    if (!result.rows[0]) throw new ServiceError('登录已过期，请重新进入', 401);
    return result.rows[0];
  }
  async authenticate(token: string): Promise<string> {return (await this.sessionIdentity(token)).id;}
  async profile(id:string):Promise<Profile>{return this.readProfile(id,this.db.query,false);}
  private async readProfile(id: string,query:Query,forLogin:boolean): Promise<Profile> {
    // Use one database round trip and one consistent snapshot for entry.
    const {rows:[p]}=await query(`
      SELECT e.id,e.name,a.status AS allocation,r.code,r.redeemed_at,g.gift_id,g.gift_name,g.drawn_at,
        d.dry,d.duplicates,d.revision,d.misses,
        ARRAY(SELECT piece FROM carnival_awards WHERE employee_id=$1 ORDER BY created_at) AS pieces,
        ARRAY(SELECT game_id FROM carnival_challenges WHERE employee_id=$1 AND practice=FALSE AND response->>'passed'='true'
              UNION SELECT game_id FROM carnival_awards WHERE employee_id=$1) AS completed,
        COALESCE((SELECT json_agg(stats) FROM (
          SELECT game_id AS game,rules_version AS version,MAX((response->>'score')::int)::int AS score,
            COUNT(*)::int AS rounds,COUNT(*) FILTER(WHERE response->>'passed'='true')::int AS passed
          FROM carnival_challenges WHERE employee_id=$1 AND practice=FALSE
            AND rules_version=CASE WHEN game_id='runner' THEN $3::int WHEN game_id='snow' THEN $4::int WHEN game_id='pack' THEN $6::int ELSE $2::int END
            AND response ? 'score' AND NOT(response ? 'abandoned')
          GROUP BY game_id,rules_version
        ) stats),'[]'::json) AS records
      FROM carnival_employees e
        LEFT JOIN carnival_allocations a ON a.employee_id=e.id
          AND (a.status <> 'temporary' OR a.reserved_until >= $5)
        LEFT JOIN carnival_redemptions r ON r.employee_id=e.id
        LEFT JOIN carnival_gift_assignments g ON g.employee_id=e.id
        LEFT JOIN carnival_drop_progress d ON d.employee_id=e.id
      WHERE e.id=$1 ${forLogin?'FOR UPDATE OF e':''}`,[id,RULES_VERSION,gameRulesVersion('runner'),gameRulesVersion('snow'),this.now(),gameRulesVersion('pack')]);
    if(!p)throw new ServiceError('员工账户不存在',404);
    return{id:p.id,name:p.name,records:p.records,pieces:p.pieces,completed:p.completed,
      dropProgress:{dry:p.dry??0,duplicates:p.duplicates??0,revision:p.revision??0,misses:p.misses??0},
      allocation:p.allocation,gift:p.gift_id?{id:p.gift_id,name:p.gift_name,drawnAt:Number(p.drawn_at)}:null,
      redemption:p.code?{code:p.code,redeemed:!!p.redeemed_at}:null};
  }

  async start(employee: string, game: GameId, practice = false,resumable=false): Promise<Challenge> {
    const info = gameInfo(game);
    return this.db.transaction(async query => {
      const activity = await this.activity(query); await this.expire(query);
      if (activity.paused || Number(activity.deadline) < this.now()) throw new ServiceError('集图活动暂未开放，稍后再来看看');
      // Reopening starts a fresh challenge; the employee's allocation is reused.
      await query(`UPDATE carnival_challenges SET response=$2::jsonb,finished_at=$3 WHERE employee_id=$1 AND response IS NULL`, [employee, JSON.stringify({ abandoned: true, passed: false }), this.now()]);
      const awards = await query('SELECT game_id FROM carnival_awards WHERE employee_id=$1', [employee]);
      
      let allocation = (await query(`SELECT * FROM carnival_allocations WHERE employee_id=$1`, [employee])).rows[0];
      if (!practice && !allocation && awards.rows.length < 4) {
        const count = await query('SELECT COUNT(*)::int AS count FROM carnival_allocations');
        if (count.rows[0].count < activity.total) {
          allocation = { status: 'temporary' };
          await query(`INSERT INTO carnival_allocations VALUES ($1,'temporary',$2,$3)`, [employee, this.now() + 5 * 60_000, this.now()]);
        }
      }
      const eligible = !practice && !!allocation && awards.rows.length < 4;
      const policy=await this.dropPolicy(query);
      const challenge: Challenge = {rulesVersion:gameRulesVersion(game),rewardPolicy:policy, id: randomUUID(), game, seed: randomInt(1, 2 ** 30), startedAt: this.now(), duration: info.duration, eligible, practice,...resumable?{resumable:true}:{} };
      await query(`INSERT INTO carnival_challenges (id,employee_id,game_id,seed,started_at,eligible,practice,rules_version,reward_policy,resume_clock) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb)`, [challenge.id, employee, game, challenge.seed, challenge.startedAt, eligible, practice,gameRulesVersion(game),JSON.stringify(policy),resumable?JSON.stringify(newChallengeClock()):null]);
      return challenge;
    });
  }

  async challengeClock(employee:string,id:string,action:ChallengeClockAction){
    return this.db.transaction(async query=>{
      const result=await query('SELECT * FROM carnival_challenges WHERE id=$1 AND employee_id=$2 FOR UPDATE',[id,employee]),round=result.rows[0];
      if(!round)throw new ServiceError('挑战不存在，请重新开始',404);
      if(round.response)throw new ServiceError('本局已经结束，请返回后重新挑战。',409);
      if(!round.resume_clock)throw new ServiceError('本局不支持恢复，请返回后重新挑战。',409);
      const now=this.now(),clock=round.resume_clock as ChallengeClock;
      if(!clock.started&&now-Number(round.started_at)>CHALLENGE_READY_MS)throw new ServiceError('摊位准备时间较长，请返回后重新挑战。',409);
      if(now-Number(round.started_at)>(gameInfo(round.game_id).duration*1000+CHALLENGE_READY_MS+CHALLENGE_PAUSE_MS))throw new ServiceError('本次挑战已超时，请重新开始',409);
      let next:ChallengeClock;try{next=changeChallengeClock(clock,action,now);}catch(error){throw new ServiceError((error as Error).message,409);}
      await query('UPDATE carnival_challenges SET resume_clock=$2::jsonb WHERE id=$1',[id,JSON.stringify(next)]);
      return challengeClockReply(next,now);
    });
  }

  async finish(employee: string, id: string, actions: Action[]) {
    return this.db.transaction(async query => {
      const activity = await this.activity(query);
      const result = await query(`SELECT * FROM carnival_challenges WHERE id=$1 AND employee_id=$2 FOR UPDATE`, [id, employee]);
      const c = result.rows[0]; if (!c) throw new ServiceError('挑战不存在，请重新开始', 404);
      if (c.response) return c.response;
      const legacy=c.rules_version===1, old=({catch:[30,100],spot:[60,5],memory:[60,6],runner:[35,350],pack:[45,10],snow:[30,10]} as Record<string,number[]>)[c.game_id];
      // The activity and round are both locked. Use a single instant for
      // replay, eligibility and the resulting records, even at the deadline.
      const settledAt=this.now(),wallElapsed=settledAt-Number(c.started_at);
      const clock=c.resume_clock as ChallengeClock|null,info=legacy?{duration:old[0],target:old[1]}:gameInfo(c.game_id);
      if(clock&&!clock.started&&wallElapsed>CHALLENGE_READY_MS)throw new ServiceError('摊位准备时间较长，请返回后重新挑战。',409);
      if(wallElapsed>info.duration*1000+CHALLENGE_READY_MS+(clock?CHALLENGE_PAUSE_MS:0))throw new ServiceError('本次挑战已超时，请重新开始');
      const timing=clock&&challengeClockReply(clock,settledAt);
      if(timing?.paused&&timing.remainingMs===0)throw new ServiceError('本局累计休息已满60秒，请返回后重新挑战。',409);
      if(clock&&(!clock.started||clock.activeAt===null))throw new ServiceError('请先恢复本局，再确认挑战结果。',409);
      const elapsed=timing?.elapsed??wallElapsed;
      if (!Array.isArray(actions)) throw new ServiceError('挑战记录不完整');
      const replay = (legacy?evaluateLegacy:c.rules_version===2&&['runner','snow','pack'].includes(c.game_id)?evaluateV2:c.rules_version===3&&c.game_id==='runner'?evaluateV3:evaluate)(c.game_id, Number(c.seed), actions, Math.min(elapsed, info.duration * 1000));
      // Prevent unrealistically fast puzzle submissions, even if all IDs are forged.
      if (replay.passed && elapsed < 1800) throw new ServiceError('挑战记录过短，请正常完成小游戏');
      let piece:string|null=null,drop:ReturnType<typeof decideDrop>|null=null;
      const allocation=(await query('SELECT * FROM carnival_allocations WHERE employee_id=$1',[employee])).rows[0];
      const awards=(await query('SELECT piece,game_id FROM carnival_awards WHERE employee_id=$1',[employee])).rows;
      const collectionComplete=PIECES.every(piece=>awards.some(a=>a.piece===piece));
      const eligible=c.eligible&&allocation&&Number(allocation.reserved_until)>=settledAt&&Number(activity.deadline)>=settledAt;
      if(replay.passed&&eligible){
        if(awards.length<4){
          if(legacy){if(!awards.some(a=>a.game_id===c.game_id))piece=PIECES.find(p=>!awards.some(a=>a.piece===p))!;}
          else{
            await query('INSERT INTO carnival_drop_progress(employee_id) VALUES($1) ON CONFLICT(employee_id) DO NOTHING',[employee]);
            const state=(await query('SELECT dry,duplicates,revision,misses FROM carnival_drop_progress WHERE employee_id=$1 FOR UPDATE',[employee])).rows[0];
            drop=decideDrop(awards.map(a=>a.piece),state,c.reward_policy||await this.dropPolicy(query),this.dropRandom(),this.dropRandom());
            piece=drop.kind==='new'?drop.piece:drop.converted;
            await query('UPDATE carnival_drop_progress SET dry=$2,duplicates=$3,revision=$4,misses=$5 WHERE employee_id=$1',[employee,drop.progress.dry,drop.progress.duplicates,drop.progress.revision,drop.policy.maxMisses!=null?drop.progress.misses:state.misses+Number(drop.kind==='none'||drop.kind==='duplicate')]);
            await query('INSERT INTO carnival_drop_log VALUES($1,$2,$3::jsonb,$4)',[id,employee,JSON.stringify(drop),settledAt]);
          }
          if(piece){await query('INSERT INTO carnival_awards VALUES($1,$2,$3,$4)',[employee,c.game_id,piece,settledAt]);await query('UPDATE carnival_allocations SET status=$2,reserved_until=$3 WHERE employee_id=$1',[employee,awards.length===3?'complete':'active',activity.deadline]);}
        }
      }
      const message=drop?.policy.maxMisses!=null&&(drop.kind==='none'||drop.kind==='duplicate')?'这次'+(drop.kind==='none'?'轮空了':'抽到了重复拼图')+'，本轮集图的唯一一次未补新片已用完，接下来每次正式通关都会获得一张随机缺片。':drop?.kind==='duplicate'?`这次收到了重复拼图 ${drop.piece}，星屑已累计 ${drop.progress.duplicates}/${drop.policy.duplicates}。`:drop?.kind==='none'?`这次未掉落拼图，幸运保底已累计 ${drop.progress.dry}/${drop.policy.pity}。`:drop?.kind==='conversion'?'重复星屑凑齐，已自动补上一块缺少的拼图！':piece?'一块新的幸运拼图，收好啦！':replay.passed?collectionComplete?'拼图已集齐，本局不再掉落拼图。可以继续挑战，每人仅可合成一份双旦礼物。':c.practice?'练习完成，正式挑战也来试试吧':eligible?'挑战完成，继续享受游园吧':'挑战完成，本局没有集图资格；可以重新开启正式挑战查看资格。':'差一点点，再来一次就更熟练了';
      // Only replayed, completed official rounds enter personal records. No score-submission API.
      const previous=c.practice?null:(await query("SELECT MAX((response->>'score')::int)::int AS best FROM carnival_challenges WHERE employee_id=$1 AND game_id=$2 AND rules_version=$3 AND practice=FALSE AND response ? 'score' AND NOT(response ? 'abandoned')",[employee,c.game_id,c.rules_version])).rows[0].best;
      const record=c.practice?undefined:{best:Math.max(previous??replay.score,replay.score),previous,isBest:previous===null||replay.score>previous,version:c.rules_version};
      const response={passed:replay.passed,score:replay.score,target:info.target,piece,drop,demo:this.allowsDemo&&activity.demo,message,...record?{record}:{}};
      await query(`UPDATE carnival_challenges SET response=$2::jsonb,finished_at=$3 WHERE id=$1`, [id, JSON.stringify(response), settledAt]);
      return response;
    });
  }

  async dropPolicy(query:Query=this.db.query):Promise<DropPolicy>{return (await query(policyRow)).rows[0];}
  async dropRecords(){return(await this.db.query('SELECT e.name,c.game_id AS game,l.result,l.created_at AS at FROM carnival_drop_log l JOIN carnival_employees e ON e.id=l.employee_id JOIN carnival_challenges c ON c.id=l.challenge_id ORDER BY l.created_at DESC,l.challenge_id LIMIT 200')).rows.map(r=>({...r,at:Number(r.at)}));}
  async configureDrops(value:DropPolicy,operator:string){
    if(!value||!Number.isInteger(value.rate)||value.rate<5||value.rate>100||!Number.isInteger(value.pity)||value.pity<0||value.pity>5||!Number.isInteger(value.duplicates)||value.duplicates<1||value.duplicates>8)throw new ServiceError('掉落率应为 5–100%，未掉保底应为 0–5 次，重复兑换应为 1–8 张');
    return this.db.transaction(async query=>{await this.activity(query);const before=await this.dropPolicy(query);await query('UPDATE carnival_drop_config SET version=version+1,rate=$1,pity=$2,duplicates=$3,max_misses=1 WHERE id=1',[value.rate,value.pity,value.duplicates]);const after=await this.dropPolicy(query);await query('INSERT INTO carnival_audit VALUES($1,$2,$3,$4::jsonb,$5)',[randomUUID(),'configure-drops',operator,JSON.stringify({before,after}),this.now()]);return after;});
  }
  async compose(employee:string):Promise<GiftDraw>{
    return this.db.transaction(async query=>{
      const activity=await this.activity(query);
      const existing=(await query(`SELECT g.gift_id,g.gift_name,g.drawn_at,r.code,r.redeemed_at FROM carnival_gift_assignments g JOIN carnival_redemptions r ON r.employee_id=g.employee_id WHERE g.employee_id=$1`,[employee])).rows[0];
      if(existing)return{gift:{id:existing.gift_id,name:existing.gift_name,drawnAt:Number(existing.drawn_at)},redemption:{code:existing.code,redeemed:!!existing.redeemed_at}};
      if(activity.paused||Number(activity.deadline)<this.now())throw new ServiceError('礼物合成暂未开放，已收集的拼图会保留',409);
      const awards=(await query('SELECT piece FROM carnival_awards WHERE employee_id=$1',[employee])).rows;
      if(!PIECES.every(piece=>awards.some(a=>a.piece===piece)))throw new ServiceError('集齐四张不同的拼图后才能合成礼物',409);
      const allocation=(await query(`SELECT status FROM carnival_allocations WHERE employee_id=$1`,[employee])).rows[0];
      if(allocation?.status!=='complete')throw new ServiceError('没有可用的礼物合成资格，请联系工作人员',409);
      const legacy=(await query('SELECT * FROM carnival_redemptions WHERE employee_id=$1',[employee])).rows[0];
      if(legacy?.redeemed_at)throw new ServiceError('这份历史兑奖记录已领取，请联系工作人员核对礼物，不能再次抽取',409);
      const gifts=(await query('SELECT id,name,total-allocated AS remaining FROM carnival_gift_types WHERE total>allocated ORDER BY id FOR UPDATE')).rows;
      const remaining=gifts.reduce((n,g)=>n+g.remaining,0);if(!remaining)throw new ServiceError('礼物已全部合成完，拼图和记录会保留，请联系工作人员',409);
      let ticket=this.randomTicket(remaining);
      if(!Number.isInteger(ticket)||ticket<0||ticket>=remaining)throw new Error('Invalid random ticket');
      const selected=gifts.find(g=>{if(ticket<g.remaining)return true;ticket-=g.remaining;return false;})!;
      const updated=await query('UPDATE carnival_gift_types SET allocated=allocated+1 WHERE id=$1 AND allocated<total RETURNING id',[selected.id]);
      if(!updated.rows.length)throw new ServiceError('礼物库存刚刚变化，请重试合成',409);
      const drawnAt=this.now(),code=legacy?.code||'JD-'+randomBytes(6).toString('hex').toUpperCase();
      await query('INSERT INTO carnival_gift_assignments VALUES ($1,$2,$3,$4)',[employee,selected.id,selected.name,drawnAt]);
      await query('INSERT INTO carnival_redemptions (employee_id,code) VALUES ($1,$2) ON CONFLICT(employee_id) DO NOTHING',[employee,code]);
      await query(`INSERT INTO carnival_audit VALUES ($1,'compose-gift',$2,$3::jsonb,$4)`,[randomUUID(),employee,JSON.stringify({employee,giftId:selected.id,giftName:selected.name,code,remaining:selected.remaining-1}),drawnAt]);
      return{gift:{id:selected.id,name:selected.name,drawnAt},redemption:{code,redeemed:false}};
    });
  }
  async configureGifts(gifts:{id:string;name:string;total:number}[],paused:boolean,operator:string){
    if(typeof paused!=='boolean')throw new ServiceError('请确认活动暂停状态');
    if(!Array.isArray(gifts)||gifts.length<1||gifts.length>100)throw new ServiceError('请配置 1—100 类礼物');
    const ids=new Set<string>();
    for(const g of gifts){if(!g||typeof g.id!=='string'||!/^gift-[a-zA-Z0-9-]{1,60}$/.test(g.id)||ids.has(g.id)||typeof g.name!=='string'||!g.name.trim()||g.name.trim().length>100||!Number.isInteger(g.total)||g.total<0||g.total>10000)throw new ServiceError('礼物名称不能为空，份数应为 0—10000 的整数，品类编号不能重复');ids.add(g.id);}
    const total=gifts.reduce((n,g)=>n+g.total,0);if(total>10000)throw new ServiceError('礼物总份数不能超过 10000');
    return this.db.transaction(async query=>{
      await this.activity(query);await this.expire(query);const before=await this.giftStock(query);
      for(const old of before){const next=gifts.find(g=>g.id===old.id);if(!next)throw new ServiceError('历史礼物品类不能删除，可将总份数调整为已合成份数');if(next.total<old.allocated)throw new ServiceError(`${old.name}已合成 ${old.allocated} 份，总份数不能低于已合成份数`);}
      const count=(await query('SELECT COUNT(*)::int AS count FROM carnival_allocations')).rows[0].count;
      if(total<count)throw new ServiceError(`已有 ${count} 份资格被保留，库存不能低于这个数量`);
      for(const g of gifts)await query('INSERT INTO carnival_gift_types (id,name,total,updated_at) VALUES ($1,$2,$3,$4) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,total=EXCLUDED.total,updated_at=EXCLUDED.updated_at',[g.id,g.name.trim(),g.total,this.now()]);
      await query('UPDATE carnival_activity SET total=$1,paused=$2 WHERE id=1',[total,paused]);
      const after=await this.giftStock(query);
      await query(`INSERT INTO carnival_audit VALUES ($1,'configure-gifts',$2,$3::jsonb,$4)`,[randomUUID(),operator,JSON.stringify({before,after,paused}),this.now()]);return{ok:true};
    });
  }
  async drawRecords(search='',giftId=''):Promise<DrawRecord[]>{
    if(typeof search!=='string'||search.length>100||typeof giftId!=='string'||giftId.length>80)throw new ServiceError('查询条件过长');
    const result=await this.db.query(`SELECT e.id AS employee_id,e.name,g.gift_id,g.gift_name,g.drawn_at,r.code,r.redeemed_at FROM carnival_gift_assignments g JOIN carnival_employees e ON e.id=g.employee_id JOIN carnival_redemptions r ON r.employee_id=e.id WHERE ($1='' OR e.name ILIKE '%'||$1||'%' OR g.gift_name ILIKE '%'||$1||'%' OR r.code ILIKE '%'||$1||'%') AND ($2='' OR g.gift_id=$2) ORDER BY g.drawn_at DESC,e.id`,[search.trim(),giftId]);
    return result.rows.map(r=>({...r,drawn_at:Number(r.drawn_at),redeemed_at:r.redeemed_at===null?null:Number(r.redeemed_at)}));
  }
  async summary(){return this.activitySnapshot(true);}
  async configure(total: number, paused: boolean, operator: string) {
    if(typeof paused!=='boolean')throw new ServiceError('请确认活动暂停状态');
    if (!Number.isInteger(total) || total < 0 || total > 10000) throw new ServiceError('礼物份数应为 0—10000 的整数');
    return this.db.transaction(async query => { await this.activity(query); await this.expire(query); const count = (await query('SELECT COUNT(*)::int AS count FROM carnival_allocations')).rows[0].count; if (total < count) throw new ServiceError(`已有 ${count} 份资格被保留，库存不能低于这个数量`);const stock=(await query('SELECT SUM(total)::int AS total FROM carnival_gift_types')).rows[0].total;if(total>stock)throw new ServiceError('资格上限不能超过礼物实际总库存'); await query('UPDATE carnival_activity SET total=$1,paused=$2 WHERE id=1', [total, !!paused]); await query(`INSERT INTO carnival_audit VALUES ($1,'configure',$2,$3::jsonb,$4)`, [randomUUID(), operator, JSON.stringify({ total, paused }), this.now()]); return { ok: true }; });
  }
  async redeem(code: string, operator: string) {
    return this.db.transaction(async query => {
      await this.activity(query);
      const {rows:[row]} = await query(`SELECT r.*,e.name,g.gift_name FROM carnival_redemptions r
        JOIN carnival_employees e ON e.id=r.employee_id
        LEFT JOIN carnival_gift_assignments g ON g.employee_id=r.employee_id
        WHERE r.code=$1 FOR UPDATE OF r`, [String(code).trim().toUpperCase()]);
      if (!row) throw new ServiceError('未找到兑奖凭证，请核对兑奖码', 404);
      const details={name:row.name,giftName:row.gift_name};
      if (row.redeemed_at!==null) return {...details,alreadyRedeemed:true,redeemedAt:Number(row.redeemed_at)};
      if (!row.gift_name) throw new ServiceError('尚未合成具体礼物，请先在游戏内完成合成');
      const redeemedAt=this.now();
      await query('UPDATE carnival_redemptions SET redeemed_at=$2,operator=$3 WHERE code=$1', [row.code,redeemedAt,operator]);
      await query(`INSERT INTO carnival_audit VALUES ($1,'redeem',$2,$3::jsonb,$4)`, [randomUUID(),operator,JSON.stringify({code:row.code,employee:row.employee_id,giftName:row.gift_name}),redeemedAt]);
      return {...details,alreadyRedeemed:false,redeemedAt};
    });
  }
}
