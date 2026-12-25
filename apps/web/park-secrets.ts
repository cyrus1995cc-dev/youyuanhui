// Client-only discoveries. Arrivals use the same walkable roads as the server;
// none of these interactions award fragments or touch gift inventory.
import {ENTRY_COCOA_CART,SNOWMEN,at,LANDMARKS,PARK_RAIL_STATION,RIDES} from '../../packages/park.ts';
// Reuse the quiet west-plaza bench. The market junction stays clear of added
// furniture, and the walking arrival remains in front of the existing seat.
export const COCOA_REST={bench:at(449,647),arrival:at(439,666),actor:{width:72,height:105,footOffset:-6}} as const;
export const SECRET_SPOTS = [
  {id:'gift',title:'礼盒祝福',action:'打开祝福礼盒',hint:'热可可车上发光的金色礼盒',x:ENTRY_COCOA_CART.x+5,y:ENTRY_COCOA_CART.y+86},
  // Stand beside the small snowman; a front-centre arrival hides its face and hat.
  {id:'snow-entry',title:'抱抱雪人',action:'抱抱雪人',hint:'点点雪人，收下一个暖暖的拥抱',x:SNOWMEN.entry.x-110,y:SNOWMEN.entry.y+40},
  {...LANDMARKS.find(p=>p.id==='rink')!,id:'skate',title:'溜溜溜冰',action:'上冰滑一圈',hint:'换方向、加减速，随时可下冰'},
  {...LANDMARKS.find(p=>p.id==='tree')!,id:'wish',title:'九吨心愿圣诞树',action:'许一个双旦心愿',hint:'让星光捎去你的心愿'},
  {...LANDMARKS.find(p=>p.id==='castle')!,id:'castle',title:'城堡烟花秀',action:'开启城堡星光秀',hint:'彩光、流星与烟花，为你亮起'},
  {id:'cocoa',title:'来杯热可可',action:'坐下喝杯热可可',hint:'广场西侧 · 推摇杆继续出发',...COCOA_REST.arrival},
  {...LANDMARKS.find(p=>p.id==='stage')!,id:'stage',title:'动感音乐台',action:'点播冬夜星光曲',hint:'乐队、聚光灯与音符，为你开演'},
  {id:'train',title:'嘟嘟小火车',action:'等候小火车',hint:'到站台等车，轻点车头能听到嘟嘟声',...PARK_RAIL_STATION.arrival},
] as const;
export type SecretSpot=typeof SECRET_SPOTS[number];
export type SecretId=SecretSpot['id'];
export type Wish='健康'|'顺利'|'快乐';
export const WISHES:Wish[]=['健康','顺利','快乐'];
export function secretSpot(id:string){return SECRET_SPOTS.find(p=>p.id===id);}
// The map brings visitors to the right aisle. The front row extends left
// across the band, so someone at the central stairs can also start a song.
export function secretDistance(spot:SecretSpot,point:{x:number;y:number}){
  const x=spot.id==='stage'?Math.max(RIDES.stage.x-150,Math.min(spot.x,point.x)):spot.x;
  return Math.hypot(x-point.x,spot.y-point.y);
}
export function nearbySecret(point:{x:number;y:number}){
  let closest:SecretSpot|null=null,distance=145;
  for(const p of SECRET_SPOTS){const d=secretDistance(p,point);if(d<distance){closest=p;distance=d;}}
  return closest;
}
