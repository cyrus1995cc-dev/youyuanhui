import {test} from 'node:test';
import assert from 'node:assert/strict';
import {migrate,openDatabase,type Database,type Query} from '../apps/server/database.ts';
import {CarnivalService} from '../apps/server/service.ts';

const at=Date.UTC(2026,11,15);
async function fixture(check:(db:Database,service:CarnivalService)=>Promise<void>){
  const db=await openDatabase(':memory:');
  try{
    await migrate(db);
    await check(db,new CarnivalService(db,()=>at));
  } finally {await db.close();}
}

test('the participant list includes every employee and orders matching names by id',()=>fixture(async(db,service)=>{
  await db.query(`INSERT INTO carnival_employees (id,name,created_at)
    SELECT 'user-'||LPAD(i::text,3,'0'),'同名同事',$1 FROM generate_series(501,1,-1) AS i`,[at]);
  const summary=await service.summary();
  assert.equal(summary.participants,501);
  assert.equal(summary.people.length,501);
  assert.deepEqual(summary.people.map(p=>p.id),Array.from({length:501},(_,i)=>'user-'+String(i+1).padStart(3,'0')));
}));

test('an inventory edit during an event read cannot mix the old activity with the new stock',()=>fixture(async(db,service)=>{
  const before=await service.event();
  const gifts=before.gifts.map((g,i)=>({...g,total:i===0?1:0}));
  let changed=false;
  const other=new CarnivalService({...db,query:async(sql,params)=>{
    const result=await db.query(sql,params);
    if(!changed){
      changed=true;
      await service.configureGifts(gifts,true,'管理员');
    }
    return result;
  }},()=>at);
  const during=await other.event();
  assert.deepEqual(during,before);
  const after=await other.event();
  assert.equal(after.total,1);
  assert.equal(after.paused,true);
  assert.equal(after.gifts.reduce((n,g)=>n+g.total,0),1);
}));

test('a failed re-login keeps the previous session, concurrent successful logins leave a single session',()=>fixture(async(db,service)=>{
  const invited=await service.invite('  轮班同事  ');
  const first=await service.login(invited.invite);
  const failProfile=(query:Query):Query=>async(sql,params)=>{
    if(sql.includes('AS allocation'))throw new Error('simulated profile error');
    return query(sql,params);
  };
  const broken=new CarnivalService({...db,query:failProfile(db.query),
    transaction:fn=>db.transaction(query=>fn(failProfile(query)))},()=>at);
  await assert.rejects(broken.login(invited.invite),/profile error/);
  assert.equal(await service.authenticate(first.token),invited.id);
  assert.equal(first.profile.name,invited.name);
  const logins=await Promise.all(Array.from({length:4},()=>service.login(invited.invite)));
  await assert.rejects(service.authenticate(first.token),/登录已过期/);
  const replies=await Promise.allSettled(logins.map(r=>service.authenticate(r.token)));
  assert.equal(replies.filter(r=>r.status==='fulfilled').length,1);
}));

test('invalid or missing pause flags cannot silently reopen the activity or alter stock',()=>fixture(async(_db,service)=>{
  const stock=await service.giftStock();
  await service.configureGifts(stock,true,'管理员');
  const before=await service.event();
  await assert.rejects(service.configureGifts(stock,undefined as unknown as boolean,'管理员'),/暂停/);
  await assert.rejects(service.configure(0,'false' as unknown as boolean,'管理员'),/暂停/);
  assert.deepEqual(await service.event(),before);
}));

test('inventory audit records the saved name and remaining stock, not stale form fields',()=>fixture(async(db,service)=>{
  const form=await service.giftStock();
  form[0].name='  新年礼物  ';
  form[0].total++;
  await service.configureGifts(form,true,'管理员');
  const {rows:[edit]}=await db.query("SELECT detail FROM carnival_audit WHERE action='configure-gifts'");
  assert.deepEqual(edit.detail.after,await service.giftStock());
  assert.equal(edit.detail.paused,true);
}));
