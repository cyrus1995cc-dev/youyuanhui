import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {WORLD_SPAWN,WORLD_SIZE,KIOSK_SITES,LANDMARKS,PARK_BUILDINGS,PARK_PROPS,FESTIVE_LAMP_SITES,EXHIBIT_SITES,onParkGround,RIDES,trainPoint} from '../packages/park.ts';
import {walkable,route} from '../packages/navigation.ts';
import {RESIDENT_CAST} from '../apps/web/resident-cast.ts';
import {residentHomes,residentDistribution} from '../apps/web/resident-distribution.ts';
import {residentGround} from '../apps/web/residents.ts';
import {SECRET_SPOTS} from '../apps/web/park-secrets.ts';
import {PARK_JUNCTIONS,junctionDestinations,directionTo} from '../apps/web/park-discovery.ts';
import {residentRoamPlan} from '../apps/web/resident-roaming.ts';
import {MUSIC_AUDIENCE} from '../apps/web/park-renewal-layout.ts';
const report:any={worldSize:WORLD_SIZE,spawn:WORLD_SPAWN,arrivals:[],landmarks:[],secrets:[],residents:[],errors:[]};
function check(id:string,p:{x:number;y:number},group:any[]){const path=route(WORLD_SPAWN,p);group.push({id,...p,walkable:walkable(p.x,p.y),routePoints:path.length,path});if(!walkable(p.x,p.y)||!path.length)report.errors.push('unreachable '+id);}
for(const [i,s]of KIOSK_SITES.entries()){
 check('game-'+i,s.arrival,report.arrivals);
 assert.ok([[0,0],[18,0],[-18,0],[0,18],[0,-18]].every(([dx,dy])=>walkable(s.npc.x+dx,s.npc.y+dy)),'host needs a paved standing area '+i);
 assert.ok(Math.hypot(s.npc.x-s.arrival.x,s.npc.y-s.arrival.y)<137,'arrival needs reliable conversation clearance '+i);
 for(let n=0;n<=20;n++)assert.ok(walkable(s.npc.x+(s.arrival.x-s.npc.x)*n/20,s.npc.y+(s.arrival.y-s.npc.y)*n/20),'clear host approach '+i);
}
for(const p of LANDMARKS)check(p.id,p,report.landmarks);
for(const p of SECRET_SPOTS)check(p.id,p,report.secrets);
report.furniture={lamps:FESTIVE_LAMP_SITES,exhibits:EXHIBIT_SITES,props:PARK_PROPS};
for(const p of [...FESTIVE_LAMP_SITES,...EXHIBIT_SITES,...PARK_PROPS])assert.ok(onParkGround(p.x,p.y),'furniture foot outside paving '+JSON.stringify(p));
for(const b of PARK_BUILDINGS)assert.ok(onParkGround(b.x,b.y),'building foot outside paving '+b.id);
for(const [i,p]of MUSIC_AUDIENCE.entries())assert.ok(walkable(p.x,p.y)&&route(WORLD_SPAWN,p).length,'music audience arrival '+i);
report.junctions=PARK_JUNCTIONS.map(j=>({id:j.id,anchor:j.anchor,directions:junctionDestinations(j).map(d=>({id:d.id,...directionTo(j.anchor,d)}))}));
for(const j of report.junctions)for(const d of j.directions)assert.ok(d.reachable,'sign cannot direct to '+j.id+'/'+d.id);
const homes=residentHomes(Object.keys(RESIDENT_CAST));
for(const[id,p]of homes){assert.ok(residentGround(p),'resident '+id);const stroll=residentRoamPlan(p,p,.5,0);assert.ok(stroll.length,'resident cannot stroll '+id);assert.ok(residentGround(stroll.at(-1)!),'resident stop must leave entrances clear '+id);report.residents.push({id,name:RESIDENT_CAST[id].name,...p,strollPoints:stroll.length});}
report.distribution=residentDistribution([...homes.values()]);
report.buildings=PARK_BUILDINGS;report.rides=RIDES;
report.rail={seam:Math.hypot(trainPoint(0).x-trainPoint(1).x,trainPoint(0).y-trainPoint(1).y),largestStep:0};
for(let i=1;i<=5000;i++){const a=trainPoint((i-1)/5000),b=trainPoint(i/5000);report.rail.largestStep=Math.max(report.rail.largestStep,Math.hypot(a.x-b.x,a.y-b.y));}
assert.equal(report.rail.seam,0);assert.ok(report.rail.largestStep<10);
await mkdir('../direction-v3',{recursive:true});await writeFile('../direction-v3/placement-plan.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({routes:report.arrivals,landmarks:report.landmarks,secrets:report.secrets,residents:homes.size,distribution:report.distribution.areas.map((a:any)=>({id:a.id,count:a.count})),errors:report.errors},null,2));
assert.deepEqual(report.errors,[]);
