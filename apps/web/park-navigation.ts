import {route} from '../../packages/navigation.ts';
import {WALK_SPEED} from '../../packages/protocol.ts';

type Point={x:number;y:number};
export type GuidedRoute={path:Point[];clearance:number};
export const GUIDE_ARRIVAL_RADIUS=8;
export const GUIDE_SERVER_RADIUS=42;
export const GUIDE_CORRECTION_RADIUS=155;
export const GUIDE_SETTLE_MS=500;

export function reachedGuideGoal(goal:Point,client:Point,server:Point){
 return Math.hypot(goal.x-client.x,goal.y-client.y)<=GUIDE_ARRIVAL_RADIUS+2&&Math.hypot(goal.x-server.x,goal.y-server.y)<=GUIDE_SERVER_RADIUS;
}

export function sendGuideInput(previous:Point,next:Point,elapsed:number){
 // Use the server's 50 ms movement tick. Send brakes and sharp turns even
 // between ticks so the server does not continue along the previous leg.
 return elapsed>=48||Math.hypot(next.x-previous.x,next.y-previous.y)>.38;
}

// Try the more comfortable path first. At narrow entrances, use the same
// paving mask with less clearance rather than substituting a new destination.
export function planWalk(from:Point,to:Point,maxClearance=48):GuidedRoute|null{
 for(const clearance of new Set([maxClearance,32,18].filter(n=>n<=maxClearance))){
  const path=route(from,to,clearance);
  if(path.length)return {path,clearance};
 }
 return null;
}

export function guideInput(position:Point,path:Point[],dt:number):Point|null{
 while(path.length&&Math.hypot(path[0].x-position.x,path[0].y-position.y)<=(path.length===1?GUIDE_ARRIVAL_RADIUS:.5))path.shift();
 const next=path[0];
 if(!next||dt<=0)return null;
 const x=next.x-position.x,y=next.y-position.y,scale=1/Math.max(Math.hypot(x,y),WALK_SPEED*dt);
 return {x:x*scale,y:y*scale};
}
