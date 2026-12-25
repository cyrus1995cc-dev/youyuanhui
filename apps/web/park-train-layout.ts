import {trainPoint,PARK_RAIL_STATION} from '../../packages/park.ts';

export type RailPoint={x:number;y:number;angle:number};
export const RAIL_PROJECTION=.48,RAIL_GAUGE=27;
export const TRAIN_LENGTHS=[118,124,124,124] as const;
export const TRAIN_COUPLING_GAP=7,TRAIN_HITCH_HEIGHT=14;
export const TRAIN_CYCLE=180000,TRAIN_DWELL=5500,TRAIN_RAMP=6500;
const COUNT=2048;
const nodes=Array.from({length:COUNT+1},(_,i)=>({...trainPoint(i/COUNT),distance:0}));
for(let i=1;i<nodes.length;i++)nodes[i].distance=nodes[i-1].distance+Math.hypot(nodes[i].x-nodes[i-1].x,(nodes[i].y-nodes[i-1].y)/RAIL_PROJECTION);
export const RAIL_LENGTH=nodes.at(-1)!.distance;
export const STATION_DISTANCE=nodes.reduce((a,b)=>Math.hypot(b.x-PARK_RAIL_STATION.x,b.y-PARK_RAIL_STATION.y)<Math.hypot(a.x-PARK_RAIL_STATION.x,a.y-PARK_RAIL_STATION.y)?b:a).distance;
const wrap=(d:number)=>((d%RAIL_LENGTH)+RAIL_LENGTH)%RAIL_LENGTH;
function position(distance:number){
 const d=wrap(distance);let lo=0,hi=COUNT;
 while(lo+1<hi){const mid=(lo+hi)>>1;if(nodes[mid].distance<d)lo=mid;else hi=mid;}
 const a=nodes[lo],b=nodes[hi],u=(d-a.distance)/(b.distance-a.distance||1);
 return{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u};
}
export function railPoint(distance:number):RailPoint{
 const p=position(distance),a=position(distance-18),b=position(distance+18);
 return{...p,angle:Math.atan2(b.y-a.y,b.x-a.x)};
}
export function railOffset(angle:number,distance=RAIL_GAUGE){
 const heading=Math.atan2(Math.sin(angle)/RAIL_PROJECTION,Math.cos(angle));
 return{x:-Math.sin(heading)*distance,y:Math.cos(heading)*RAIL_PROJECTION*distance};
}
export function railFrame(angle:number){const heading=Math.atan2(Math.sin(angle)/RAIL_PROJECTION,Math.cos(angle));return((Math.round(heading/(Math.PI/4))%8)+8)%8;}
export function trainSchedule(elapsed:number){
 const t=((elapsed%TRAIN_CYCLE)+TRAIN_CYCLE)%TRAIN_CYCLE,move=TRAIN_CYCLE-TRAIN_DWELL,v=RAIL_LENGTH/(move-TRAIN_RAMP);
 if(t<TRAIN_DWELL)return{distance:STATION_DISTANCE,speed:0,stopped:true};
 const u=t-TRAIN_DWELL;
 const offset=u<TRAIN_RAMP?.5*v*u*u/TRAIN_RAMP:u>move-TRAIN_RAMP?RAIL_LENGTH-.5*v*(move-u)**2/TRAIN_RAMP:v*(u-TRAIN_RAMP/2);
 return{distance:STATION_DISTANCE+offset,speed:u<TRAIN_RAMP?u/TRAIN_RAMP:u>move-TRAIN_RAMP?(move-u)/TRAIN_RAMP:1,stopped:false};
}
export type TrainCarPose=RailPoint&{distance:number;frame:number;front:RailPoint;back:RailPoint;length:number;size:number};
export function trainConsist(distance:number):TrainCarPose[]{
 let d=distance;
 return TRAIN_LENGTHS.map((length,i)=>{
  if(i)d-=(TRAIN_LENGTHS[i-1]+length)/2+TRAIN_COUPLING_GAP;
  const p=railPoint(d),front=railPoint(d+length/2),back=railPoint(d-length/2);
  return{...p,angle:Math.atan2(front.y-back.y,front.x-back.x),distance:d,length,size:i?146:154,frame:railFrame(p.angle),front,back};
 });
}

// Measured hitch locations in the generated 256px views. North/south expose
// only the lower hitch; the farther one is naturally occluded by the body.
const coach=[[[238,190],[20,190]],[[203,211],[49,158]],[[128,225],[128,170]],[[53,211],[208,158]],[[20,190],[238,190]],[[49,158],[203,211]],[[128,170],[128,225]],[[208,158],[53,211]]];
const engine=[[[221,188],[25,188]],[[208,213],[48,159]],[[128,218],[128,163]],[[48,213],[208,159]],[[35,188],[231,188]],[[48,159],[208,213]],[[128,163],[128,218]],[[208,159],[48,213]]];
export type TrainTransform={scaleX:number;shear:number;offsetX:number;offsetY:number;size:number;frame:number};
export function trainArtTransform(pose:TrainCarPose,index:number,frame=pose.frame):TrainTransform{
 const [a,b]=(index?coach:engine)[frame],s=pose.size/256;
 const ax=(a[0]-128)*s,ay=(a[1]-238)*s,bx=(b[0]-128)*s,by=(b[1]-238)*s;
 const A={x:pose.front.x-pose.x,y:pose.front.y-pose.y-TRAIN_HITCH_HEIGHT},B={x:pose.back.x-pose.x,y:pose.back.y-pose.y-TRAIN_HITCH_HEIGHT};
 if(Math.abs(ax-bx)<1){
  const lower=a[1]>b[1]?{raw:{x:ax,y:ay},target:A}:{raw:{x:bx,y:by},target:B};
  return{scaleX:1,shear:0,offsetX:lower.target.x-lower.raw.x,offsetY:lower.target.y-lower.raw.y,size:pose.size,frame};
 }
 const scaleX=(A.x-B.x)/(ax-bx),shear=((A.y-B.y)-(ay-by))/(ax-bx);
 return{scaleX,shear,offsetX:B.x-scaleX*bx,offsetY:B.y-by-shear*bx,size:pose.size,frame};
}
export function trainPixel(pose:TrainCarPose,t:TrainTransform,u:number,v:number){
 const x=(u-.5)*t.size,y=(v-238/256)*t.size;
 return{x:pose.x+t.offsetX+x*t.scaleX,y:pose.y+t.offsetY+y+x*t.shear};
}
export function trainQuad(pose:TrainCarPose,t:TrainTransform){
 const result:number[]=[];
 for(const [u,v]of [[0,0],[0,1],[1,0],[1,1]]){
  const p=trainPixel(pose,t,u,v);result.push(p.x-pose.x,p.y-pose.y,(t.frame+u)/8,v);
 }
 return result;
}
