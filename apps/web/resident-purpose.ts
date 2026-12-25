import {LANDMARKS} from '../../packages/park.ts';
import {COCOA_REST} from './park-secrets.ts';
import {RESIDENT_FRIENDSHIPS} from './resident-cast.ts';
import type {Point,ResidentIdentity} from './residents.ts';
import {residentSeed,residentArea} from './resident-distribution.ts';
import {MUSIC_AUDIENCE} from './park-renewal-layout.ts';
export type ResidentPurpose=Point&{kind:'friend'|'wish'|'cocoa'|'view'|'music';friend?:string};
export function residentPurpose(person:ResidentIdentity,from:Point,trip:number,neighbors:{id:string;x:number;y:number;destination?:Point}[]):ResidentPurpose|null{
 const friendship=RESIDENT_FRIENDSHIPS.filter(p=>p.a===person.id||p.b===person.id),edge=friendship[trip%Math.max(1,friendship.length)];
 const friend=edge&&neighbors.find(p=>p.id===(edge.a===person.id?edge.b:edge.a));
 const place=LANDMARKS.find(p=>p.id===person.place);
 const seat=MUSIC_AUDIENCE[(trip+residentSeed(person.id))%MUSIC_AUDIENCE.length];
 const music=residentArea(from).id==='music'&&Math.hypot(from.x-seat.x,from.y-seat.y)<650&&Math.hypot(from.x-seat.x,from.y-seat.y)>130&&!neighbors.some(p=>Math.hypot((p.destination||p).x-seat.x,(p.destination||p).y-seat.y)<105);
 // Keep regular wandering between activities. A missing or remote preference
 // should not cancel another reachable outing in the same neighbourhood.
 if((trip+residentSeed(person.id))%3===2)return null;
 const goals:(ResidentPurpose|null)[]=[friend?{...friend,kind:'friend',friend:friend.id}:null,place?{x:place.x,y:place.y,kind:place.id==='tree'?'wish':'view'}:null,person.kind==='girl'?{...COCOA_REST.arrival,kind:'cocoa'}:null,music?{...seat,kind:'music'}:null];
 const start=(trip+residentSeed(person.id))%goals.length;
 // Only choose outings in this resident's reachable neighbourhood. The path
 // planner still validates every paving segment; no teleporting to a landmark.
 for(let i=0;i<goals.length;i++){
  const goal=goals[(start+i)%goals.length];
  if(!goal||Math.hypot(goal.x-from.x,goal.y-from.y)>1100)continue;
  const reservations=neighbors.filter(p=>p.id!==goal.friend&&Math.hypot((p.destination||p).x-goal.x,(p.destination||p).y-goal.y)<210).length;
  if(reservations<(goal.kind==='friend'?1:2))return goal;
 }
 return null;
}
