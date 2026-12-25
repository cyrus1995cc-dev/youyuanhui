import {seeded, type Action} from './protocol.ts';

export const RUNNER_VERSION = 4;
export const RUNNER_LANE_WIDTH = 2.6;
export const RUNNER_ROOF = 108;
export const RUNNER_RAMP_MS = 650;
export const RUNNER_LANE_MS = 145;
export const RUNNER_SLIDE_MS = 560;
const STEP = 20, GRAVITY = .0018, JUMP_SPEED = .65;
const clamp = (n:number, lo:number, hi:number) => Math.max(lo, Math.min(hi,n));

export type RunnerObstacle = {id:number; lane:number; hitAt:number; kind:'hurdle'|'arch'|'sled'; safe:number; height:number};
export type RunnerTrain = {id:number; lane:number; startAt:number; endAt:number; ramp:boolean; moving:boolean; height:number};
export type RunnerStar = {id:number; lane:number; at:number; height:number};
export type RunnerLevel = {obstacles:RunnerObstacle[]; trains:RunnerTrain[]; stars:RunnerStar[]};
const levels = new Map<number,RunnerLevel>();
function trainCorridor(train:RunnerTrain,at:number){const chapter=9000+Math.floor((train.startAt-9000)/7000)*7000;return at>=chapter-1100&&at<chapter+2950;}

/** The same distance function places scenery, ramps and collisions in world space. */
export function runnerDistance(t:number) { const s=clamp(t,0,60000)/1000; return 12*s+.08*s*s; }
export function runnerSpeed(t:number) { return 12+clamp(t,0,50000)*.00016; }
export function runnerTrainZ(train:RunnerTrain,t:number,front=false) {
  return (runnerDistance(t)-runnerDistance(front?train.endAt:train.startAt))*(train.moving?1.65:1);
}
export function runnerLevel(seed:number):RunnerLevel {
  const previous=levels.get(seed); if(previous)return previous;
  const random=seeded(seed), trains:RunnerTrain[]=[], obstacles:RunnerObstacle[]=[], stars:RunnerStar[]=[];
  if(seed!==-1){
    for(let i=0;i<6;i++){
      const lane=Math.floor(random()*3),startAt=9000+i*7000;
      trains.push({id:trains.length,lane,startAt,endAt:startAt+2600,ramp:true,moving:false,height:RUNNER_ROOF});
      if(i>=1){
        const other=(lane+1+Math.floor(random()*2))%3;
        trains.push({id:trains.length,lane:other,startAt:startAt+450,endAt:startAt+1350,ramp:false,moving:true,height:RUNNER_ROOF});
      }
    }
    let at=3500,row=0,lastSafe=1;
    while(at<49000){
      // Reserve the entire approach and exit of a train. There is always a ground route.
      const free=[0,1,2].filter(lane=>!trains.some(tr=>tr.lane===lane&&trainCorridor(tr,at)));
      const safe=free.includes(lastSafe)&&(free.length<3||random()<.3)?lastSafe:free[Math.floor(random()*free.length)];
      const blocked=free.filter(lane=>lane!==safe), count=row<3?1:Math.min(blocked.length,random()<.65?2:1);
      for(const lane of blocked.slice(0,count)){
        const kind=row<3?(['hurdle','arch','sled'] as const)[row]:(['hurdle','arch','sled'] as const)[Math.floor(random()*3)];
        obstacles.push({id:obstacles.length,lane,hitAt:at,kind,safe,height:0});
      }
      for(let i=0;i<5;i++)stars.push({id:stars.length,lane:safe,at:at-450+i*150,height:24});
      lastSafe=safe;at+=Math.round(1550-Math.min(row/30,1)*580);row++;
    }
    for(const train of trains.filter(tr=>tr.ramp)){
      const safe=[0,1,2].find(lane=>lane!==train.lane&&!trains.some(tr=>tr.lane===lane&&train.startAt+1200>=tr.startAt-650&&train.startAt+1200<=tr.endAt))!;
      obstacles.push({id:obstacles.length,lane:train.lane,hitAt:train.startAt+1250,kind:train.id%2?'arch':'hurdle',safe,height:train.height});
      for(let i=0;i<14;i++){
        const time=train.startAt-550+i*210;
        const surface=time<train.startAt?train.height*clamp((time-train.startAt+650)/650,0,1):train.height;
        stars.push({id:stars.length,lane:train.lane,at:time,height:surface+24});
      }
    }
  }
  obstacles.sort((a,b)=>a.hitAt-b.hitAt); stars.sort((a,b)=>a.at-b.at);
  const level={obstacles,trains,stars};if(levels.size>=64)levels.delete(levels.keys().next().value!);levels.set(seed,level);return level;
}
export const runnerObstacles=(seed:number)=>runnerLevel(seed).obstacles;
export const runnerStars=(seed:number)=>runnerLevel(seed).stars;
export const runnerTrains=(seed:number)=>runnerLevel(seed).trains;

type Simulation = {
  time:number; index:number; obstacleIndex:number; starIndex:number;
  lane:number; visualLane:number; laneFrom:number; laneAt:number;
  height:number; velocity:number; grounded:boolean; surface:number; onTrain:number|null;
  jump:number; slide:number; sliding:boolean; lives:number; lastHit:number;
  hits:number[]; stars:number; collected:number[]; lastLand:number; lastRoof:number;
};
function initial():Simulation{return{time:0,index:0,obstacleIndex:0,starIndex:0,lane:1,visualLane:1,laneFrom:1,laneAt:-1000,height:0,velocity:0,grounded:true,surface:0,onTrain:null,jump:-10000,slide:-10000,sliding:false,lives:3,lastHit:-10000,hits:[],stars:0,collected:[],lastLand:-10000,lastRoof:-10000};}
const clone=(s:Simulation):Simulation=>({...s,hits:[...s.hits],collected:[...s.collected]});
function laneAt(s:Simulation,t:number){const u=clamp((t-s.laneAt)/RUNNER_LANE_MS,0,1);return s.laneFrom+(s.lane-s.laneFrom)*(1-(1-u)**3);}
function action(s:Simulation,a:Action){
  if(a.type==='lane'&&Number.isInteger(a.value)&&a.value!>=0&&a.value!<=2&&Math.abs(a.value!-s.lane)===1&&a.t-s.laneAt>=75){s.laneFrom=laneAt(s,a.t);s.lane=a.value!;s.laneAt=a.t;}
  else if(a.type==='jump'&&s.grounded&&a.t-s.jump>=120){s.velocity=JUMP_SPEED;s.grounded=false;s.jump=a.t;s.slide=-10000;s.sliding=false;}
  else if(a.type==='slide'&&a.t-s.slide>=120){s.slide=a.t;s.sliding=true;if(!s.grounded)s.velocity=Math.min(s.velocity,-1.05);}
}
function hurt(s:Simulation,id:number){if(s.time-s.lastHit<950||!s.lives)return;s.lives--;s.lastHit=s.time;s.hits.push(id);}
function contact(s:Simulation,level:RunnerLevel,previousHeight:number){
  let support=0,riding:number|null=null;
  for(const train of level.trains){
    const start=train.startAt-(train.ramp?RUNNER_RAMP_MS:0);
    const lateral=Math.abs(s.visualLane-train.lane);
    if(s.time<start||s.time>=train.endAt||lateral>.52)continue;
    const roof=train.height*(train.ramp?clamp((runnerDistance(s.time)-runnerDistance(start))/(runnerDistance(train.startAt)-runnerDistance(start)),0,1):1);
    const landed=s.velocity<=0&&previousHeight>=roof&&s.height<=roof;
    if(landed||s.height>=roof-8&&(s.grounded||s.velocity<=0)&&s.height<=roof+8){support=roof;riding=train.id;}
    else if(lateral<.39&&s.height<roof-8)hurt(s,-1-train.id);
  }
  const wasGrounded=s.grounded;
  if(s.height<=support+1||riding!==null){
    s.height=support;s.velocity=0;s.grounded=true;
    if(!wasGrounded)s.lastLand=s.time;
  }else s.grounded=false;
  if(riding!==null&&s.onTrain!==riding)s.lastRoof=s.time;
  s.surface=support;s.onTrain=riding;
  while(s.obstacleIndex<level.obstacles.length&&level.obstacles[s.obstacleIndex].hitAt<=s.time){
    const o=level.obstacles[s.obstacleIndex++];
    if(Math.abs(s.visualLane-o.lane)>.43)continue;
    const feet=s.height-o.height;
    if(feet< -12)continue; // Roof props never hit a player on the ground next to the train.
    if(o.kind==='hurdle'?feet<52:o.kind==='arch'?feet<145&&(!s.sliding||feet>25):feet<156)hurt(s,o.id);
  }
  while(s.starIndex<level.stars.length&&level.stars[s.starIndex].at<=s.time){
    const star=level.stars[s.starIndex++];
    if(s.lives&&Math.abs(s.visualLane-star.lane)<.43&&Math.abs(s.height+24-star.height)<53){s.stars++;s.collected.push(star.id);}
  }
}
function advance(s:Simulation,to:number,actions:readonly Action[],level:RunnerLevel){
  while(s.index<actions.length&&actions[s.index].t<=s.time)action(s,actions[s.index++]);
  while(s.time<to){
    if(!s.lives){s.time=to;break;}
    let next=Math.min(to,(Math.floor(s.time/STEP)+1)*STEP);
    for(const event of [actions[s.index]?.t,level.obstacles[s.obstacleIndex]?.hitAt,level.stars[s.starIndex]?.at])if(event!==undefined&&event>s.time)next=Math.min(next,event);
    const dt=next-s.time,previousHeight=s.height;
    if(!s.grounded){s.height+=s.velocity*dt-GRAVITY*dt*dt/2;s.velocity-=GRAVITY*dt;}
    s.time=next;s.visualLane=laneAt(s,next);s.sliding=next-s.slide<RUNNER_SLIDE_MS;
    contact(s,level,previousHeight);
    while(s.index<actions.length&&actions[s.index].t<=next)action(s,actions[s.index++]);
  }
  return s;
}
type Cached={seed:number;count:number;last:Action|undefined;state:Simulation};
const cache=new WeakMap<readonly Action[],Cached>();
/** Cache only complete fixed steps; partial-frame queries cannot change a replay result. */
export function runnerState(seed:number,actions:readonly Action[],time:number){
  const t=clamp(time,0,50000),target=Math.floor(t/STEP)*STEP,level=runnerLevel(seed);
  let saved=cache.get(actions);
  if(!saved||saved.seed!==seed||saved.state.time>target||saved.count>actions.length||saved.last!==actions[saved.count-1]||(actions.length>saved.count&&actions[saved.count].t<=saved.state.time)){
    saved={seed,count:0,last:undefined,state:initial()};cache.set(actions,saved);
  }
  advance(saved.state,target,actions,level);saved.count=actions.length;saved.last=actions.at(-1);
  const s=advance(clone(saved.state),t,actions,level);
  return{...s,score:Math.floor(Math.min(s.lives?time:s.lastHit,50000)/100)};
}
export function runnerPose(actions:readonly Action[],time:number){return runnerState(-1,actions,time);}
export function runnerCanAct(state:ReturnType<typeof runnerState>,type:string){
  return type==='jump'?state.grounded&&state.time-state.jump>=120:type==='slide'&&state.time-state.slide>=120;
}

/** Ground-only route used by replay/load checks. Roof routes are optional skill routes. */
export function runnerSafeActions(seed:number):Action[]{
  const level=runnerLevel(seed),out:Action[]=[];let lane=1;
  const events=[...level.obstacles.filter(o=>o.height===0).map(o=>o.hitAt),...level.trains.map(tr=>9000+Math.floor((tr.startAt-9000)/7000)*7000-1100)].sort((a,b)=>a-b);
  for(const at of [...new Set(events)]){
    let t=Math.max(0,at-330);
    const upcoming=level.trains.filter(tr=>trainCorridor(tr,at));
    const blocked=level.obstacles.filter(o=>o.height===0&&Math.abs(o.hitAt-at)<400).map(o=>o.lane);
    const free=[0,1,2].filter(l=>!upcoming.some(tr=>tr.lane===l)&&!blocked.includes(l));
    const desired=free.includes(lane)?lane:free.filter(l=>!level.trains.some(tr=>t>=tr.startAt-(tr.ramp?650:0)-250&&t<tr.endAt&&tr.lane>=Math.min(l,lane)&&tr.lane<=Math.max(l,lane))).sort((a,b)=>Math.abs(a-lane)-Math.abs(b-lane))[0];
    if(desired===undefined)continue;
    while(lane!==desired){lane+=Math.sign(desired-lane);out.push({t,type:'lane',value:lane});t+=90;}
  }
  return out.sort((a,b)=>a.t-b.t);
}
