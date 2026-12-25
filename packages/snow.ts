import {seeded,type Action} from './protocol.ts';

export const SNOW_VERSION=3;
export const SNOW_THROW_INTERVAL=200;
export const SNOW_FLIGHT=180;
export type SnowTarget={id:number;cell:number;row:number;kind:'normal'|'gold'|'gift';bad:boolean;born:number;duration:number;moving:boolean;phase:number};
const cache=new Map<number,SnowTarget[]>();
export function snowTargets(seed:number):SnowTarget[]{
 let result=cache.get(seed);if(result)return result;
 const r=seeded(seed);result=[];
 // Every wave has a readable window and a short empty reset. The difficulty
 // comes from choosing between simultaneous targets, rather than tiny hit areas.
 for(let born=650,wave=0;born<33800;wave++){
  const stage=born<8000?0:born<25000?1:2,duration=[1350,1250,1150][stage];
  const count=stage===0?1:2,first=Math.floor(r()*9);
  const waveTargets:SnowTarget[]=[];
  for(let n=0;n<count;n++){
   const cell=n===0?first:(first+3+Math.floor(r()*5))%9;
   const roll=r(),kind=stage===0?'normal':roll<.23?'gift':roll<.42?'gold':'normal';
   const target:SnowTarget={id:result.length,cell,row:Math.floor(cell/3),kind,bad:kind==='gift',born,duration:kind==='gold'?duration-100:duration,moving:stage>0&&(n===0||stage===2),phase:r()*Math.PI*2};
   // Preserve all v3 random draws and scoring fields. Only presentation changes.
   const peer=waveTargets.find(t=>t.row===target.row&&t.moving);
   if(target.moving&&peer)target.phase=peer.phase;
   waveTargets.push(target);result.push(target);
  }
  born+=duration+180;
 }
 if(cache.size>=48)cache.delete(cache.keys().next().value!);cache.set(seed,result);return result;
}
export function snowTargetPose(target:SnowTarget,time:number){
 const row=target.row,spread=[.225,.242,.258][row];
 // Mid-round targets stay inside their slot beside a fixed plaque. In the
 // finale both move; same-row pairs share a phase and keep a constant gap.
 const finale=target.born>=25000,travel=finale?.085:.04,pace=finale?560:680;
 return{x:.5+(target.cell%3-1)*spread+(target.moving?Math.sin((time-target.born)/pace+target.phase)*travel:0),y:[.404,.566,.712][row],height:[.142,.146,.148][row]};
}
export function snowState(seed:number,actions:readonly Action[],time:number){
 const targets=snowTargets(seed),hit=new Set<number>();let score=0,lastThrow=-1000;
 const events:{t:number;delta:number;breaks:boolean}[]=[];
 for(const a of actions){
  if(a.t>time)break;
  if(!['snow','snow-miss'].includes(a.type)||a.t-lastThrow<SNOW_THROW_INTERVAL)continue;
  lastThrow=a.t;
  if(a.type==='snow-miss'){events.push({t:a.t,delta:0,breaks:true});continue;}
  if(!Number.isInteger(a.value))continue;
  const target=targets[a.value!];
  if(!target||hit.has(target.id)||a.t<target.born||a.t>=target.born+target.duration)continue;
  hit.add(target.id);const delta=target.bad?-2:target.kind==='gold'?2:1;
  score+=delta;events.push({t:a.t,delta,breaks:target.bad});
 }
 for(const target of targets)if(!target.bad&&!hit.has(target.id)&&target.born+target.duration<=time)events.push({t:target.born+target.duration,delta:0,breaks:true});
 events.sort((a,b)=>a.t-b.t||Number(b.breaks)-Number(a.breaks));
 let streak=0,bestStreak=0;for(const e of events){if(e.breaks)streak=0;else{streak++;bestStreak=Math.max(bestStreak,streak);}}
 return{score:Math.max(0,score),streak,bestStreak,hit,lastThrow};
}
