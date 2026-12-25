import {test} from 'node:test';
import assert from 'node:assert/strict';
import {migrate,openDatabase} from '../apps/server/database.ts';
import {CarnivalService} from '../apps/server/service.ts';
import {type Action} from '../packages/protocol.ts';
import {evaluate,jumpObstacles,jumpState} from '../packages/rules.ts';
import {snowMelody} from '../apps/web/minigames/jumper-melody.ts';
import {gateCue,gateCueStart} from '../apps/web/minigames/jumper-gate.ts';
import {jumperScreenX} from '../apps/web/minigames/jumper-renderer.ts';

function play(seed:number,jumpOnly=false){
  const actions:Action[]=[];
  for(const obstacle of jumpObstacles(seed)){
    if(obstacle.kind==='gate'&&!jumpOnly){
      actions.push({type:'slide',t:obstacle.hitAt-800});
    }else{
      actions.push({type:'jump',t:obstacle.hitAt-430},{type:'release',t:obstacle.hitAt+105});
    }
  }
  return actions;
}

test('low gates require the sled and never point the player at high notes',()=>{
  for(let seed=1;seed<=100;seed++){
    const gates=jumpObstacles(seed).filter(o=>o.kind==='gate');
    const notes=snowMelody(seed).notes;
    for(const gate of gates){
      const group=notes.filter(note=>Math.abs(note.at-gate.hitAt)<600);
      assert.equal(group.length,3);
      assert.ok(group.every(note=>note.low));
    }
    const clear=evaluate('pack',seed,play(seed),45000);
    assert.equal(clear.lives,2);
    assert.equal(clear.passed,true);
    const hit=jumpState(seed,play(seed,true),45000);
    assert.deepEqual(hit.hits,gates.slice(0,2).map(g=>g.id));
    assert.equal(hit.lives,0);
  }
});

test('sled timing is checked at the gate, and jumping cancels the slide',()=>{
  const seed=71;
  const t=jumpObstacles(seed)[1].hitAt;
  const first=play(seed).slice(0,2);
  const slide=(at:number)=>({type:'slide',t:at});
  const lives=(...more:Action[])=>jumpState(seed,[...first,...more],t).lives;
  assert.equal(lives(slide(t-1799)),2);
  assert.equal(lives(slide(t-1800)),1);
  assert.equal(lives(slide(t+1)),1);
  assert.equal(lives(slide(t-800),{type:'jump',t:t-400}),1);
});

test('the cue asks for a second tap if the current ride expires before the arch',()=>{
  const seed=5,course=jumpObstacles(seed),gate=course[1];
  const start=gateCueStart(course,gate);
  const actions=play(seed).slice(0,2);
  const cue=(t:number)=>gateCue(seed,actions,t,jumpState(seed,actions,t));
  assert.equal(cue(start-1),null);
  assert.equal(cue(start),'go');
  actions.push({type:'slide',t:gate.hitAt-1800});
  assert.equal(jumpState(seed,actions,start).sliding,true);
  assert.equal(cue(start),'retry');
  assert.equal(cue(gate.hitAt),'miss');
  actions.push({type:'slide',t:start});
  assert.equal(cue(start),'ready');
  assert.equal(cue(gate.hitAt),null);
  assert.equal(jumpState(seed,actions,gate.hitAt).lives,2);
});

test('every slide cue appears after the previous obstacle and gives time for a single tap',()=>{
  for(let seed=1;seed<=100;seed++){
    const course=jumpObstacles(seed);
    const actions=play(seed).filter(a=>a.type!=='slide');
    for(const gate of course.filter(o=>o.kind==='gate')){
      const start=gateCueStart(course,gate);
      assert.ok(start>course[gate.id-1].hitAt);
      assert.ok(gate.hitAt-start>=1000);
      actions.push({type:'slide',t:start});
    }
    actions.sort((a,b)=>a.t-b.t);
    assert.equal(jumpState(seed,actions,45000).lives,2);
  }
});

test('the runner always advances, with no mid-course camera jolts',()=>{
  let last=jumperScreenX(0);
  for(let t=10;t<=45000;t+=10){
    const x=jumperScreenX(t);
    assert.ok(x>last);
    if(t>2400&&t<42600)assert.ok(x-last<.05);
    last=x;
  }
  assert.ok(last>500&&last<580);
});

test('the server settles saved v2 jump rounds and tracks new v3 results separately',async()=>{
  const db=await openDatabase(':memory:');
  try{
    await migrate(db);
    let now=Date.UTC(2026,11,1);
    const service=new CarnivalService(db,()=>now);
    const {id}=await service.invite('雪谷验收');
    const old=await service.start(id,'pack');
    await db.query('UPDATE carnival_challenges SET rules_version=2 WHERE id=$1',[old.id]);
    now+=45000;
    assert.equal((await service.finish(id,old.id,play(old.seed,true))).passed,true);
    const current=await service.start(id,'pack');
    assert.equal(current.rulesVersion,3);
    now+=45000;
    const result=await service.finish(id,current.id,play(current.seed));
    assert.equal(result.passed,true);
    const profile=await service.profile(id);
    assert.deepEqual(profile.records,[{game:'pack',score:450,version:3,rounds:1,passed:1}]);
  }finally{await db.close();}
});
