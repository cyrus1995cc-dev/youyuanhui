import {PARK_BUILDINGS,RIDES,PARK_GATE,LANDMARKS} from '../../packages/park.ts';
import {TREE_ART_RATIO,CASTLE_ART_RATIO} from './park-architecture-art.ts';
import {PARK_FONT} from './typography.ts';
export type PhotoFrame={x:number;y:number;width:number;height:number};
export type PhotoSpot=typeof LANDMARKS[number]&{zoneX:number;zoneY:number;zoneRadius:number};
const landmark=(id:string)=>LANDMARKS.find(p=>p.id===id)!;
export const FERRIS_ZONE_RADIUS=420;
// These are areas rather than single camera marks. A group can spread out on
// the paving around a landmark, open the photo action from any point in the
// area, and still be included in one frame. The landmark coordinates remain
// the guide targets used by the map shortcuts.
export const PHOTO_SPOTS:PhotoSpot[]=[
  {...landmark('gate'),zoneX:landmark('gate').x,zoneY:landmark('gate').y,zoneRadius:380},
  {...landmark('tree'),zoneX:landmark('tree').x,zoneY:landmark('tree').y,zoneRadius:360},
  {...landmark('ferris'),zoneX:landmark('ferris').x,zoneY:landmark('ferris').y,zoneRadius:FERRIS_ZONE_RADIUS},
  {...landmark('castle'),zoneX:landmark('castle').x,zoneY:landmark('castle').y,zoneRadius:420},
];
export function photoSpotAt(position:{x:number;y:number}){
  return PHOTO_SPOTS.find(spot=>Math.hypot(spot.zoneX-position.x,spot.zoneY-position.y)<=spot.zoneRadius)||null;
}
export function photoFrame(spot:string,position:{x:number;y:number}):PhotoFrame{
 let left:number,right:number,top:number,bottom:number,aspect:number;
 if(spot==='gate'){
  const g=PARK_GATE;left=g.x-g.width/2-80;right=g.x+g.width/2+80;top=g.y-g.width*g.ratio-60;bottom=g.y+120;aspect=4/3;
 }else if(spot==='ferris'){
  const r=RIDES.ferris;left=r.x-500*r.scale;right=r.x+500*r.scale;top=r.y-1185*r.scale;bottom=r.y+100;aspect=4/5;
 }else{
  const b=PARK_BUILDINGS.find(p=>p.id===spot)!;
  left=b.x-b.width/2-75;right=b.x+b.width/2+75;
  top=b.y-b.width*(spot==='tree'?TREE_ART_RATIO:CASTLE_ART_RATIO)*b.origin![1]-(spot==='tree'?100:70);bottom=b.y+90;aspect=spot==='castle'?4/3:4/5;
 }
 const zone=PHOTO_SPOTS.find(p=>p.id===spot);
 if(zone){
  left=Math.min(left,zone.zoneX-zone.zoneRadius);right=Math.max(right,zone.zoneX+zone.zoneRadius);
  top=Math.min(top,zone.zoneY-zone.zoneRadius);bottom=Math.max(bottom,zone.zoneY+zone.zoneRadius);
 }
 left=Math.min(left,position.x-280);right=Math.max(right,position.x+280);
 top=Math.min(top,position.y-190);bottom=Math.max(bottom,position.y+190);
 const width=Math.max(right-left,(bottom-top)*aspect),height=width/aspect;
 return{x:(left+right-width)/2,y:(top+bottom-height)/2,width,height};
}
export type PhotoPerson={name:string;x:number;y:number};
// Nameplates are drawn in photo pixels, so zooming out never makes names tiny.
export function drawPhotoNames(c:CanvasRenderingContext2D,people:PhotoPerson[],width:number,height:number){
 const used:{x:number;y:number;w:number;h:number}[]=[],font=Math.max(12,Math.min(18,width*.031));
 c.font=`600 ${font}px ${PARK_FONT}`;c.textAlign='center';c.textBaseline='middle';
 for(const p of people){
  if(p.x<0||p.x>width||p.y<0||p.y>height-15)continue;
  const lines:string[]=[];let line='';const max=Math.min(185,width*.52),total=c.measureText(p.name).width,limit=Math.min(max-16,total/Math.max(1,Math.ceil(total/(max-16)))+font*.45);
  for(const char of p.name){if(line&&c.measureText(line+char).width>limit){lines.push(line);line='';}line+=char;}if(line)lines.push(line);
  const w=Math.max(...lines.map(l=>c.measureText(l).width))+16,h=lines.length*(font+3)+8;
  const x=Math.max(w/2+4,Math.min(width-w/2-4,p.x));let y=Math.min(height-h-4,p.y+8);
  for(let n=0;n<12&&used.some(r=>x-w/2<r.x+r.w+3&&x+w/2>r.x-3&&y<r.y+r.h+3&&y+h>r.y-3);n++)y+=h+4;
  if(y+h>height-3){y=Math.max(3,p.y-h-60);}
  used.push({x:x-w/2,y,w,h});
  if(Math.abs(y-p.y)>25){c.strokeStyle='#efd7a4';c.lineWidth=1;c.beginPath();c.moveTo(p.x,p.y+3);c.lineTo(x,y);c.stroke();}
  c.fillStyle='rgba(30,56,65,.9)';c.beginPath();c.roundRect(x-w/2,y,w,h,6);c.fill();
  c.strokeStyle='rgba(247,221,163,.85)';c.lineWidth=.8;c.stroke();c.fillStyle='#fff5db';
  lines.forEach((l,i)=>c.fillText(l,x,y+4+(font+3)*(i+.5)));
 }
 c.textAlign='start';c.textBaseline='alphabetic';
}
