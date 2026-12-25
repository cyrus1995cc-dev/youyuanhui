import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_BOUNDS} from '../packages/protocol.ts';
import {OBSTACLES,onParkGround,WORLD_SPAWN,LANDMARKS} from '../packages/park.ts';
import {walkable,route} from '../packages/navigation.ts';
import {ResidentRoutePlanner} from '../apps/web/resident-route-planner.ts';
import {residentRoamPlan} from '../apps/web/resident-roaming.ts';
import {residentHomes} from '../apps/web/resident-distribution.ts';
import {RESIDENT_CAST} from '../apps/web/resident-cast.ts';

test('spatial obstacle lookup preserves full geometry at random probes and every solid boundary',()=>{
 const reference=(x:number,y:number)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=WORLD_BOUNDS.left&&x<=WORLD_BOUNDS.right&&y>=WORLD_BOUNDS.top&&y<=WORLD_BOUNDS.bottom&&onParkGround(x,y)&&!OBSTACLES.some(o=>((x-o.x)/o.rx)**2+((y-o.y)/o.ry)**2<=1);
 let seed=4442;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<30000;i++){const x=random()*6000-200,y=random()*6000-200;assert.equal(walkable(x,y),reference(x,y));}
 for(const o of OBSTACLES)for(let i=0;i<64;i++)for(const radius of [.999,1,1.001]){const angle=i*Math.PI/32,x=o.x+Math.cos(angle)*o.rx*radius,y=o.y+Math.sin(angle)*o.ry*radius;assert.equal(walkable(x,y),reference(x,y));}
 for(const x of [NaN,Infinity,-Infinity])assert.equal(walkable(x,100),false);
});
test('grid cache preserves route results across clearances and cannot retain a mutated path',()=>{
 const target=LANDMARKS.find(p=>p.id==='castle')!,expected=route(WORLD_SPAWN,target),again=route(WORLD_SPAWN,target);assert.deepEqual(again,expected);assert.ok(expected.length);
 again[0].x=-100;assert.deepEqual(route(WORLD_SPAWN,target),expected);
 for(const clearance of [0,18,32,40,48,64,18,48])assert.deepEqual(route(WORLD_SPAWN,target,clearance),route(WORLD_SPAWN,target,clearance));
 for(const value of [NaN,Infinity,-1])assert.deepEqual(route(WORLD_SPAWN,target,value),[]);
});
test('resident worker accepts one job, ignores stale replies, and never calls back after disposal',()=>{
 const OldWorker=globalThis.Worker;let fake:FakeWorker;
 class FakeWorker{onmessage:((event:any)=>void)|null=null;onerror:((event:any)=>void)|null=null;terminated=false;job:any;constructor(){fake=this;}postMessage(job:any){this.job=job;}terminate(){this.terminated=true;}}
 globalThis.Worker=FakeWorker as any;
 try{
  const planner=new ResidentRoutePlanner(),from=[...residentHomes(Object.keys(RESIDENT_CAST)).values()][0],args:Parameters<typeof residentRoamPlan>=[from,from,1,0];let received:any=null;
  assert.ok(planner.plan(args,path=>{received=path;}));assert.equal(planner.plan(args,()=>{}),false);assert.ok(planner.busy);
  fake!.onmessage!({data:{id:999,path:[]}});assert.equal(received,null);assert.ok(planner.busy);
  const expected=residentRoamPlan(...args);fake!.onmessage!({data:{id:fake!.job.id,path:expected}});assert.deepEqual(received,expected);assert.equal(planner.busy,false);
  planner.plan(args,()=>{throw Error('disposed callback');});const late=fake!.onmessage!;planner.destroy();assert.ok(fake!.terminated);late({data:{id:fake!.job.id,path:[]}});assert.equal(planner.busy,false);assert.equal(planner.plan(args,()=>{}),false);
 }finally{globalThis.Worker=OldWorker;}
});
test('failed worker uses the identical resident planner and releases its pending request',()=>{
 const OldWorker=globalThis.Worker;let fake:any;
 class BrokenWorker{onmessage:any;onerror:any;constructor(){fake=this;}postMessage(){}terminate(){}}
 globalThis.Worker=BrokenWorker as any;
 try{const planner=new ResidentRoutePlanner(),from=[...residentHomes(Object.keys(RESIDENT_CAST)).values()][1],args:Parameters<typeof residentRoamPlan>=[from,from,1,0];let result:any;
  planner.plan(args,path=>result=path);fake.onerror({preventDefault(){}});assert.deepEqual(result,residentRoamPlan(...args));assert.equal(planner.busy,false);planner.destroy();
 }finally{globalThis.Worker=OldWorker;}
});
