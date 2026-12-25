import {writeFile} from 'node:fs/promises';
import {PARK_JUNCTIONS,junctionDestinations,directionTo} from '../apps/web/park-discovery.ts';
import {GAMES,LANDMARKS,WORLD_SPAWN} from '../packages/protocol.ts';
import {questArrival,at} from '../packages/park.ts';
import {route,walkable} from '../packages/navigation.ts';
const failures:any[]=[];
for(const j of PARK_JUNCTIONS)for(const d of junctionDestinations(j))if(!directionTo(j.anchor,d).reachable)failures.push({kind:'sign',junction:j.id,from:j.anchor,to:d,clearance32:route(j.anchor,d,32).length,clearance16:route(j.anchor,d,16).length});
const points=[WORLD_SPAWN,...GAMES.map(questArrival),...LANDMARKS];
for(const [i,from]of points.entries())for(const [j,to]of points.entries()){
 const path=route(from,to);if(!path.length){failures.push({kind:'missing',i,j,from,to});continue;}
 let previous=from;
 for(const end of path){const steps=Math.ceil(Math.hypot(end.x-previous.x,end.y-previous.y)/8);let failed=false;
  for(let n=1;n<=steps;n++){const p={x:previous.x+(end.x-previous.x)*n/steps,y:previous.y+(end.y-previous.y)*n/steps};
   for(const [dx,dy]of [[0,0],[24,0],[-24,0],[0,24],[0,-24]])if(!walkable(p.x+dx,p.y+dy)){failures.push({kind:'unsafe',i,j,from,to,segment:{from:previous,to:end},point:p,offset:[dx,dy]});failed=true;break;}if(failed)break;
  }previous=end;if(failed)break;
 }
}
const candidates=[];
if(process.env.SEARCH_JUNCTION==='1')for(let y=680;y<=730;y+=5)for(let x=710;x<=755;x+=5){const p=at(x,y);if(walkable(p.x,p.y)&&junctionDestinations(PARK_JUNCTIONS[1]).every(d=>route(p,d).length))candidates.push({x,y});}
await writeFile('../../outputs/two-version-audit-20261117/remake/route-final.json',JSON.stringify({failures,candidates,routes:points.length**2},null,2));
console.log(JSON.stringify({failures:failures.slice(0,10),counts:failures.reduce((r,f)=>(r[f.kind]=(r[f.kind]||0)+1,r),{} as any),candidates:candidates.slice(0,10)}));
if(failures.length)process.exitCode=1;
