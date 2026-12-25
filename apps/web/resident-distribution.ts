import {ROAD_LINES,WORLD_SIZE} from '../../packages/park.ts';
import {residentGround,type Point} from './residents.ts';
import {RESIDENT_FRIENDSHIPS} from './resident-cast.ts';

export const RESIDENT_AREAS=[
 {id:'entrance',name:'迎宾街',x:2492,y:4446,target:2,radius:470},
 {id:'gift-street',name:'礼物屋街区',x:1785,y:4320,target:3,radius:500},
 {id:'west-market',name:'西侧游园街',x:634,y:3389,target:3,radius:550},
 {id:'music',name:'音乐台',x:1715,y:3585,target:3,radius:500},
 {id:'ferris',name:'摩天轮街',x:1583,y:2305,target:3,radius:550},
 {id:'memory',name:'西北小径',x:1116,y:1328,target:2,radius:520},
 {id:'castle',name:'城堡前街',x:2524,y:1396,target:3,radius:580},
 {id:'aurora',name:'东北礼物街',x:4167,y:1312,target:2,radius:550},
 {id:'lake',name:'冰场环路',x:3341,y:2081,target:3,radius:550},
 {id:'workshop',name:'东侧工坊街',x:4027,y:2628,target:3,radius:540},
 {id:'carousel',name:'木马环路',x:3453,y:3481,target:3,radius:560},
 {id:'wish',name:'心愿广场',x:2504,y:2707,target:3,radius:560},
 {id:'central',name:'中央漫步道',x:2592,y:3549,target:2,radius:480},
] .map(a=>({...a,x:a.x*WORLD_SIZE/5000,y:a.y*WORLD_SIZE/5000,radius:a.radius*WORLD_SIZE/5000}));
export function residentArea(p:Point){return RESIDENT_AREAS.reduce((best,a)=>Math.hypot(a.x-p.x,a.y-p.y)<Math.hypot(best.x-p.x,best.y-p.y)?a:best);}
export function residentSeed(id:string){let seed=2166136261;for(const char of id)seed=Math.imul(seed^char.charCodeAt(0),16777619);seed=Math.imul(seed^(seed>>>16),0x85ebca6b);seed=Math.imul(seed^(seed>>>13),0xc2b2ae35);return(seed^(seed>>>16))>>>0;}
export type ResidentPresence=Point&{id:string;destination?:Point;home?:Point};
// Reserve the end of a trip as soon as it is planned. Counting only people
// already standing at a stop lets several walkers choose that same empty stop.
export function residentStopPreference(home:Point,people:readonly ResidentPresence[],friendId?:string){
 const homeArea=residentArea(home),projected=new Map<string,number>(),nearby=new Map<string,number>();
 for(const person of people){
  const destination=person.destination||person,area=residentArea(destination);
  projected.set(area.id,(projected.get(area.id)||0)+1);
  for(const a of RESIDENT_AREAS)if(Math.abs(destination.x-a.x)<360&&Math.abs(destination.y-a.y)<480)nearby.set(a.id,(nearby.get(a.id)||0)+1);
 }
 return(p:Point)=>{
  const area=residentArea(p),count=projected.get(area.id)||0,local=area.id===homeArea.id;
  let score=(area.target-count)*170+(local?230:0)-Math.hypot(p.x-home.x,p.y-home.y)*.12;
  if((projected.get(homeArea.id)||0)<1)score+=local?1100:-1100;
  if((nearby.get(area.id)||0)===0)score+=200;
  if(count>=area.target)score-=(count-area.target+1)*250;
  // Keep feet apart while still allowing a friend pair or a small encounter.
  // Passing pedestrians matter less than walkers reserving the same stop.
  let close=0;
  for(const person of people){
   const d=Math.hypot(p.x-person.x,p.y-person.y),end=person.destination||person,e=Math.hypot(p.x-end.x,p.y-end.y);
   const friend=person.id===friendId;
   score-=Math.max(0,240-d)*(friend?.15:.65)+Math.max(0,300-e)*(friend?.2:1.15);
   if(Math.min(d,e)<220)close++;
   if(e<100)score-=(100-e)*4;
  }
  if(close>=3)score-=(close-2)*650;
  // Prefer the stretch of street around the attraction, rather than an empty
  // far corner which merely happens to share its nearest-area label.
  score-=Math.max(0,Math.abs(p.x-area.x)-320)*.7+Math.max(0,Math.abs(p.y-area.y)-420)*.7;
  return score;
 };
}
export function residentDistribution(people:readonly Point[]){
 const areas=RESIDENT_AREAS.map(a=>({...a,count:people.filter(p=>residentArea(p).id===a.id).length,visible:people.filter(p=>Math.abs(p.x-a.x)<360&&Math.abs(p.y-a.y)<480).length}));
 const maxCluster=Math.max(0,...people.map(p=>people.filter(q=>Math.hypot(q.x-p.x,q.y-p.y)<220).length));
 return{areas,maxCluster,emptyViews:areas.filter(a=>a.visible===0).length};
}

// Paved candidates follow actual surveyed roads. Endpoints beside an NPC,
// sign, bench or building threshold are excluded by the shared ground check.
let candidates:Point[]|undefined;
export function residentHomeCandidates(){
 if(candidates)return candidates;
 const unique=new Map<string,Point>();
 for(const road of ROAD_LINES)for(let i=1;i<road.points.length;i++){
  const [ax,ay]=road.points[i-1],[bx,by]=road.points[i],steps=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/70));
  for(let n=0;n<=steps;n++)for(const offset of [-40,0,40]){
   const dx=bx-ax,dy=by-ay,length=Math.hypot(dx,dy)||1,p={x:ax+dx*n/steps-dy/length*offset,y:ay+dy*n/steps+dx/length*offset};
   if(residentGround(p))unique.set(Math.round(p.x/24)+':'+Math.round(p.y/24),p);
  }
 }
 // The painted forecourts are wider than their surveyed road centerlines.
 // Include their safe paving so residents can spread out across each street.
 for(const area of RESIDENT_AREAS)for(let dy=-420;dy<=420;dy+=70)for(let dx=-350;dx<=350;dx+=70){
  const p={x:area.x+dx,y:area.y+dy};
  if(Math.hypot(dx,dy)<area.radius&&residentGround(p))unique.set(Math.round(p.x/24)+':'+Math.round(p.y/24),p);
 }
 return candidates=[...unique.values()];
}
export function residentHomes(ids:readonly string[]){
 const pool=residentHomeCandidates(),result=new Map<string,Point>(),remaining=[...ids].sort((a,b)=>residentSeed(a)-residentSeed(b));
 for(let n=0;n<Math.max(...RESIDENT_AREAS.map(a=>a.target));n++)for(const area of RESIDENT_AREAS){
  if(n>=area.target||!remaining.length)continue;
  const preferred=area.id==='entrance'?remaining.indexOf('elf-5'):area.id==='music'?remaining.indexOf('ginger-13'):area.id==='lake'?remaining.indexOf('skater-0'):-1,id=remaining.splice(preferred>=0?preferred:0,1)[0];
  const points=pool.filter(p=>residentArea(p).id===area.id&&Math.hypot(p.x-area.x,p.y-area.y)<area.radius&&[...result.values()].every(q=>Math.hypot(p.x-q.x,p.y-q.y)>=225));
  const ranked=points.map(p=>({p,score:Math.min(380,...[...result.values()].map(q=>Math.hypot(p.x-q.x,p.y-q.y)))-Math.hypot(p.x-area.x,p.y-area.y)*.55})).sort((a,b)=>b.score-a.score);
  if(!ranked.length)throw Error('No paved resident home in '+area.id);
  result.set(id,{...ranked[0].p});
 }
 if(remaining.length)throw Error('Resident home budget must cover every named resident');
 // Mix silhouettes on each street and place some existing friends within
 // walking reach. Swap identities between the same safe slots, never add a
 // person or alter a relationship. The welcome character keeps her entrance.
 const keys=[...result.keys()].filter(id=>id!=='elf-5'&&id!=='ginger-13'&&id!=='skater-0');
 const cost=()=>{
  const kinds=new Map<string,number>();let total=0;
  for(const [id,p]of result){const key=residentArea(p).id+':'+id.split('-')[0],n=kinds.get(key)||0;total+=n*2800;kinds.set(key,n+1);}
  for(const edge of RESIDENT_FRIENDSHIPS){const a=result.get(edge.a),b=result.get(edge.b);if(a&&b)total+=Math.min(5000,Math.hypot(a.x-b.x,a.y-b.y))*.25;}
  return total;
 };
 let best=cost();
 for(let pass=0;pass<4;pass++){
  let improved=false;
  for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){
   const a=keys[i],b=keys[j],pa=result.get(a)!,pb=result.get(b)!;
   result.set(a,pb);result.set(b,pa);const next=cost();
   if(next<best-1){best=next;improved=true;}else{result.set(a,pa);result.set(b,pb);}
  }
  if(!improved)break;
 }
 return result;
}
