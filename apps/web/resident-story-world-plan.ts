import {RIDES,at} from '../../packages/park.ts';
import type {ResidentMemory} from './resident-story.ts';
import type {ResidentPurpose} from './resident-purpose.ts';
import type {Point} from './residents.ts';

export type StoryWorldPlans={music:'count'|'solo'|null;photo:'timer'|'extra'|null;cookies:'two'|'blind'|null};
export type StoryNeighbor=Point&{id:string;destination?:Point};
export function storyWorldPlans(memory:ResidentMemory):StoryWorldPlans{
 const chosen=<T extends string>(arc:string,options:readonly T[]):T|null=>{
  const value=memory.choices[arc+'-choice'];
  return memory.read.includes(arc+'-plan')&&options.includes(value as T)?value as T:null;
 };
 return{music:chosen('music',['count','solo']),photo:chosen('photo',['timer','extra']),cookies:chosen('cookies',['two','blind'])};
}

// These are the existing paved audience shoulders, not the stage or its stairs.
// Two places leave room for an occupied audience seat and through traffic.
export const MUSIC_PREP_SPOTS={count:{x:RIDES.stage.x+190,y:RIDES.stage.y+100},solo:{x:RIDES.stage.x-170,y:RIDES.stage.y+130}} as const;
// The camera stands outside the left gate column, on the snow shoulder. Its
// floor marks stay in the existing central passage, within walking bounds.
export const PHOTO_PREP_SITE=at(495,1125);
export function storyMusicPurpose(plans:StoryWorldPlans,id:string,from:Point,trip:number,neighbors:readonly StoryNeighbor[]):ResidentPurpose|null{
 if(!plans.music||trip%3===2)return null;
 if(id==='ginger-13'){
  const target=MUSIC_PREP_SPOTS[plans.music],distance=Math.hypot(from.x-target.x,from.y-target.y);
  if(distance<130||distance>1800||neighbors.some(n=>Math.hypot((n.destination||n).x-target.x,(n.destination||n).y-target.y)<105))return null;
  return{...target,kind:'music'};
 }
 // 铃铛 can meet 麦芽 on their normal paved routes. Neither is teleported or
 // commandeered while talking to the player; the existing planner owns motion.
 if(id==='elf-1'){
  const friend=neighbors.find(n=>n.id==='ginger-13');if(!friend)return null;
  const distance=Math.hypot(friend.x-from.x,friend.y-from.y);
  if(distance<170||distance>700||neighbors.filter(n=>n.id!==friend.id&&Math.hypot((n.destination||n).x-friend.x,(n.destination||n).y-friend.y)<190).length>=2)return null;
  return{x:friend.x,y:friend.y,kind:'friend',friend:friend.id};
 }
 return null;
}

export function storyMusicMoment(plans:StoryWorldPlans,a:string,b:string){
 if(!plans.music||![a,b].includes('elf-1')||![a,b].includes('ginger-13'))return null;
 return{a:'elf-1',b:'ginger-13',gesture:'music',line:plans.music==='count'?'铃铛：先一起数四拍？麦芽：好，让我把起拍再听一遍。':'铃铛：先说说你卡在哪一小段。麦芽：开头那两拍，我还想多听一遍。'};
}
