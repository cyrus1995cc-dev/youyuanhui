import {RIDES} from '../../packages/park.ts';
import type {Facing} from '../../packages/locomotion.ts';

export const ICE_SKATER_COUNT=2;
// The rink is a small social attraction. Keep the live player group readable
// while still allowing several colleagues to skate together. This includes
// the local player; the two resident skaters are separate scene decoration.
export const ICE_VISITOR_LIMIT=8;
export const SKATE_DURATION=18000;
export const ICE_SKATING_KINDS=['girl','skater'] as const;
const TAU=Math.PI*2;
// The navigation ellipse includes the hut, steps and ropes. Its origin maps
// to (750,477.4) on rink.webp, below and right of the clear skating area.
export const RINK_ART={width:1500,height:770,displayWidth:1400,originY:.62};
const artScale=RINK_ART.displayWidth/RINK_ART.width;
const iceCenter={
  x:RIDES.lake.x+(712-RINK_ART.width/2)*artScale,
  y:RIDES.lake.y+(394-RINK_ART.height*RINK_ART.originY)*artScale,
};
// Keep blades behind the tip of the central crystal (y=500) and clear of
// the side stars. Leave extra room on the near side for player nameplates.
export const VISITOR_LANE={x:iceCenter.x,y:iceCenter.y-12,rx:377,ry:64};
const residentLanes=[{...iceCenter,rx:311,ry:50},{...iceCenter,rx:430,ry:82}];
function skatePoint(theta:number,lane:typeof VISITOR_LANE){
  return {x:lane.x+Math.cos(theta)*lane.rx,y:lane.y+Math.sin(theta)*lane.ry};
}
// A press is brief; the weight stays on one blade for a longer coast. A walk
// cadence at constant frame rate makes this read like running on the ice.
export function iceStrokeFrame(elapsed:number,index:number,reduced=false){
 if(reduced)return 2;
 const cycle=((elapsed/(1840+(index%3)*110)+index*.173)%1+1)%1;
 return cycle<.12?0:cycle<.23?1:cycle<.5?2:cycle<.62?3:cycle<.73?4:5;
}
export function iceSkaterPose(elapsed:number,index:number,reduced=false){
 // Evenly spaced entries on two inset loops replace six random phases on
 // one ellipse. Everyone shares the lap period, so nobody catches a queue.
 const lane=index%2,phase=index*TAU/ICE_SKATER_COUNT+.08*Math.sin(index*2),clock=Math.max(0,elapsed)*(reduced?.60:1);
 const theta=clock/6900+phase+.007*Math.sin(clock/310+index);
 const dx=-Math.sin(theta),dy=Math.cos(theta);
 const facing:Facing=Math.abs(dx)>Math.abs(dy)*.86?(dx<0?'left':'right'):(dy<0?'back':'front');
 const frame=iceStrokeFrame(clock,index,reduced),row=facing==='front'?0:facing==='back'?1:2;
 return{...skatePoint(theta,residentLanes[lane]),facing,frame:row*6+frame,stroke:frame,flip:facing==='left'};
}

const ENTRY_ANGLE=2.05;
const SKATE_BUFFER_MS=150;
export type SkateSample={angle:number;direction:1|-1;at:number};
export function bufferSkate(samples:SkateSample[],sample:SkateSample){
 const last=samples.at(-1);
 if(last&&sample.at<last.at)return;
 if(last&&sample.at===last.at){samples[samples.length-1]=sample;return;}
 if(last&&sample.at-last.at>500)samples.length=0;
 samples.push(sample);
 if(samples.length>6)samples.shift();
}

export function interpolatedSkate(samples:SkateSample[],now:number){
 const at=now-SKATE_BUFFER_MS;
 while(samples.length>2&&samples[1].at<=at)samples.shift();
 const [a,b]=samples;
 if(!b||at<=a.at)return a;
 if(at>=b.at)return b;
 const delta=b.angle-a.angle,turn=Math.atan2(Math.sin(delta),Math.cos(delta));
 return {angle:a.angle+turn*(at-a.at)/(b.at-a.at),direction:Math.abs(turn)>.0001?Math.sign(turn):a.direction};
}

export function rinkCamera(width:number,height:number,baseZoom:number){
 const {x,y}=RIDES.lake;
 const top=y-290,bottom=y+178;
 const bottomMargin=width>height&&height<=500?106:width<900?205:155;
 const zoom=Math.max(.12,Math.min(baseZoom,(width-24)/990,(height-70-bottomMargin)/(bottom-top)));
 return {zoom,x,y:(top+bottom)/2+(bottomMargin-70)/(2*zoom)};
}

export function visitorSkatePose(angle:number,direction:number,age:number,reduced=false){
 const theta=ENTRY_ANGLE+angle,dx=-Math.sin(theta)*direction,dy=Math.cos(theta)*direction;
 const facing:Facing=Math.abs(dx)>Math.abs(dy)*.86?(dx<0?'left':'right'):(dy<0?'back':'front');
 return{...skatePoint(theta,VISITOR_LANE),facing,
  frame:(facing==='front'?0:facing==='back'?1:2)*6+iceStrokeFrame(age,0,reduced),flip:facing==='left'};
}
