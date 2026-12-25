import assert from 'node:assert/strict';
import {test} from 'node:test';
import {GAMES,LANDMARKS,WALK_SPEED,WORLD_SPAWN} from '../packages/protocol.ts';
import {questArrival,RIDES} from '../packages/park.ts';
import {recoverWalkPoint,route,walkable,walkingSnapshot,walkStep} from '../packages/navigation.ts';
import {ATTRACTIONS,PARK_JUNCTIONS,directionTo,junctionDestinations,nearbyAttraction} from '../apps/web/park-discovery.ts';
import {SECRET_SPOTS,nearbySecret} from '../apps/web/park-secrets.ts';
import {PHOTO_SPOTS,photoSpotAt} from '../apps/web/photo-composition.ts';
import {ACTIVE_RESIDENT_IDS} from '../apps/web/resident-roster.ts';
import {residentHomes} from '../apps/web/resident-distribution.ts';
import {residentApproach} from '../apps/web/residents.ts';
import {CarnivalRoom} from '../apps/server/room.ts';
import {GUIDE_ARRIVAL_RADIUS,GUIDE_CORRECTION_RADIUS,GUIDE_SETTLE_MS,guideInput,planWalk,reachedGuideGoal,sendGuideInput} from '../apps/web/park-navigation.ts';

type Point={x:number;y:number};
const zero={x:0,y:0};
const gap=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const stall=GAMES.map(g=>({...questArrival(g),id:'game:'+g.id}));
const cases=[
 {...WORLD_SPAWN,id:'gate-spawn'},...stall,...LANDMARKS,
 ...SECRET_SPOTS.map(s=>({...s,id:'secret:'+s.id})),
 ...PHOTO_SPOTS.map(s=>({...s,id:'photo:'+s.id})),
 ...PARK_JUNCTIONS.map(s=>({...s.anchor,id:'junction:'+s.id})),
 {id:'east-rail-curb',x:5208,y:2444},{id:'west-road-edge',x:828,y:2692},{id:'west-road-bend',x:940,y:2692},
];
const move=(p:Point,input:Point,dt:number)=>walkStep(p,input.x*WALK_SPEED*dt,input.y*WALK_SPEED*dt);

test('the music stage blocks the rear flowerbed gap and both wings while the audience stays reachable',()=>{
 const north={x:1700,y:2900},west={x:1090,y:3445},east={x:2200,y:3445};
 const audience=LANDMARKS.find(p=>p.id==='stage')!;
 for(const p of [north,west,east,audience])assert.ok(walkable(p.x,p.y));
 assert.ok(walkStep(north,0,620).y<3200);
 assert.ok(walkStep(west,1100,0).x<1200);
 assert.ok(walkStep(east,-1100,0).x>2060);
 const crossing=planWalk(west,east);
 assert.ok(crossing&&crossing.path.some(p=>p.y>RIDES.stage.y||p.y<3200));
 for(const p of [north,west,east])assert.deepEqual(planWalk(p,audience)?.path.at(-1),audience);
 for(const p of [{x:1630,y:3410},{x:1700,y:3466},{x:1530,y:3445},{x:1730,y:3445}]){
  assert.equal(walkable(p.x,p.y),false);
  const safe=recoverWalkPoint(p);
  assert.ok(safe&&walkable(safe.x,safe.y));
  assert.deepEqual(walkingSnapshot(p),safe);
  assert.ok(planWalk(safe,audience));
 }
});

test('the east rail curb stays solid and a player stuck there returns to paving',()=>{
 const paintedCurb={x:5259,y:2444};
 assert.ok(!walkable(paintedCurb.x,paintedCurb.y),'The painted curb under the reported feet is solid');
 const safe=recoverWalkPoint(paintedCurb);
 assert.ok(safe&&safe.x<paintedCurb.x&&gap(paintedCurb,safe)<50);
 const walker={...paintedCurb,connected:true,skating:false,busy:false,inputAt:Date.now(),dx:0,dy:0,rev:0};
 const room={walkers:new Map([['player',walker]])};
 CarnivalRoom.prototype.step.call(room as unknown as CarnivalRoom,.05);
 assert.ok(walkable(walker.x,walker.y));assert.equal(walker.rev,1);
 walker.dx=-1;
 CarnivalRoom.prototype.step.call(room as unknown as CarnivalRoom,.05);
 assert.ok(walker.x<safe.x-15);
 const atEdge={x:5233.7,y:2444};
 assert.ok(walkable(atEdge.x,atEdge.y)&&!walkable(Math.round(atEdge.x),atEdge.y),'Raw rounding leaves the paving');
 const transmitted=walkingSnapshot(atEdge);
 assert.ok(walkable(transmitted.x,transmitted.y));
 const turn={x:5233,y:2431},after=walkStep(turn,0,17);
 assert.ok(!walkable(turn.x,turn.y+17)&&after.y>turn.y+10&&after.x<turn.x,'Slide past the inward bend instead of freezing');
 let p={x:5208,y:2444};
 for(let i=0;i<20;i++)p=walkStep(p,34,0);
 assert.ok(p.x<=atEdge.x+.12&&walkable(p.x,p.y),'Continuous input cannot walk towards the rail over the curb');
});

test('all guide anchors match their intended interaction, not another destination',()=>{
 for(const [i,g] of GAMES.entries())assert.ok(gap(stall[i],g)+GUIDE_ARRIVAL_RADIUS<145,g.id);
 for(const p of SECRET_SPOTS)assert.equal(nearbySecret(p)?.id,p.id);
 for(const p of PHOTO_SPOTS)assert.equal(photoSpotAt(p)?.id,p.id);
 for(const p of ATTRACTIONS)assert.equal(nearbyAttraction(p)?.id,p.id);
 for(const j of PARK_JUNCTIONS)for(const p of junctionDestinations(j))assert.ok(directionTo(j.anchor,p).reachable,j.id+'/'+p.id);
 const homes=residentHomes(ACTIVE_RESIDENT_IDS);
 for(const [id,home] of homes)for(const from of [WORLD_SPAWN,...PARK_JUNCTIONS.map(p=>p.anchor)]){
  const p=residentApproach(from,home);
  assert.ok(p&&gap(p,home)+GUIDE_ARRIVAL_RADIUS<145,id);
  assert.deepEqual(p.path.at(-1),{x:p.x,y:p.y},id);
 }
 assert.equal(planWalk(WORLD_SPAWN,RIDES.lake),null,'Solid ice is not a walking target');
 for(const edge of cases.slice(-2)){
  assert.equal(route(edge,stall[4]).length,0,'48 clearance blocks this paved lane');
  assert.deepEqual(planWalk(edge,stall[4])?.path.at(-1),stall[4],'Narrow route arrives at the selected stall');
 }
});

// Exercise the real steering against the authoritative 50 ms movement and
// 100 ms echo cadence, including slow frames and delayed packets.
function run(from:Point,to:Point,initial:ReturnType<typeof planWalk>,frameMs:number,lag:number){
 let path=initial?.path.slice()||[],p={x:from.x,y:from.y},s={...p},server={...p};
 let input=zero,sent=zero,lastSend=-Infinity,nextServer=50,nextEcho=100,nextNear=200;
 let blocked=0,wait:number|null=null,retries=0,recoveryLength=Infinity,lastReplan=-Infinity;
 const inputs:{at:number;v:Point}[]=[],echoes:{at:number;p:Point}[]=[];
 function replan(t:number,force=false){
  if(!force&&t-lastReplan<600)return true;
  const next=planWalk(p,to,initial?.clearance);if(!next)return false;
  path=next.path;blocked=0;wait=null;lastReplan=t;
  let length=0,point=p;for(const q of path){length+=gap(point,q);point=q;}
  if(length+100<recoveryLength){recoveryLength=length;retries=0;}
  else if(retries++>=3)return false;
  return true;
 }
 const failure=()=>({client:p,server,remaining:path.length,retries});
 if(!initial)return failure();
 for(let t=0;t<90000;t+=frameMs){
  while(nextServer<=t||nextEcho<=t){
   if(nextServer<=nextEcho){
    while(inputs[0]?.at<=nextServer)input=inputs.shift()!.v;
    s=move(s,input,.05);nextServer+=50;
   }else{echoes.push({at:nextEcho+lag,p:walkingSnapshot(s)});nextEcho+=100;}
  }
  while(echoes[0]?.at<=t){
   server=echoes.shift()!.p;
   if(gap(p,server)>GUIDE_CORRECTION_RADIUS){p={...server};if(!replan(t))return failure();}
  }
  const steer=guideInput(p,path,frameMs/1000),before=p,packet=steer??zero;
  p=move(p,packet,frameMs/1000);
  if(steer&&p===before){blocked+=frameMs;if(blocked>450&&!replan(t))return failure();}
  else blocked=0;
  if(sendGuideInput(sent,packet,t-lastSend)){inputs.push({at:t+lag,v:packet});sent=packet;lastSend=t;}
  if(t>nextNear){
   nextNear=t+200;
   if(!path.length){
    if(reachedGuideGoal(to,p,server))return null;
    if(wait===null)wait=t;
    else if(t-wait>=GUIDE_SETTLE_MS){p={...server};if(!replan(t,true))return failure();}
   }
  }
 }
 return failure();
}

test('walking reaches the selected stop across frame rates and connection delays',()=>{
 const failures=[];
 const profiles=[[16,10],[27,45],[58,85]];
 const origins=cases.filter((p,i)=>cases.findIndex(q=>q.x===p.x&&q.y===p.y)===i);
 const targets=origins;let checked=0;
 for(const from of origins)for(const to of targets){
  const plan=planWalk(from,to);
  for(const [frame,lag] of profiles){
   const error=run(from,to,plan,frame,lag);
   if(error)failures.push({from:from.id,to:to.id,frame,lag,...error});
   checked++;
  }
 }
 assert.equal(failures.length,0,JSON.stringify({checked,failures:failures.slice(0,15)}));
});
