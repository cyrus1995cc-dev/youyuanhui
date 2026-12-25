import {residentTransitGround as residentGround,residentTransitSegment as residentSegment,residentGround as residentStopGround,type Point} from './residents.ts';
import {residentStopPreference,type ResidentPresence} from './resident-distribution.ts';
import {WORLD_SIZE} from '../../packages/park.ts';

const CELL=32,SIDE=Math.ceil(WORLD_SIZE/CELL)+1,ground=new Map<number,boolean>(),edges=new Map<string,boolean>();
const point=(id:number):Point=>({x:(id%SIDE)*CELL,y:Math.floor(id/SIDE)*CELL});
function allowed(id:number){if(!ground.has(id))ground.set(id,residentGround(point(id)));return ground.get(id)!;}
function edge(a:number,b:number){const key=a<b?a+':'+b:b+':'+a;if(!edges.has(key))edges.set(key,residentSegment(point(a),point(b)));return edges.get(key)!;}
export function residentRoamPlan(from:Point,home:Point,seed:number,trip:number,avoid:Point[]=[],goal?:(Point&{friend?:string;kind?:string})|null,people:readonly ResidentPresence[]=[]):Point[]{
 // The expanded park moved the rehearsal across a longer paved route.
 // Only that infrequent, explicit invitation needs a larger search budget.
 const rehearsal=goal?.kind==='music',maxLength=rehearsal?2304:1080,maxHomeRadius=rehearsal?1900:1250,maxNodes=rehearsal?6000:2400;
 const blocked=(p:Point)=>avoid.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<58);
 const gx=Math.round(from.x/CELL),gy=Math.round(from.y/CELL);let start=-1,best=Infinity;
 for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
  const x=gx+dx,y=gy+dy;if(x<1||y<1||x>=SIDE-1||y>=SIDE-1)continue;
  const id=y*SIDE+x,p=point(id),d=Math.hypot(p.x-from.x,p.y-from.y);
  if(d<best&&allowed(id)&&!blocked(p)&&residentSegment(from,p)){start=id;best=d;}
 }
 if(start<0)return [];
 const previous=new Map<number,number>([[start,-1]]),distance=new Map<number,number>([[start,0]]),queue=[start],choices:number[]=[];
 for(let i=0;i<queue.length&&i<maxNodes;i++){
  const id=queue[i],p=point(id),length=distance.get(id)!;
  if(length>=(goal?128:440)&&length<=maxLength&&Math.hypot(p.x-from.x,p.y-from.y)>(goal?90:320)&&residentStopGround(p))choices.push(id);
  if(length>=maxLength)continue;
  for(const offset of [-SIDE,1,SIDE,-1]){
   const next=id+offset,q=point(next);
   if(next<0||next>=SIDE*SIDE||Math.abs(q.x-p.x)>CELL||previous.has(next)||Math.hypot(q.x-home.x,q.y-home.y)>maxHomeRadius||!allowed(next)||blocked(q)||!edge(id,next))continue;
   previous.set(next,id);distance.set(next,length+CELL);queue.push(next);
  }
 }
 // A small isolated plaza still gets the longest safe route it has.
 const candidates=choices.length?choices:queue.filter(id=>distance.get(id)!>80&&residentStopGround(point(id)));
 if(!candidates.length)return [];
 const random=Math.abs(Math.sin(seed*43.73+trip*7.913)*43758.5453)%1;
 // Crowd pressure has priority over a favourite attraction. A shared cocoa
 // break or friendship never pulls a whole street into the same destination.
 const preference=residentStopPreference(home,people,goal?.friend);
 const activityStops=goal?candidates.filter(id=>{const p=point(id),distance=Math.hypot(p.x-goal.x,p.y-goal.y);
  const close=goal.kind==='music'?p.y>goal.y-45&&distance<85:goal.kind==='friend'?distance>=72&&distance<150:distance<205;
  return close&&!people.some(q=>q.id!==goal.friend&&Math.hypot((q.destination||q).x-p.x,(q.destination||q).y-p.y)<105);
 }):[];
 // At a busy stop, the original crowd distribution wins and the trip remains
 // a stroll. Never stop in a doorway just to force a gesture.
 const ranked=(activityStops.length?activityStops:candidates).map(id=>{const p=point(id);return{id,score:preference(p)-(goal?Math.min(1400,Math.hypot(p.x-goal.x,p.y-goal.y))*.35:0)};}).sort((a,b)=>b.score-a.score);
 const shortlist=ranked.filter(p=>p.score>=ranked[0].score-100).slice(0,24).map(p=>p.id);
 const target=shortlist[Math.floor(random*shortlist.length)],raw:Point[]=[];
 for(let id=target;id>=0;id=previous.get(id)??-1)raw.push(point(id));raw.reverse();
 const result:Point[]=[];let anchor=from;
 for(let i=0;i<raw.length;){let j=i;while(j+1<raw.length&&residentSegment(anchor,raw[j+1])&&!avoid.some(q=>distanceToSegment(q,anchor,raw[j+1])<58))j++;result.push(raw[j]);anchor=raw[j];i=j+1;}
 return result;
}
function distanceToSegment(p:Point,a:Point,b:Point){const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);}
