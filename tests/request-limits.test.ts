import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CarnivalRequestLimits} from '../apps/server/request-limits.ts';

test('shared office traffic can start, finish and redeem while 350 players poll and replay',()=>{
  const limits=new CarnivalRequestLimits();
  let total=0;
  function request(path:string){
    assert.ok(limits.allow('office','/api/'+path,0),path);
    total++;
  }
  for(let player=0;player<350;player++){
    request('event');request('login');
    for(let n=0;n<3;n++){request('me');request('event');}
    for(let n=0;n<5;n++){
      request('challenges/start');request('challenges/:id/clock');request('challenges/:id/finish');
      request('me');request('event');
    }
    request('gifts/compose');request('event');request('admin/redeem');request('admin/summary');request('admin/draws');
  }
  assert.equal(total,13300);
});

test('limits still apply to burst traffic and recover independently of redemption and new logins',()=>{
  const limits=new CarnivalRequestLimits();
  for(let i=0;i<5000;i++)assert.ok(limits.allow('office','/api/event',0));
  assert.equal(limits.allow('office','/api/event',59999),false);
  assert.ok(limits.allow('other','/api/event',59999));
  for(let i=0;i<1000;i++)assert.ok(limits.allow('office',i%2?'/api/demo-login':'/api/login',20000));
  assert.equal(limits.allow('office','/api/login',59999),false);
  assert.ok(limits.allow('office','/api/admin/redeem',59999));
  limits.clean(60000);
  assert.ok(limits.allow('office','/api/event',60000));
  assert.equal(limits.allow('office','/api/demo-login',60000),false);
  assert.ok(limits.allow('office','/api/demo-login',80000));
});
