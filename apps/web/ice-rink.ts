import Phaser from 'phaser';
import {RIDES} from '../../packages/park.ts';
import type {LandmarkReveal} from './landmark-reveal.ts';
import {RINK_ART} from './ice-skating.ts';

const {displayWidth:WIDTH,originY:ICE_ORIGIN_Y}=RINK_ART;
const BULBS=[[193,275],[290,204],[405,145],[581,113],[703,99],[832,102],[955,133],[1138,162],[1248,209],[1345,266]];
export class IceRink{
 image:Phaser.GameObjects.Image;
 rear:Phaser.GameObjects.Image;front:Phaser.GameObjects.Image;
 lights:Phaser.GameObjects.Image[]=[];
 reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
 constructor(private scene:Phaser.Scene,reveal:LandmarkReveal){
  const lake=RIDES.lake;
  // The building is anchored to the park footprint. The skating lanes
  // are measured separately against the ice inside the painted fence.
  const source=scene.textures.get('winter-ice-rink').getSourceImage();
  this.image=scene.add.image(lake.x,lake.y,'winter-ice-rink').setOrigin(.5,ICE_ORIGIN_Y).setDisplaySize(WIDTH,WIDTH*RINK_ART.height/RINK_ART.width).setDepth(-999);
  const split=(from:number,to:number,depth:number)=>{
   const layer=scene.add.image(lake.x,lake.y,'winter-ice-rink').setOrigin(.5,ICE_ORIGIN_Y)
    .setDisplaySize(this.image.displayWidth,this.image.displayHeight).setDepth(depth);
   return reveal.addBarrier(layer,source.height*from,source.height*to);
  };
  // All three skating lanes must render between the benches and the front rail.
  this.rear=split(0,.43,lake.y-190);
  this.front=split(.82,1,lake.y+170);
  if(!scene.textures.exists('rink-lantern-glow')){
   const texture=scene.textures.createCanvas('rink-lantern-glow',64,64)!,ctx=texture.getContext();
   const glow=ctx.createRadialGradient(32,32,0,32,32,30);
   glow.addColorStop(0,'rgba(255,227,163,.85)');glow.addColorStop(.25,'rgba(255,215,142,.35)');glow.addColorStop(1,'rgba(255,215,142,0)');
   ctx.fillStyle=glow;ctx.fillRect(0,0,64,64);texture.refresh();
  }
  for(const [x,y]of BULBS)this.lights.push(scene.add.image(lake.x+(x-768)*WIDTH/1536,lake.y+(y-528)*WIDTH/1536,'rink-lantern-glow').setDisplaySize(24,28).setDepth(-997).setBlendMode(Phaser.BlendModes.ADD).setAlpha(.12));
 }
 update(time:number){
  const view=this.scene.cameras.main.worldView,lake=RIDES.lake;
  const visible=lake.x+730>view.x&&lake.x-730<view.right&&lake.y+480>view.y&&lake.y-550<view.bottom;
  this.image.setVisible(visible);this.rear.setVisible(visible);this.front.setVisible(visible);
  for(const [i,light]of this.lights.entries())light.setVisible(visible).setAlpha(this.reduced?.13:.13+Math.sin(time/2300+i*.8)*.025);
 }
}
