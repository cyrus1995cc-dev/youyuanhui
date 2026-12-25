import {PARK_BUILDINGS} from '../../packages/park.ts';
import {CASTLE_ART_RATIO,CASTLE_FINIALS} from './park-architecture-art.ts';

export const FIREWORK_CYCLE=24500;
export const FIREWORK_ROCKET_MS=950;
export const FIREWORK_SPARKS=108;
export const FIREWORK_POOL=7;
export const FIREWORK_EMBER_MS=4200;
const castle=PARK_BUILDINGS.find(p=>p.id==='castle')!;
const castleHeight=castle.width*CASTLE_ART_RATIO;
const roof=castle.y-castleHeight*castle.origin![1];
const archHalfWidth=castle.width*.43;
const archShoulder=roof+castleHeight*.31;
const archPeak=roof+castleHeight*(CASTLE_FINIALS[1][1]-.46);
const archBleed=48;
export const CASTLE_ARCH_BOUNDS={
 left:castle.x-archHalfWidth-archBleed,right:castle.x+archHalfWidth+archBleed,
 top:archPeak-archBleed,bottom:archShoulder+archBleed,
};
export function castleArchPoint(t:number){
 const bow=Math.sin(t*Math.PI)**.82;
 return{x:castle.x+(2*t-1)*archHalfWidth,y:archShoulder+(archPeak-archShoulder)*bow};
}
// Main shells bloom behind the spires. The smaller shoulder accents clear
// the northern treeline and frame the golden arch from above.
const burstLine=roof+60;
export type FireworkEvent={at:number;x:number;y:number;radius:number;color:number;willow?:boolean;ring?:boolean;accent?:number};
// Three composed phrases: paired flowers, falling gold, then a wide finale.
export const CASTLE_FIREWORKS:readonly FireworkEvent[]=[
 {at:100,x:castle.x-440,y:burstLine+140,radius:560,color:0xff508c,accent:0xffe3a8},
 {at:380,x:castle.x+440,y:burstLine+100,radius:580,color:0x39cdbb,accent:0xd7f9ff,ring:true},
 {at:1150,x:castle.x,y:burstLine-70,radius:740,color:0xffb23d,accent:0xfff0ce,willow:true},
 {at:2050,x:castle.x-680,y:-150,radius:360,color:0xffe2a1,accent:0xffa4cb},
 {at:2250,x:castle.x+680,y:-190,radius:360,color:0xffe2a1,accent:0xc1bcff},
 {at:5100,x:castle.x-500,y:burstLine+140,radius:580,color:0x9472ed,accent:0xffcee8,ring:true},
 {at:5450,x:castle.x+500,y:burstLine+90,radius:590,color:0xff548b,accent:0xffdf92},
 {at:6400,x:castle.x,y:burstLine-80,radius:760,color:0xffb645,accent:0xffeee0,willow:true},
 {at:10300,x:castle.x-470,y:burstLine+130,radius:600,color:0x35cba4,accent:0xe0fff0},
 {at:10600,x:castle.x+470,y:burstLine+75,radius:610,color:0xb176ef,accent:0xffc6d8,ring:true},
 {at:11700,x:castle.x,y:burstLine-75,radius:780,color:0xffaf35,accent:0xfff3d1,willow:true},
 {at:15900,x:castle.x-550,y:burstLine+120,radius:620,color:0xff607f,accent:0xffdf9f},
 {at:16100,x:castle.x+550,y:burstLine+80,radius:620,color:0x53ccd9,accent:0xe2c0ff,ring:true},
 {at:17100,x:castle.x,y:burstLine-100,radius:800,color:0xffb945,accent:0xfff7da,willow:true},
 {at:18000,x:castle.x-760,y:-210,radius:400,color:0xffc8df,accent:0xffedbc},
 {at:18200,x:castle.x+760,y:-260,radius:400,color:0xb5dfff,accent:0xffedbc},
];
// Shared by the rendering cull and the scenic camera; never tied to old map Y.
export const CASTLE_FIREWORK_BOUNDS={
 left:Math.min(CASTLE_ARCH_BOUNDS.left,...CASTLE_FIREWORKS.map(e=>e.x-e.radius-70)),
 right:Math.max(CASTLE_ARCH_BOUNDS.right,...CASTLE_FIREWORKS.map(e=>e.x+e.radius+70)),
 top:Math.min(CASTLE_ARCH_BOUNDS.top,...CASTLE_FIREWORKS.map(e=>e.y-e.radius*.9-100)),
 bottom:castle.y,
};
export const CASTLE_FIREWORK_LAUNCH_Y=castle.y-castle.width*CASTLE_ART_RATIO*.3;
export function fireworkPlacement(event:FireworkEvent,width:number){
 // Keep the high shoulders inward and below the guide button on phones.
 const narrowSky=width<600&&event.y<0;
 const spread=narrowSky?.42:width<900?.60:1,scale=width<900?.80:1;
 return{x:castle.x+(event.x-castle.x)*spread,y:event.y+(narrowSky?85:0),radius:event.radius*scale};
}
export function castleFireworkFrame(width:number){
 const bursts=CASTLE_FIREWORKS.map(event=>fireworkPlacement(event,width));
 return{
  left:Math.min(CASTLE_ARCH_BOUNDS.left,...bursts.map(e=>e.x-e.radius-70)),
  right:Math.max(CASTLE_ARCH_BOUNDS.right,...bursts.map(e=>e.x+e.radius+70)),
  top:Math.min(CASTLE_ARCH_BOUNDS.top,...bursts.map(e=>e.y-e.radius*.9-100)),
  bottom:castle.y,
 };
}

export function fireworkLifetime(event:FireworkEvent){return event.willow?FIREWORK_EMBER_MS:2500;}
export function fireworkSpark(age:number,index:number,radius:number,willow=false,ringOnly=false){
 const life=willow?FIREWORK_EMBER_MS:2500,t=Math.max(0,Math.min(1,age/life));
 const noise=(Math.sin(index*127.1+17)*43758.5453)%1,random=noise-Math.floor(noise);
 const angle=index/FIREWORK_SPARKS*Math.PI*2+(random-.5)*.08;
 const ring=ringOnly?(index%5===0?.38:1):index%5===0?.42:index%5===1?.68:1;
 const speed=radius*ring*(.82+random*.18),travel=1-Math.exp(-t*(willow?5.2:6.2));
 const fall=(willow?400:140)*t*t*(.8+random*.3);
 return{x:Math.cos(angle)*speed*travel,y:Math.sin(angle)*speed*travel*.88+fall,
  alpha:Math.min(1,age/70)*Math.pow(1-t,willow?.55:.75)*(t<.58?1:.82+.18*Math.sin(index*7+t*20)),
  size:(index%4<2?2.2:2.9)*(1-t*.35)};
}

