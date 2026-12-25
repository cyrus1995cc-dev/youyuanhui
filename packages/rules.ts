import {gameInfo,seeded,shuffled,type Action,type GameId} from './protocol.ts';
export const RULES_VERSION=2;
import {SNOW_VERSION,snowState} from './snow.ts';
export {snowTargets} from './snow.ts';
import {RUNNER_VERSION} from './runner.ts';
import {jumpMotion,jumpObstacles as originalCourse} from './rules-v2.ts';
export const gameRulesVersion=(game:GameId)=>game==='runner'?RUNNER_VERSION:game==='snow'?SNOW_VERSION:game==='pack'?3:RULES_VERSION;
export {runnerObstacles,runnerStars,runnerTrains,runnerPose,runnerState} from './runner.ts';
import {runnerState} from './runner.ts';
function memoSeed<T>(fn:(seed:number)=>T){const cache=new Map<number,T>();return(seed:number)=>{let value=cache.get(seed);if(value===undefined){value=fn(seed);if(cache.size>=48)cache.delete(cache.keys().next().value!);cache.set(seed,value);}return value;};}

export {packingOrders} from './rules-v1.ts';
export type FallingItem={id:number;born:number;x:number;bad:boolean;fall:number};
export function giftSchedule(seed:number,duration=35):FallingItem[]{const r=seeded(seed),items:FallingItem[]=[];let born=0;while(born<duration*1000){const u=born/(duration*1000);items.push({id:items.length,born,x:35+r()*290,bad:r()<.25,fall:2500-u*750+r()*180});born+=Math.round(570-u*200);}return items;}
export function memoryDeck(seed:number){return shuffled(Array.from({length:16},(_,i)=>Math.floor(i/2)),seed);}
export const SPOTS=[{x:.23,y:.25,r:.065},{x:.76,y:.24,r:.065},{x:.48,y:.53,r:.065},{x:.19,y:.77,r:.065},{x:.79,y:.78,r:.065}];
export function spotRounds(seed:number){return shuffled([0,1,2,3,4,5,6,7],seed).slice(0,3);}
export function spotSelection(_seed:number){return Array.from({length:15},(_,i)=>i);}
// Keep the original obstacle spacing and flight curve. In the new course,
// every third obstacle is a low arch that requires riding the sled.
export {jumpMotion};
export type JumpObstacle={id:number;hitAt:number;kind:'box'|'stump'|'gap'|'gate';height:number};
export const jumpObstacles=memoSeed((seed:number):JumpObstacle[]=>
  originalCourse(seed).map(o=>o.id%3===1?{...o,kind:'gate',height:0}:o)
);
const SLIDE_MS=1800;

function replayJump(actions:readonly Action[],time:number,obstacles:readonly JumpObstacle[]){
  const hits:number[]=[];
  let start=-10000,slide=-10000,lastHit=-10000,release:number|undefined;
  let cursor=0;
  // Consume each event once, in the same order on the canvas and on the server.
  function advanceTo(at:number){
    while(cursor<actions.length&&actions[cursor].t<=at){
      const action=actions[cursor++];
      if(action.type==='jump'&&action.t-start>300&&jumpMotion(start,release,action.t)<=.1){
        start=action.t;
        release=undefined;
      }else if(action.type==='release'&&release===undefined){
        release=action.t;
      }else if(action.type==='slide'){
        slide=action.t;
      }
    }
    const height=jumpMotion(start,release,at);
    const sliding=slide>start&&slide>lastHit&&at-slide<SLIDE_MS&&height<=.1;
    return {height,sliding};
  }
  for(const obstacle of obstacles){
    if(obstacle.hitAt>time)break;
    const pose=advanceTo(obstacle.hitAt);
    const clear=obstacle.kind==='gate'?pose.sliding:pose.height>=obstacle.height;
    if(clear||obstacle.hitAt-lastHit<900)continue;
    lastHit=obstacle.hitAt;
    hits.push(obstacle.id);
    if(hits.length===2)break;
  }
  const pose=advanceTo(time);
  const lives=2-hits.length;
  const score=Math.floor(Math.min(lives===0?lastHit:time,45000)/100);
  return {...pose,start,release,lives,lastHit,hits,score};
}

export function jumpPose(actions:readonly Action[],time:number){
  const {height,start,release}=replayJump(actions,time,[]);
  return {height,start,release};
}
export function jumpState(seed:number,actions:readonly Action[],time:number){
  return replayJump(actions,time,jumpObstacles(seed));
}
export function evaluate(game:GameId,seed:number,actions:Action[],elapsed:number){const info=gameInfo(game);if(!Number.isFinite(elapsed)||elapsed<0||actions.length>4000)throw new Error('挑战记录异常');let previous=-1;for(const a of actions){if(!a||!Number.isFinite(a.t)||a.t<0||a.t<previous||a.t>elapsed+150||a.t>info.duration*1000+200||typeof a.type!=='string'||a.value!==undefined&&!Number.isFinite(a.value))throw new Error('挑战操作时间异常');previous=a.t;}let score=0;
 if(game==='catch'){const moves=actions.filter(a=>a.type==='move');for(const a of moves)if(a.value===undefined||a.value<0||a.value>360)throw new Error('移动记录异常');for(const item of giftSchedule(seed)){const at=item.born+item.fall;if(at>elapsed)continue;let x=180;for(const a of moves){if(a.t>at)break;x=a.value!;}if(Math.abs(x-item.x)<38)score+=item.bad?-20:10;}score=Math.max(0,score);}
 else if(game==='memory'){const deck=memoryDeck(seed),paired=new Set<number>();let first=-1,blocked=0;for(const a of actions){if(a.type!=='flip'||!Number.isInteger(a.value)||a.value!<0||a.value!>=deck.length||a.t<blocked||paired.has(a.value!))continue;const i=a.value!;if(first<0)first=i;else if(first!==i){if(deck[first]===deck[i]){paired.add(first);paired.add(i);blocked=a.t+280;}else blocked=a.t+680;first=-1;}}score=paired.size/2;}
 else if(game==='spot'){const selection=spotSelection(seed),found=new Set<number>();let blocked=-1;for(const a of actions){if(a.t<blocked)continue;if(a.type==='miss')blocked=a.t+700;else if(a.type==='spot'&&Number.isInteger(a.value)&&selection.includes(a.value!)&&Math.floor(a.value!/5)===Math.floor(found.size/5)){found.add(a.value!);if(found.size%5===0)blocked=a.t+900;}}score=found.size;}
 else if(game==='snow'){score=snowState(seed,actions,elapsed).score;}
 else{const state=game==='runner'?runnerState(seed,actions,elapsed):jumpState(seed,actions,elapsed);return{...state,passed:state.lives>0&&elapsed>=info.duration*1000-100};}
 return{score,passed:score>=info.target&&(!['catch','snow'].includes(game)||elapsed>=info.duration*1000-100),lives:3};}
