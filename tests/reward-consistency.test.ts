import {test} from 'node:test';
import assert from 'node:assert/strict';
import {migrate,openDatabase} from '../apps/server/database.ts';
import {CarnivalService} from '../apps/server/service.ts';
import {memoryDeck} from '../packages/rules.ts';

function matchingPairs(seed:number) {
  return memoryDeck(seed).map((pair,value)=>({pair,value})).sort((a,b)=>a.pair-b.pair)
    .map(({value},i)=>({type:'flip',value,t:500+i*400}));
}

test('pausing new challenges and editing inventory preserves the in-flight round and its original policy',async()=>{
  const db=await openDatabase(':memory:');
  try{
    await migrate(db);
    let now=Date.UTC(2026,11,15);
    const service=new CarnivalService(db,()=>now,()=>0,()=>.5);
    const {id}=await service.invite('中途休息');
    const round=await service.start(id,'memory',false,true);
    await service.challengeClock(id,round.id,'begin');
    now+=2500;
    await service.challengeClock(id,round.id,'pause');
    now+=10000;
    assert.equal((await service.challengeClock(id,round.id,'pause')).elapsed,2500);
    const gifts=(await service.giftStock()).map((g,i)=>({...g,total:i===0?1:0}));
    await service.configureGifts(gifts,true,'管理员');
    await service.configureDrops({...round.rewardPolicy!,rate:5},'管理员');
    await assert.rejects(service.start(id,'memory'),/暂未开放/);
    const resumed=await service.challengeClock(id,round.id,'resume');
    assert.equal(resumed.remainingMs,50000);
    now+=6000;
    assert.equal((await service.challengeClock(id,round.id,'resume')).elapsed,8500);
    const result=await service.finish(id,round.id,matchingPairs(round.seed));
    assert.equal(result.drop.kind,'new');
    assert.deepEqual(result.drop.policy,round.rewardPolicy);
    assert.deepEqual(await service.finish(id,round.id,[]),result);
    await assert.rejects(service.configure(0,false,'管理员'),/已有 1 份资格/);
    await service.configureGifts(gifts,false,'管理员');
    const next=await service.start(id,'memory',false,true);
    assert.equal(next.rewardPolicy?.rate,5);
    await service.challengeClock(id,next.id,'begin');
    now+=9000;
    await service.challengeClock(id,next.id,'pause');
    now+=60000;
    await assert.rejects(service.challengeClock(id,next.id,'resume'),/60秒/);
    await assert.rejects(service.finish(id,next.id,matchingPairs(next.seed)),/60秒/);
    assert.equal((await service.profile(id)).pieces.length,1);
    assert.equal((await service.dropRecords()).length,1);
  } finally {await db.close();}
});

test('the locked settlement instant governs the deadline, award, drop and finish timestamps',async()=>{
  const db=await openDatabase(':memory:');
  try{
    await migrate(db);
    let now=Date.UTC(2026,11,15);
    const service=new CarnivalService(db,()=>now++,()=>0,()=>0);
    const {id}=await service.invite('最后一局');
    const round=await service.start(id,'memory');
    const deadline=now+9000;
    await db.query('UPDATE carnival_activity SET deadline=$1 WHERE id=1',[deadline]);
    now=deadline;
    const result=await service.finish(id,round.id,matchingPairs(round.seed));
    assert.equal(result.piece,'A');
    const {rows:[log]}=await db.query(`SELECT c.finished_at,l.created_at AS dropped,a.created_at AS awarded
      FROM carnival_challenges c JOIN carnival_drop_log l ON l.challenge_id=c.id
      JOIN carnival_awards a ON a.employee_id=c.employee_id WHERE c.id=$1`,[round.id]);
    assert.deepEqual(log,{finished_at:deadline,dropped:deadline,awarded:deadline});
    await assert.rejects(service.start(id,'memory'),/暂未开放/);
    assert.deepEqual(await service.finish(id,round.id,[]),result);
  } finally {await db.close();}
});

test('profile and available stock agree when an unused reservation expires',async()=>{
  const db=await openDatabase(':memory:');
  try{
    await migrate(db);
    let now=Date.UTC(2026,11,15);
    const service=new CarnivalService(db,()=>now);
    await service.configure(1,false,'测试');
    const first=await service.invite('初次入园'),other=await service.invite('下一位');
    await service.start(first.id,'memory');
    now+=4*60000;
    await service.start(first.id,'memory');
    now+=60000;
    assert.equal((await service.event()).available,0);
    assert.equal((await service.profile(first.id)).allocation,'temporary');
    now++;
    assert.equal((await service.event()).available,1);
    assert.equal((await service.profile(first.id)).allocation,null);
    assert.equal((await service.start(other.id,'memory')).eligible,true);
    assert.equal((await service.start(first.id,'memory')).eligible,false);
  } finally {await db.close();}
});

test('concurrent retries settle each real round, gift and redemption exactly once',async()=>{
  const db=await openDatabase(':memory:');
  try{
    await migrate(db);
    let now=Date.UTC(2026,11,15),rolls=0;
    // Advance for every read, as a real transaction can cross millisecond boundaries.
    const service=new CarnivalService(db,()=>now++,()=>0,()=>{rolls++;return .99;});
    const {id}=await service.invite('重复通关');
    for(let i=0;i<5;i++){
      const round=await service.start(id,'memory');
      now+=9000;
      const results=await Promise.all(Array.from({length:4},()=>service.finish(id,round.id,matchingPairs(round.seed))));
      assert.equal(results[0].passed,true);
      assert.equal(results[0].drop.kind,i===0?'none':'new');
      for(const result of results)assert.deepEqual(result,results[0]);
      assert.equal((await service.profile(id)).pieces.length,i);
    }
    assert.equal(rolls,10);
    assert.equal((await service.dropRecords()).length,5);
    now+=6*60000;
    const profile=await service.profile(id);
    assert.equal(profile.allocation,'complete');
    assert.equal(profile.dropProgress?.misses,1);
    const draws=await Promise.all(Array.from({length:5},()=>service.compose(id)));
    for(const draw of draws)assert.deepEqual(draw,draws[0]);
    assert.equal((await service.event()).drawn,1);
    const claims=await Promise.all(Array.from({length:5},()=>service.redeem(draws[0].redemption.code,'测试')));
    assert.equal(claims.filter(c=>!c.alreadyRedeemed).length,1);
    const [record]=await service.drawRecords();
    for(const claim of claims)assert.equal(claim.redeemedAt,record.redeemed_at);
    assert.equal((await service.event()).redeemed,1);
    const audit=await db.query("SELECT action FROM carnival_audit WHERE action IN ('compose-gift','redeem') ORDER BY action");
    assert.deepEqual(audit.rows,[{action:'compose-gift'},{action:'redeem'}]);
  } finally {await db.close();}
});

test('production reports invite-only mode even when the stored activity still has its demo flag',async()=>{
  const db=await openDatabase(':memory:');
  const previous=process.env.NODE_ENV;
  try{
    await migrate(db);
    let now=Date.UTC(2026,11,15);
    process.env.NODE_ENV='production';
    const service=new CarnivalService(db,()=>now);
    await assert.rejects(()=>service.demoLogin('体验模式'),/邀请码/);
    assert.equal((await service.event()).demo,false);
    const {invite}=await service.invite('正式参与');
    const {profile}=await service.login(invite);
    const round=await service.start(profile.id,'memory',true);
    now+=9000;
    const result=await service.finish(profile.id,round.id,matchingPairs(round.seed));
    assert.equal(result.demo,false);
    assert.equal(result.piece,null);
    assert.equal((await db.query('SELECT demo FROM carnival_activity WHERE id=1')).rows[0].demo,true);
  } finally {
    if(previous===undefined)delete process.env.NODE_ENV;
    else process.env.NODE_ENV=previous;
    await db.close();
  }
});
