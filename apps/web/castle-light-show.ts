import Phaser from 'phaser';
import type {Placed} from './park-environment.ts';
import {logicalCameraZoom} from './render-resolution.ts';
import {PARK_PROGRAM_DURATION} from '../../packages/park-program.ts';
import {createCastleArch,updateCastleArch} from './castle-star-arch.ts';
import {castleMask} from './park-light-art.ts';

export const CASTLE_SHOW_DURATION=24500;
const clamp=Phaser.Math.Clamp;

function projectionTextures(scene:Phaser.Scene,castle:Placed,refresh=false){
 if(!refresh){
  if(scene.textures.exists('castle-show-facade'))return;
  castle.image.once('park-art-ready',()=>scene.time.delayedCall(1,()=>projectionTextures(scene,castle,true)));
 }
 const source=castle.image.texture.getSourceImage() as HTMLImageElement;
 const texture=castleMask(scene,'castle-show-facade'),ctx=texture.getContext();
 const {width:w,height:h}=texture;
 ctx.drawImage(source,0,0,w,h);
 const pixels=ctx.getImageData(0,0,w,h),mask=ctx.createImageData(w,h);
 for(let i=0;i<pixels.data.length;i+=4){
  const luminance=(pixels.data[i]*.24+pixels.data[i+1]*.56+pixels.data[i+2]*.2)/255;
  mask.data[i]=mask.data[i+1]=mask.data[i+2]=255;mask.data[i+3]=pixels.data[i+3]*(.20+.80*luminance)*.78;
 }
 ctx.putImageData(mask,0,0);texture.refresh();
 const stars=castleMask(scene,'castle-show-constellations'),c=stars.getContext();
 const star=(x:number,y:number,r:number)=>{
  c.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4-Math.PI/2,rad=i%2?r*.16:r;i?c.lineTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad):c.moveTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad);}c.closePath();c.fill();
 };
 c.strokeStyle='rgba(231,242,255,.45)';c.lineWidth=1;
 for(const [u,v,r]of [[.16,.66,.07],[.32,.49,.055],[.50,.47,.12],[.66,.50,.05],[.79,.64,.08]] as const){
  const x=u*w,y=v*h,rx=r*w;c.beginPath();c.ellipse(x,y,rx,rx*.5,0,Math.PI,Math.PI*2);c.stroke();
  for(let i=0;i<7;i++){const a=Math.PI+i*Math.PI/6;c.fillStyle=i%2?'#fff0d2':'#f4fbff';star(x+Math.cos(a)*rx,y+Math.sin(a)*rx*.5,i%3?3.5:7);}
 }
 // The rosette is projected on the central glass hall, inside its silhouette.
 c.save();c.translate(.5*w,.48*h);c.strokeStyle='rgba(221,242,255,.8)';
 for(let i=0;i<8;i++){
  c.rotate(Math.PI/4);c.beginPath();c.moveTo(0,-70);c.lineTo(0,-12);c.moveTo(0,-49);c.lineTo(-9,-57);c.moveTo(0,-49);c.lineTo(9,-57);c.stroke();
 }
 c.restore();c.globalCompositeOperation='destination-in';c.drawImage(texture.canvas,0,0);stars.refresh();
}

/** Cached facade mapping and six bounded sky beams share the firework score. */
export class CastleLightShow{
 readonly facade:Phaser.GameObjects.Image;
 readonly motifs:Phaser.GameObjects.Image;
 readonly sweep:Phaser.GameObjects.Image;
 readonly beams:Phaser.GameObjects.Graphics;
 readonly tracers:Phaser.GameObjects.Graphics;
 readonly arch:Phaser.GameObjects.Image;
 readonly ambience:Phaser.GameObjects.Graphics;
 private personalAt=-Infinity;private programAge:number|null=null;
 constructor(private scene:Phaser.Scene,private castle:Placed){
  projectionTextures(scene,castle);
  const image=(key:string,depth:number)=>scene.add.image(castle.image.x,castle.image.y,key).setOrigin(castle.image.originX,castle.image.originY)
   .setDisplaySize(castle.image.displayWidth,castle.image.displayHeight).setDepth(castle.y+depth).setVisible(false);
  this.facade=image('castle-show-facade',.40).setBlendMode(Phaser.BlendModes.MULTIPLY);
  this.sweep=image('castle-show-facade',.41).setBlendMode(Phaser.BlendModes.ADD);
  this.motifs=image('castle-show-constellations',.44).setBlendMode(Phaser.BlendModes.ADD);
  this.beams=scene.add.graphics().setDepth(castle.y-1).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
  this.tracers=scene.add.graphics().setDepth(castle.y+.45).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
  this.arch=createCastleArch(scene,castle.y+.46);
  this.ambience=scene.add.graphics().setDepth(-989).setVisible(false);
 }
 celebrate(at=performance.now()){this.personalAt=at;}
 personalAge(now=performance.now()){const age=now-this.personalAt;return age>=0&&age<CASTLE_SHOW_DURATION?age:null;}
 setProgramAge(age:number|null){this.programAge=age;}
 private hide(){this.facade.setVisible(false);this.motifs.setVisible(false);this.sweep.setVisible(false);this.arch.setVisible(false);this.beams.clear().setVisible(false);this.tracers.clear().setVisible(false);this.ambience.clear().setVisible(false);}
 update(reduced=false){
  const local=this.personalAge(),age=local??this.programAge;
  const castle=this.castle,cam=this.scene.cameras.main,view=cam.worldView,z=logicalCameraZoom(cam,(this.scene as any).controller?.renderScale||1);
  if(age===null||age<0||!castle.image.visible||cam.zoom<.10||document.hidden){this.hide();return;}
  const duration=local!==null?CASTLE_SHOW_DURATION:PARK_PROGRAM_DURATION;
  if(age>=duration){this.hide();return;}
  const envelope=Math.min(reduced?.8:1,age/1800,(duration-age)/1800),finale=clamp((age-15000)/3500,0,1);
  this.ambience.clear().setVisible(true).fillStyle(0x08152e,envelope*.36).fillRect(view.x-10,view.y-10,view.width+20,view.height+20);
  // Blue-hour opening, rose / lilac towers, then a champagne-gold finale.
  const blue=Phaser.Display.Color.ValueToColor(0x4675ed),rose=Phaser.Display.Color.ValueToColor(0xc55ce8),gold=Phaser.Display.Color.ValueToColor(0xffd991);
  const mix=(a:Phaser.Display.Color,b:Phaser.Display.Color,t:number)=>{const c=Phaser.Display.Color.Interpolate.ColorWithColor(a,b,1,t);return Phaser.Display.Color.GetColor(c.r,c.g,c.b);};
  const left=mix(blue,gold,finale),right=mix(rose,gold,finale),low=mix(Phaser.Display.Color.ValueToColor(0x68cdd4),gold,Math.max(.15,finale));
  this.facade.setVisible(true).setTint(left,right,low,mix(rose,gold,finale)).setAlpha(envelope*castle.image.alpha*(.90-finale*.22));
  this.motifs.setVisible(true).setTint(finale>.5?0xffe9bc:0xbbe7ff).setAlpha(envelope*(reduced?.48:.48+.15*Math.sin(age/2200)));
  const source=this.sweep.texture.getSourceImage(),sweep=reduced?1:(age%6500)/6500;
  this.sweep.setVisible(true).setTint(0xffe3b1).setAlpha(envelope*(reduced?.08:.18)).setCrop(Math.max(0,(sweep-.10)*source.width),0,source.width*.16,source.height);
  const g=this.beams.clear().setVisible(true).setAlpha(envelope),f=this.tracers.clear().setVisible(true).setAlpha(envelope),h=castle.bottom-castle.top;
  for(let i=0;i<6;i++){
   const side=i<3?-1:1,index=i%3,x=castle.x+side*castle.width*(.28+index*.10),y=castle.top+h*(.72+index*.05);
   const sway=reduced?0:Math.sin(age/3800+index*.7)*.24,angle=-Math.PI/2+side*(.13+index*.22+sway),length=h*(1.6-index*.1);
   const ex=x+Math.cos(angle)*length,ey=Math.max(view.y+35/z,y+Math.sin(angle)*length),spread=(52+index*13)*(reduced?.8:1);
   const color=finale>.5?0xffdca4:i%2?0xa8b8ff:0x9edeea;
   for(let layer=3;layer>=1;layer--)for(let segment=0;segment<10;segment++){
    const t=segment/10,u=(segment+1)/10,ax=x+(ex-x)*t,ay=y+(ey-y)*t,bx=x+(ex-x)*u,by=y+(ey-y)*u;
    const aw=spread*layer/3*t,bw=spread*layer/3*u,alpha=(.078+(3-layer)*.038)*(1-(t+u)/2)**2;
    g.fillStyle(color,alpha).fillPoints([new Phaser.Math.Vector2(ax-aw,ay),new Phaser.Math.Vector2(ax+aw,ay),new Phaser.Math.Vector2(bx+bw,by),new Phaser.Math.Vector2(bx-bw,by)],true);
    if(layer===1)g.lineStyle(1/z,color,.18*(1-u)**2).lineBetween(ax,ay,bx,by);
   }
  }
  const comet=updateCastleArch(this.arch,age,duration,envelope,reduced,local!==null);
  if(comet){
   const {x,y}=comet,r=4.6/z,a=this.arch.alpha;
   f.fillStyle(0xffb66f,a*.17).fillCircle(x,y,r*2.9).fillStyle(0xffdfa5,a*.35).fillCircle(x,y,r*1.65);
   f.fillStyle(0xfff3ce,a).fillTriangle(x,y-r*1.7,x-r*.32,y+r*.32,x+r*.32,y+r*.32)
    .fillTriangle(x,y+r*1.7,x-r*.32,y-r*.32,x+r*.32,y-r*.32)
    .fillTriangle(x-r*1.35,y,x+r*.3,y-r*.32,x+r*.3,y+r*.32)
    .fillTriangle(x+r*1.35,y,x-r*.3,y-r*.32,x-r*.3,y+r*.32);
  }
  if(age>13500){
   for(let i=0;i<44;i++){
    const seed=(i*73%101)/101,t=reduced?seed:(age/4200+seed)%1,x=castle.x+Math.sin(i*2.39)*castle.width*.45,y=castle.top+h*(.24+t*.57);
    const a=Math.sin(t*Math.PI)*(.4+finale*.4),r=(i%6===0?2.2:1.1)/z;
    f.fillStyle(0xffdca1,a*.14).fillCircle(x,y,r*3).fillStyle(0xffefc6,a).fillCircle(x,y,r);
   }
  }
 }
}
