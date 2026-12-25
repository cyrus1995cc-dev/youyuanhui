import type {Point} from './residents.ts';

export type ResidentBlocker=Point&{radius:number};
// Already-overlapping walkers must be allowed to separate. Rejecting every
// point inside the personal-space radius leaves both neighbours stuck forever.
export function residentStepClear(from:Point,to:Point,blockers:ResidentBlocker[]){
 return blockers.every(q=>{
  const before=Math.hypot(from.x-q.x,from.y-q.y),after=Math.hypot(to.x-q.x,to.y-q.y);
  return after>=q.radius||(before<q.radius&&after>before+.001);
 });
}

// A bounded local sidestep keeps walkers on paving, with a stable passing side.
// There is no path search, teleport or network traffic in this per-frame step.
export function residentWalkStep(from:Point,target:Point,step:number,blockers:ResidentBlocker[],canStep:(a:Point,b:Point)=>boolean,side=1):Point|null{
 if(step<=0)return null;
 const angle=Math.atan2(target.y-from.y,target.x-from.x);
 for(const turn of [0,30,-30,60,-60,90,-90,120,-120,155,-155,180]){
  const heading=angle+turn*side*Math.PI/180;
  const p={x:from.x+Math.cos(heading)*step,y:from.y+Math.sin(heading)*step};
  if(residentStepClear(from,p,blockers)&&canStep(from,p))return p;
 }
 return null;
}
