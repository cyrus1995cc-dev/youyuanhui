import Phaser from 'phaser';
import type {Placed} from './park-environment.ts';
import {CASTLE_ART_RATIO} from './park-architecture-art.ts';

// Preserve the canvas textures already held by live lights. Refresh their
// masks in separate frames once the original castle replaces the preview.
export function castleMask(scene:Phaser.Scene,key:string){
 const texture=scene.textures.exists(key)?scene.textures.get(key) as Phaser.Textures.CanvasTexture:
   scene.textures.createCanvas(key,1024,Math.round(1024*CASTLE_ART_RATIO))!;
 const ctx=texture.getContext();
 ctx.globalCompositeOperation='source-over';
 ctx.clearRect(0,0,texture.width,texture.height);
 return texture;
}

// Small, shared render textures. They describe light falloff, never new artwork.
export function ensureSoftLights(scene:Phaser.Scene){
 for(const [key,pool]of [['park-soft-halo',false],['park-soft-pool',true]] as const){
  if(scene.textures.exists(key))continue;
  const t=scene.textures.createCanvas(key,128,128)!,c=t.getContext(),g=c.createRadialGradient(64,64,0,64,64,63);
  for(const [stop,alpha]of (pool?[[0,.32],[.2,.24],[.42,.10],[.68,.024],[1,0]]:[[0,.7],[.12,.42],[.28,.17],[.5,.035],[.78,.003],[1,0]]))g.addColorStop(stop,`rgba(255,205,133,${alpha})`);
  c.fillStyle=g;c.fillRect(0,0,128,128);t.refresh();
 }
}

// Measured glazing bounds in the actual 1500 x 814 castle illustration.
// Pixel luminance then excludes the dark mullions, trees and stone surrounds.
const GLAZING=[
 [.073,.559,.095,.687],[.102,.535,.143,.688],[.149,.514,.217,.688],[.224,.548,.258,.690],
 [.268,.372,.285,.441],[.299,.368,.327,.442],[.337,.372,.353,.442],
 [.373,.422,.388,.497],[.397,.347,.448,.532],[.454,.294,.547,.548],[.554,.346,.608,.532],
 [.630,.427,.647,.492],[.651,.423,.675,.495],[.684,.427,.701,.496],
 [.751,.199,.774,.267],[.751,.381,.775,.445],
 [.704,.563,.721,.685],[.726,.547,.777,.690],[.784,.542,.833,.691],[.841,.550,.883,.691],[.890,.565,.929,.691],
 [.462,.670,.539,.729],
] as const;

function facadeTextures(scene:Phaser.Scene,owner:Placed,refresh=false){
 if(!refresh){
  if(scene.textures.exists('castle-glazing-light'))return;
  owner.image.once('park-art-ready',()=>scene.time.delayedCall(65,()=>facadeTextures(scene,owner,true)));
 }
 const source=owner.image.texture.getSourceImage() as HTMLImageElement;
 const texture=castleMask(scene,'castle-glazing-light'),c=texture.getContext();
 const {width,height}=texture;
 c.drawImage(source,0,0,width,height);const pixels=c.getImageData(0,0,width,height),out=c.createImageData(width,height);
 for(const [left,top,right,bottom]of GLAZING){
  const x0=left*width,x1=right*width,y0=top*height,y1=bottom*height,cx=(x0+x1)/2,rx=(x1-x0)/2,arch=Math.min(rx,(y1-y0)*.45);
  for(let y=Math.floor(y0);y<y1;y++)for(let x=Math.floor(x0);x<x1;x++){
   const edge=y<y0+arch?1-((x-cx)/rx)**2-((y-y0-arch)/arch)**2:1;
   if(edge<=0)continue;
   const i=(y*width+x)*4,r=pixels.data[i],g=pixels.data[i+1],b=pixels.data[i+2];
   const glazing=Math.max(0,Math.min(1,(g-117)/88))*Math.max(0,Math.min(1,(g-b-16)/62));
   const feather=Math.min(1,(x-x0)/2,(x1-x)/2,(y1-y)/2,edge*7);
   const a=glazing*feather*pixels.data[i+3]*.82;
   if(a<=out.data[i+3])continue;
   out.data[i]=255;out.data[i+1]=211;out.data[i+2]=139;out.data[i+3]=a;
  }
 }
 c.clearRect(0,0,width,height);c.putImageData(out,0,0);texture.refresh();
 const bloom=castleMask(scene,'castle-glazing-bloom'),b=bloom.getContext();
 b.filter='blur(7px)';b.drawImage(texture.canvas,0,0);b.filter='none';bloom.refresh();
}

/** Facade-aligned cached light, shared by the personal discovery and show. */
export class CastleIllumination{
 readonly glass:Phaser.GameObjects.Image;readonly bloom:Phaser.GameObjects.Image;readonly spill:Phaser.GameObjects.Image;
 constructor(scene:Phaser.Scene,private owner:Placed,depth:number){
  ensureSoftLights(scene);facadeTextures(scene,owner);
  const image=(key:string)=>scene.add.image(owner.image.x,owner.image.y,key).setOrigin(owner.image.originX,owner.image.originY).setDisplaySize(owner.image.displayWidth,owner.image.displayHeight).setDepth(depth).setVisible(false);
  this.glass=image('castle-glazing-light').setBlendMode(Phaser.BlendModes.SCREEN);
  this.bloom=image('castle-glazing-bloom').setBlendMode(Phaser.BlendModes.ADD).setDepth(depth-.01);
  this.spill=scene.add.image(owner.x,owner.y+25,'park-soft-pool').setDisplaySize(owner.width*.63,owner.width*.11).setBlendMode(Phaser.BlendModes.ADD).setDepth(-997).setVisible(false);
 }
 hide(){this.glass.setVisible(false);this.bloom.setVisible(false);this.spill.setVisible(false);}
 show(amount:number,sweep=1){
  const visible=this.owner.image.visible&&amount>.001,alpha=this.owner.image.alpha*amount;
  const source=this.glass.texture.getSourceImage(),crop=Math.max(1,Math.ceil(source.width*Math.min(1,sweep)));
  this.glass.setVisible(visible).setAlpha(alpha*.83).setCrop(0,0,crop,source.height);
  this.bloom.setVisible(visible).setAlpha(alpha*.39).setCrop(0,0,crop,source.height);
  this.spill.setVisible(visible).setAlpha(alpha*.55);
 }
}
