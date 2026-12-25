import {test} from 'node:test';
import assert from 'node:assert/strict';
import {migrate,openDatabase} from '../apps/server/database.ts';
import {CarnivalService,ServiceError} from '../apps/server/service.ts';
import {gameRulesVersion} from '../packages/rules.ts';

test('a room can admit an invited player and login returns all saved progress',async()=>{
 const db=await openDatabase(':memory:');
 try{
  await migrate(db);
  const now=Date.UTC(2026,11,1),service=new CarnivalService(db,()=>now);
  const {id,invite}=await service.invite('并发验收入园');
  const gift=(await service.giftStock())[0];
  await db.query('INSERT INTO carnival_awards VALUES ($1,$2,$3,$4)',[id,'catch','A',now]);
  await db.query("INSERT INTO carnival_allocations VALUES ($1,'active',$2,$2)",[id,now]);
  await db.query('INSERT INTO carnival_redemptions VALUES ($1,$2,$3,$4)',[id,'TEST-2026',now,'验证']);
  await db.query('INSERT INTO carnival_gift_assignments VALUES ($1,$2,$3,$4)',[id,gift.id,gift.name,now]);
  await db.query('INSERT INTO carnival_drop_progress VALUES ($1,0,1,3,1)',[id]);
  await db.query("INSERT INTO carnival_challenges (id,employee_id,game_id,seed,started_at,eligible,practice,response,rules_version) VALUES ('verify',$1,'catch',1,$2,true,false,$3::jsonb,$4)",[id,now,JSON.stringify({score:123,passed:true}),gameRulesVersion('catch')]);
  const first=await service.login(invite);
  assert.deepEqual(await service.sessionIdentity(first.token),{id,name:'并发验收入园'});
  assert.deepEqual(first.profile,{
   id,name:'并发验收入园',pieces:['A'],completed:['catch'],records:[{game:'catch',version:gameRulesVersion('catch'),score:123,rounds:1,passed:1}],
   dropProgress:{dry:0,duplicates:1,revision:3,misses:1},allocation:'active',
   redemption:{code:'TEST-2026',redeemed:true},gift:{id:gift.id,name:gift.name,drawnAt:now},
  });
  const second=await service.login(invite);
  assert.deepEqual(second.profile,first.profile);
  await assert.rejects(()=>service.sessionIdentity(first.token),e=>e instanceof ServiceError&&e.status===401);
  const attempt='a'.repeat(32),a=await service.demoLogin('重试同一个玩家',attempt),b=await service.demoLogin('重试同一个玩家',attempt);
  assert.equal(a.profile.id,b.profile.id);
  assert.equal(await service.authenticate(b.token),a.profile.id);
 }finally{await db.close();}
});
