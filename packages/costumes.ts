import type {Facing} from './locomotion.ts';

export const COSTUMES = [
  {id:'lantern', name:'提灯探险', detail:'系上红围巾，提灯出发'},
  {id:'reindeer', name:'粉雪麋鹿', detail:'粉雪斗篷，金铃叮当'},
  {id:'scholar', name:'雪夜书童', detail:'戴上圆眼镜，带上雪花书'},
  {id:'ribbon', name:'暖冬送礼', detail:'金色蝴蝶结，怀抱惊喜'},
] as const;
export type CostumeId = typeof COSTUMES[number]['id'];
export function validCostume(value:unknown):value is number{return Number.isInteger(value)&&Number(value)>=0&&Number(value)<COSTUMES.length;}
export function costumeIndex(value:unknown){return validCostume(value)?value:0;}
export function defaultCostume(employee:string){let hash=2166136261;for(const c of employee)hash=Math.imul(hash^c.charCodeAt(0),16777619);return (hash>>>0)%COSTUMES.length;}
export const costumeAsset=(index:number,part:string)=>`/assets/tonzong-outfits-v2/${COSTUMES[costumeIndex(index)].id}/${part}.webp`;
export const costumeTexture=(index:number,part:string)=>`costume-${COSTUMES[costumeIndex(index)].id}-${part}`;
export const costumeRow=(facing:Facing)=>['front','back','left','right'].indexOf(facing);

// Most of the idle is the exact planted walking seed. A short, staggered blink
// and shoulder settling are locally animated, with no network frame traffic.
export function costumeIdleFrame(elapsed:number,phase:number,reduced=false){
  if(reduced||elapsed<900)return 0;
  const cycle=((elapsed-900+phase*713)%5400+5400)%5400;
  return cycle<4550?0:cycle<4670?1:cycle<4960?2:3;
}
