import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {WORLD_SIZE,WORLD_SPAWN,PARK_GATE,PARK_BUILDINGS,LANDMARKS,RIDES,KIOSK_SITES,PARK_RAIL_STATION,PARK_SIGNS,OBSTACLES,at,onParkGround,trainPoint} from '../packages/park.ts';
import {route,walkable} from '../packages/navigation.ts';
import {GAMES} from '../packages/protocol.ts';
import {parkCamera,landmarkCamera} from '../apps/web/park-input.ts';
import {castleFireworkFrame} from '../apps/web/castle-fireworks-layout.ts';
import {photoFrame} from '../apps/web/photo-composition.ts';
import {CASTLE_ART_RATIO} from '../apps/web/park-architecture-art.ts';
import {ICE_SKATER_COUNT,iceSkaterPose} from '../apps/web/ice-skating.ts';
import {STALL_EXHIBITS} from '../apps/web/park-life-layout.ts';
import {bandFrame,MUSIC_AUDIENCE} from '../apps/web/park-renewal-layout.ts';
import {residentGround,residentTransitSegment,residentIdentity} from '../apps/web/residents.ts';
import {residentHomes} from '../apps/web/resident-distribution.ts';
import {RESIDENT_CAST} from '../apps/web/resident-cast.ts';
import {residentPurpose} from '../apps/web/resident-purpose.ts';
import {residentRoamPlan} from '../apps/web/resident-roaming.ts';
import {ARRIVAL_POINTS,arrivalPoint} from '../apps/server/arrival.ts';
import {PARK_JUNCTIONS,junctionDestinations,directionTo,signDestinationLabel} from '../apps/web/park-discovery.ts';
import {FESTIVE_LAMPS} from '../apps/web/park-festive-layout.ts';
import ground from '../packages/remake-ground-walkability.json';
import plan from '../packages/remake-ground-plan.json';

const game=resolve(import.meta.dirname,'..'),original=resolve(game,'../../christmas-carnival');
// Match the actual preview's local-first, original-public fallback routing.
export function sharedAuditAsset(input:string|URL){
 const path=input instanceof URL?fileURLToPath(input):resolve(game,input);
 if(existsSync(path))return path;
 const relative=path.slice(game.length+1);
 assert.ok(path.startsWith(game+'\\')||path.startsWith(game+'/'));
 assert.match(relative,/^(public|assets-source)[\\/]/);
 return resolve(original,relative);
}
const landmark=(id:string)=>LANDMARKS.find(p=>p.id===id)!;
const castle=PARK_BUILDINGS.find(p=>p.id==='castle')!;
function safePath(from:{x:number;y:number},to:{x:number;y:number},padding=24){
 const path=route(from,to);assert.ok(path.length,JSON.stringify({from,to}));let previous=from,length=0;
 for(const end of path){const distance=Math.hypot(end.x-previous.x,end.y-previous.y);length+=distance;const steps=Math.ceil(distance/8);
  for(let i=1;i<=steps;i++)for(const [dx,dy]of [[0,0],[padding,0],[-padding,0],[0,padding],[0,-padding]])assert.ok(walkable(previous.x+(end.x-previous.x)*i/steps+dx,previous.y+(end.y-previous.y)*i/steps+dy),'visitor clearance along the complete route');previous=end;
 }return length;
}

// These are explicit replacements for old-map assertions, never skipped cases.
export const parity:Record<string,()=>void>={
 forecourt(){
  const arrival=landmark('castle'),left=at(475,340),right=at(800,340);
  for(const [from,to]of [[arrival,left],[left,arrival],[arrival,right],[right,arrival],[left,right]])assert.ok(safePath(from,to,32)<Math.hypot(to.x-from.x,to.y-from.y)*1.8,'forecourt avoids a park-wide detour');
  assert.equal(walkable(castle.footprint!.x,castle.footprint!.y),false);
 },
 skaters(){
  let minimum=Infinity;
  for(let t=0;t<=300000;t+=100){const poses=Array.from({length:ICE_SKATER_COUNT},(_,i)=>iceSkaterPose(t,i));
   for(const [i,p]of poses.entries()){
    assert.ok(((p.x-RIDES.lake.x)/(RIDES.lake.rx-60))**2+((p.y-RIDES.lake.y)/(RIDES.lake.ry-50))**2<1,'blades stay inset from the actual new rink');
    for(let j=i+1;j<poses.length;j++)minimum=Math.min(minimum,Math.hypot(p.x-poses[j].x,p.y-poses[j].y));
    const next=iceSkaterPose(t+16,i);assert.ok(Math.hypot(next.x-p.x,next.y-p.y)<80*.016,'new wider lap remains below 80 world pixels per second');
   }
  }assert.ok(minimum>110);
 },
 castleCamera(){
  for(const [width,height]of [[1366,900],[390,844],[320,568],[844,390]]){
   const p=landmark('castle'),base=parkCamera(width,height,true),c=landmarkCamera(width,height,p,base),bounds=castleFireworkFrame(width);
   assert.ok(c.zoom>=width/WORLD_SIZE&&c.zoom<=base.zoom);
   assert.ok((bounds.right-bounds.left)*c.zoom<=width,'wide show fits narrow screens');
   const visitorY=height/2+c.offset*c.zoom;assert.ok(visitorY>0&&visitorY<height-65,'visitor remains above controls');
   assert.ok(c.zoom*castle.width>Math.min(width,height-100)*.6,'facade remains substantial within the available screen height');
  }
 },
 castleCameraContext(){
  for(const [width,height]of [[390,844],[1366,900],[844,390]]){
   const p=landmark('castle'),c=landmarkCamera(width,height,p,parkCamera(width,height,true));
   assert.ok(height/2+c.offset*c.zoom+(castleFireworkFrame(width).top-p.y)*c.zoom>=20,'sky has header clearance');
  }
  const base=parkCamera(390,844,false);assert.deepEqual(landmarkCamera(390,844,WORLD_SPAWN,base),base);
  const tree=PARK_BUILDINGS.find(p=>p.id==='tree')!,c=landmarkCamera(320,568,landmark('tree'),parkCamera(320,568,true));assert.ok(c.zoom*tree.width<=320-36);
 },
 photos(){
  for(const id of ['gate','ferris','tree','castle']){const p=landmark(id),f=photoFrame(id,p);
   assert.ok(f.x<=p.x-75&&f.x+f.width>=p.x+75);assert.ok(f.y<=p.y-180&&f.y+f.height>=p.y+100);
   if(id==='gate'){assert.ok(f.x<PARK_GATE.x-PARK_GATE.width/2&&f.x+f.width>PARK_GATE.x+PARK_GATE.width/2);assert.ok(f.y<PARK_GATE.y-PARK_GATE.width*PARK_GATE.ratio);}
   if(id==='castle'){assert.ok(f.x<=castle.x-castle.width/2&&f.x+f.width>=castle.x+castle.width/2);assert.ok(f.y<=castle.y-castle.width*CASTLE_ART_RATIO*castle.origin![1]);}
  }
 },
 exhibits(){
  assert.equal(STALL_EXHIBITS.length,0,'approved new architecture carries the game identity without duplicate displays');
  assert.equal(KIOSK_SITES.length,6);assert.equal(GAMES.length,6);
  for(const site of KIOSK_SITES){assert.ok(walkable(site.arrival.x,site.arrival.y));assert.ok(route(site.arrival,site.npc).length);assert.ok(route(WORLD_SPAWN,site.arrival).length);for(let n=0;n<720;n++){const rail=trainPoint(n/720);assert.ok(Math.hypot(site.npc.x-rail.x,site.npc.y-rail.y)>130);}}
 },
 landscaping(){
  // The new landscaping is baked into streamed ground; the old procedural
  // plant count is retired. Verify its actual 5600-world material contract.
  assert.equal(plan.worldSize,WORLD_SIZE);assert.equal(ground.rows.length,ground.height);
  for(const row of ground.rows){assert.equal(row.length%2,0);let previous=0;for(let i=0;i<row.length;i+=2){assert.ok(row[i]>=previous&&row[i+1]>row[i]&&row[i+1]<=ground.width);previous=row[i+1];}}
  for(let y=0;y<Math.ceil(WORLD_SIZE/512);y++)for(let x=0;x<Math.ceil(WORLD_SIZE/512);x++)assert.ok(existsSync(resolve(game,`public/assets/remake-v3/ground-hd/${x}-${y}.webp`)));
  assert.equal(castle.width,1560);assert.equal(PARK_BUILDINGS.find(p=>p.id==='tree')!.width,690);
 },
 performers(){
  assert.deepEqual([0,210,420,630].map(t=>bandFrame(t,0)),[0,1,2,3]);assert.equal(bandFrame(840,0),0);assert.equal(bandFrame(3000,2,true),1);
  for(const p of MUSIC_AUDIENCE){assert.ok(residentGround(p));assert.ok(p.y>RIDES.stage.y);}
  let count=0;for(const [id,p]of residentHomes(Object.keys(RESIDENT_CAST))){const [kind,n]=id.split('-'),person=residentIdentity(kind as any,Number(n));for(let trip=0;trip<10;trip++)if(residentPurpose(person,p,trip,[])?.kind==='music')count++;}assert.ok(count>0);
 },
 musicVisitor(){
  const goal={...MUSIC_AUDIENCE[0],kind:'music'};
  const homes=[...residentHomes(Object.keys(RESIDENT_CAST)).values()];let checked=false;
  for(const from of homes){const path=residentRoamPlan(from,from,1,1,[],goal,[]),end=path.at(-1);if(!end||Math.hypot(end.x-goal.x,end.y-goal.y)>=85)continue;
   let previous=from;for(const p of path){assert.ok(residentTransitSegment(previous,p));previous=p;}
   const occupied=residentRoamPlan(from,from,1,1,[],goal,[{id:'reserved',x:3000,y:3000,destination:goal}]).at(-1)!;assert.ok(Math.hypot(occupied.x-goal.x,occupied.y-goal.y)>=105);checked=true;break;
  }assert.ok(checked,'a real new-map resident reaches and reserves the audience stop');
 },
 platform(){assert.ok(onParkGround(PARK_RAIL_STATION.arrival.x,PARK_RAIL_STATION.arrival.y));safePath(WORLD_SPAWN,PARK_RAIL_STATION.arrival);safePath(PARK_RAIL_STATION.arrival,landmark('castle'));},
 arrivals(){
  assert.deepEqual(arrivalPoint([]),WORLD_SPAWN);assert.ok(ARRIVAL_POINTS.length>=12);
  assert.ok(new Set(ARRIVAL_POINTS.map(p=>p.x)).size>ARRIVAL_POINTS.length*.85);assert.ok(new Set(ARRIVAL_POINTS.map(p=>p.y)).size>ARRIVAL_POINTS.length*.85);
  const players:{x:number;y:number}[]=[],counts=new Map<string,number>();for(let i=0;i<300;i++)players.push(arrivalPoint(players));
  for(const p of players){assert.ok(walkable(p.x,p.y));const key=p.x+','+p.y;counts.set(key,(counts.get(key)||0)+1);}assert.equal(counts.size,ARRIVAL_POINTS.length);assert.ok(Math.max(...counts.values())<30);
  for(const p of ARRIVAL_POINTS){assert.ok(Math.hypot(p.x-WORLD_SPAWN.x,p.y-WORLD_SPAWN.y)<=301);for(const [dx,dy]of [[0,0],[28,0],[-28,0],[0,28],[0,-28]])assert.ok(walkable(p.x+dx,p.y+dy));assert.ok(route(p,WORLD_SPAWN).length);}
  for(const dx of [-74,74])assert.equal(walkable(PARK_GATE.x+dx*WORLD_SIZE/1254,PARK_GATE.y),false);
 },
 entranceGuide(){const j=PARK_JUNCTIONS[0];assert.deepEqual(j.anchor,at(580,1105));assert.ok(walkable(j.anchor.x,j.anchor.y));assert.ok(Math.hypot(j.anchor.x-j.x,j.anchor.y-j.y)>100);for(const d of junctionDestinations(j)){assert.ok(directionTo(j.anchor,d).reachable);assert.notEqual(directionTo(j.anchor,d).arrow,'·');}},
 signCollision(){for(const p of PARK_SIGNS){assert.ok(OBSTACLES.some(o=>o.x===p.x&&o.y===p.y&&o.rx<=22&&o.ry<=15));assert.equal(walkable(p.x,p.y),false);}for(const j of PARK_JUNCTIONS)assert.ok(walkable(j.anchor.x,j.anchor.y));},
 junctions(){assert.equal(PARK_JUNCTIONS.length,5);for(const j of PARK_JUNCTIONS)for(const d of junctionDestinations(j)){const hint=directionTo(j.anchor,d);assert.ok(hint.reachable,`${j.id}->${d.id}`);assert.ok(route(j.anchor,d).length);assert.ok('·←→↑↓↗↖↘↙'.includes(hint.arrow));if('↗↖↘↙'.includes(hint.arrow))assert.match(hint.text,/先向[左右][上下]走/);}},
 guideStates(){const j=PARK_JUNCTIONS[0];assert.deepEqual(directionTo(j.anchor,j.anchor),{arrow:'·',text:'就在附近',reachable:true});assert.deepEqual(directionTo(j.anchor,castle.footprint!),{arrow:'·',text:'暂时无法到达',reachable:false});assert.equal(directionTo(j.anchor,{x:NaN,y:2000}).reachable,false);const runner=junctionDestinations(PARK_JUNCTIONS[1]).find(p=>p.id==='runner')!;assert.equal(signDestinationLabel(runner),'圣诞巡游');const gift=junctionDestinations(j).find(p=>p.id==='catch')!;assert.notDeepEqual(directionTo(j.anchor,gift),directionTo(gift,gift));},
 lampBases(){assert.ok(FESTIVE_LAMPS.length>=26&&FESTIVE_LAMPS.length<=44);for(const p of FESTIVE_LAMPS){assert.ok(OBSTACLES.some(o=>o.x===p.x&&o.y===p.y&&o.rx===14&&o.ry===8));assert.equal(walkable(p.x,p.y),false);}},
 lampClearance(){for(const p of FESTIVE_LAMPS){assert.ok(Math.hypot(p.x-WORLD_SPAWN.x,p.y-WORLD_SPAWN.y)>210);assert.ok(PARK_SIGNS.every(s=>Math.hypot(p.x-s.x,p.y-s.y)>100));assert.ok(KIOSK_SITES.every(s=>Math.hypot(p.x-s.npc.x,p.y-s.npc.y)>100));assert.ok([...KIOSK_SITES.map(s=>s.arrival),...LANDMARKS].every(s=>Math.hypot(p.x-s.x,p.y-s.y)>80));for(let n=0;n<720;n++){const rail=trainPoint(n/720);assert.ok(Math.hypot(p.x-rail.x,p.y-rail.y)>42);}}},
 lampDistribution(){for(const a of FESTIVE_LAMPS)for(const b of FESTIVE_LAMPS)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>200,'separate 255-high lamp silhouettes');for(const [x,y]of [[0,0],[WORLD_SIZE/2,0],[0,WORLD_SIZE/2],[WORLD_SIZE/2,WORLD_SIZE/2]])assert.ok(FESTIVE_LAMPS.filter(p=>p.x>=x&&p.x<x+WORLD_SIZE/2&&p.y>=y&&p.y<y+WORLD_SIZE/2).length>=4);},
};
