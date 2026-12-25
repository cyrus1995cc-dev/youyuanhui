import {performance} from 'node:perf_hooks';
import {writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {route as optimizedRoute} from '../packages/navigation.ts';
import {WORLD_SPAWN,LANDMARKS} from '../packages/park.ts';
const tag=process.env.PERF_TAG||'before',out=resolve(import.meta.dirname,'../../../outputs/remake-performance-20261117',tag);await mkdir(out,{recursive:true});
const route=process.env.NAV_BASELINE?(await import('../packages/.performance-navigation-before.ts')).route:optimizedRoute;
const from=WORLD_SPAWN,results=[];
for(let pass=0;pass<2;pass++)for(const target of LANDMARKS.filter(p=>p.id!=='gate')){
 const at=performance.now(),path=route(from,target),ms=performance.now()-at;results.push({pass,id:target.id,ms,path});
}
await writeFile(resolve(out,'navigation.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results.map(({path,...r})=>({...r,points:path.length}))));
