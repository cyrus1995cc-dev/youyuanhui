import {RIDES,PARK_BUILDINGS,KIOSK_SITES,onParkGround,trainPoint,PARK_RAIL_STATION,at} from '../../packages/park.ts';
import {seeded} from '../../packages/protocol.ts';
import {FESTIVE_LAMPS} from './park-festive-layout.ts';
import {STALL_EXHIBITS} from './park-life-layout.ts';

export const RENEWAL_ASSET='/assets/park-renewal-v13/';
export const TRAIN_STATION=PARK_RAIL_STATION;
export const BAND_KINDS=['elf','ginger','reindeer'] as const;
export const BAND_STAGE_Y=RIDES.stage.y-RIDES.stage.width*(1019/1354)*.19;
export function bandFrame(elapsed:number,index:number,reduced=false){return reduced?1:(Math.floor(elapsed/210)+index)%4;}

export type PlantPlacement={x:number;y:number;width:number;key:string};
// Decorative only: the same navigable roads and collision shapes stay intact.
export function parkPlantings():PlantPlacement[]{
 const random=seeded(91225),result:PlantPlacement[]=[],rail=Array.from({length:180},(_,i)=>trainPoint(i/180));
 for(let y=360;y<4350;y+=240)for(let x=60;x<4380;x+=235){
  const px=x+((Math.round(y/240)%2)*70)+(random()-.5)*155,py=y+(random()-.5)*175,roll=random(),size=random();
  if(onParkGround(px,py)||[[70,0],[-70,0],[0,45],[0,-45]].some(([dx,dy])=>onParkGround(px+dx,py+dy)))continue;
  if(((px-RIDES.lake.x)/(RIDES.lake.rx+125))**2+((py-RIDES.lake.y)/(RIDES.lake.ry+100))**2<1)continue;
  if(py>RIDES.lake.y&&py<RIDES.lake.y+RIDES.lake.ry+340&&Math.abs(px-RIDES.lake.x)<RIDES.lake.rx+80)continue;
  if(PARK_BUILDINGS.some(b=>Math.abs(b.x-px)<b.width*.7&&py>b.y-240&&py<b.y+150))continue;
  if(KIOSK_SITES.some(s=>Math.hypot(px-s.npc.x,py-s.npc.y)<270))continue;
  if(STALL_EXHIBITS.some(s=>Math.abs(px-s.x)<s.size*.7+65&&Math.abs(py-s.y)<140))continue;
  if(FESTIVE_LAMPS.some(p=>Math.abs(p.x-px)<100&&py>p.y-70&&py<p.y+180))continue;
  if(rail.some(p=>Math.hypot(p.x-px,p.y-py)<112)||Math.hypot(px-TRAIN_STATION.x,py-TRAIN_STATION.y)<210)continue;
  // Small neighbourhoods share a planting character without a uniform grid
  // of identical conifers. Snow gaps keep the buildings' silhouettes readable.
  const grove=Math.sin(px/470)+Math.cos(py/530);
  const key=roll<.28?'pine':roll<.60?'park-greenery':roll<.80?'park-drift':grove>.25?'park-birch':'shrub';
  const width=key==='pine'?190+size*60:key==='park-birch'?120+size*32:key==='park-drift'?175+size*50:150+size*48;
  result.push({x:px,y:py,width,key});
 }
 return result;
}

// Staggered positions on the public paving below the stage, with gaps for
// through traffic. Existing named residents visit and leave these positions.
export const MUSIC_AUDIENCE=[at(410,833),at(457,820)] as const;
