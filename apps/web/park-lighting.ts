import {KIOSK_SITES,PARK_BUILDINGS,RIDES} from '../../packages/park.ts';
import {FESTIVE_LAMPS} from './park-festive-layout.ts';
import {PARK_THEME} from './park-theme.ts';

export type GroundLight={x:number;y:number;rx:number;ry:number;strength:number};
const castle=PARK_BUILDINGS.find(b=>b.id==='castle')!;
// Shared positions for baked paving light and moving characters. Indexed once
// so each visitor only samples sources in their own small neighbourhood.
export const ENTRANCE_LIGHTS:GroundLight[]=[
 {x:castle.x,y:castle.y+46,rx:260,ry:150,strength:.72},
 ...KIOSK_SITES.map(s=>({x:s.threshold.x,y:s.threshold.y+34,rx:158,ry:112,strength:.58})),
];
const sources:GroundLight[]=[...ENTRANCE_LIGHTS,
 ...FESTIVE_LAMPS.map(l=>({x:l.glowX,y:l.glowY,rx:175,ry:115,strength:.48})),
 {x:RIDES.stage.x,y:RIDES.stage.y+35,rx:250,ry:140,strength:.42},
];
const cellSize=256,cells=new Map<string,GroundLight[]>();
for(const light of sources)for(let y=Math.floor((light.y-light.ry)/cellSize);y<=Math.floor((light.y+light.ry)/cellSize);y++)for(let x=Math.floor((light.x-light.rx)/cellSize);x<=Math.floor((light.x+light.rx)/cellSize);x++){
 const key=x+','+y,list=cells.get(key)||[];list.push(light);cells.set(key,list);
}
export function actorLightStrength(x:number,y:number){
 let warmth=0;
 for(const source of cells.get(Math.floor(x/cellSize)+','+Math.floor(y/cellSize))||[]){
  const d=((x-source.x)/source.rx)**2+((y-source.y)/source.ry)**2;
  if(d<1)warmth=Math.max(warmth,(1-d)**2*source.strength);
 }
 return warmth;
}
export function actorTintAt(x:number,y:number){
 const amount=Math.round(actorLightStrength(x,y)*32)/32;
 if(!amount)return PARK_THEME.actor;
 const base=PARK_THEME.actor,channel=(shift:number,target:number)=>Math.round(((base>>shift)&255)*(1-amount)+target*amount);
 return(channel(16,255)<<16)|(channel(8,235)<<8)|channel(0,204);
}
