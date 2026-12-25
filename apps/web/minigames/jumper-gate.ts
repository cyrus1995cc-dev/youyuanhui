import type {Action} from '../../../packages/protocol.ts';
import {jumpObstacles,jumpState,type JumpObstacle} from '../../../packages/rules.ts';

// Leave the previous landing clear. A tap while the button is highlighted
// fits inside the 1.8 s sled ride, even if the key is released at once.
export function gateCueStart(course:readonly JumpObstacle[],gate:JumpObstacle){
 const previous=course[gate.id-1];
 return Math.max(gate.hitAt-1450,previous?previous.hitAt+220:0);
}

export type GateCue='go'|'retry'|'ready'|'miss'|null;

export function gateCue(seed:number,actions:readonly Action[],time:number,state:ReturnType<typeof jumpState>):GateCue{
 const course=jumpObstacles(seed);
 if(time-state.lastHit<780&&course[state.hits.at(-1)??-1]?.kind==='gate')return 'miss';
 const next=course.find(o=>o.hitAt>time);
 if(next?.kind!=='gate'||time<gateCueStart(course,next))return null;
 // A rider can still be seated now but stand up just before the crossbar.
 if(jumpState(seed,actions,next.hitAt).sliding)return 'ready';
 return state.sliding?'retry':'go';
}
