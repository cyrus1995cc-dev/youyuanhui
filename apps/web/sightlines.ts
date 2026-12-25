import type Phaser from 'phaser';
import { KIOSK_SITES, LANDMARKS, WORLD_SPAWN, onParkGround } from '../../packages/park.ts';
import { PARK_JUNCTIONS } from './park-discovery.ts';
import rawMasks from './sightline-masks.json';
import {wayfindingLayout} from './park-wayfinding-layout.ts';

type Point={x:number;y:number};
type Area={left:number;right:number;top:number;bottom:number;depth:number};
type AlphaMap={width:number;height:number;data:Uint8ClampedArray|Uint8Array;packed?:boolean};
const masks=new WeakMap<object,AlphaMap>();
const prepared=new Map<string,AlphaMap>();
const sourceMasks=rawMasks as Record<string,{width:number;height:number;sourceWidth:number;sourceHeight:number;bits:string}>;

// Read each source once. Runtime tests use this small CPU mask, never WebGL
// readback; the bounds reject almost every offscreen/faraway sprite first.
export function textureAlpha(texture:Phaser.Textures.Texture,fx:number,fy:number){
  if(fx<0||fy<0||fx>=1||fy>=1)return 0;
  const source=texture.getSourceImage() as HTMLImageElement;
  let mask=masks.get(source);
  if(!mask){
    const saved=sourceMasks[texture.key];
    if(saved&&source.width===saved.sourceWidth&&source.height===saved.sourceHeight){
      mask=prepared.get(texture.key);
      if(!mask){const bytes=atob(saved.bits);mask={width:saved.width,height:saved.height,packed:true,data:Uint8Array.from(bytes,c=>c.charCodeAt(0))};prepared.set(texture.key,mask);}
      masks.set(source,mask);
    }
  }
  if(!mask){
    const canvas=document.createElement('canvas'),ratio=Math.min(1,(texture.frameTotal>2?512:128)/Math.max(source.width,source.height));
    canvas.width=Math.max(1,Math.round(source.width*ratio));canvas.height=Math.max(1,Math.round(source.height*ratio));
    const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.drawImage(source,0,0,canvas.width,canvas.height);
    mask=ctx.getImageData(0,0,canvas.width,canvas.height);masks.set(source,mask);
  }
  const index=Math.floor(fy*mask.height)*mask.width+Math.floor(fx*mask.width);
  return mask.packed?(mask.data[index>>3]&(1<<(index&7))?255:0):mask.data[index*4+3];
}

function alphaAt(image:Phaser.GameObjects.Image,x:number,y:number,transform?:Phaser.GameObjects.Components.TransformMatrix){
  // Fixed scenery is axis aligned. Avoid building a transform per probe.
  const local=transform?.applyInverse(x,y);
  const lx=local?local.x:(x-image.x)/image.scaleX,ly=local?local.y:(y-image.y)/image.scaleY;
  const frame=image.frame;
  const fx=(lx+image.displayOriginX)/image.width,fy=(ly+image.displayOriginY)/image.height;
  if(fx<0||fy<0||fx>=1||fy>=1)return 0;
  const u=((image.flipX?1-fx:fx)*frame.cutWidth+frame.cutX)/frame.source.width;
  const v=((image.flipY?1-fy:fy)*frame.cutHeight+frame.cutY)/frame.source.height;
  return textureAlpha(image.texture,u,v);
}

export function opaqueOverlap(image:Phaser.GameObjects.Image,area:Area){
  const bounds=image.getBounds(),left=Math.max(area.left,bounds.left),right=Math.min(area.right,bounds.right),top=Math.max(area.top,bounds.top),bottom=Math.min(area.bottom,bounds.bottom);
  if(left>=right||top>=bottom)return false;
  const transform=image.parentContainer||image.rotation?image.getWorldTransformMatrix():undefined;
  for(let y=top+2;y<bottom;y+=7)for(let x=left+2;x<right;x+=7)if(alphaAt(image,x,y,transform)>96)return true;
  return false;
}
export function actorArea(p:Point):Area{return{left:p.x-38,right:p.x+38,top:p.y-130,bottom:p.y+6,depth:p.y+1};}

const clearAreas:Area[]=[
  ...PARK_JUNCTIONS.filter(p=>p.posted).map(p=>{const b=wayfindingLayout(p);return{left:p.x+b.left,right:p.x+b.right,top:p.y+b.top,bottom:p.y+b.bottom,depth:p.y};}),
  actorArea(WORLD_SPAWN),...LANDMARKS.map(actorArea),
  ...KIOSK_SITES.flatMap(s=>[actorArea(s.npc),actorArea(s.arrival),{left:s.threshold.x-85,right:s.threshold.x+85,top:s.threshold.y-25,bottom:s.threshold.y+28,depth:s.threshold.y}]),
];

export function blocksSightline(image:Phaser.GameObjects.Image){
  if(clearAreas.some(area=>image.depth>area.depth&&opaqueOverlap(image,area)))return true;
  // Inspect the crown, not just the root. Keep paving clear at the height of
  // a walker's torso, including road shoulders and plaza approaches.
  const b=image.getBounds(),transform=image.parentContainer||image.rotation?image.getWorldTransformMatrix():undefined;
  for(let y=b.top+8;y<image.y-35;y+=16)for(let x=b.left+8;x<b.right;x+=16){
    if(y+70<image.y&&onParkGround(x,y+70)&&alphaAt(image,x,y,transform)>96)return true;
  }
  return false;
}

export function foregroundAlpha(image:Phaser.GameObjects.Image,player:Point){
  if(image.depth<=player.y+1)return 1;
  const left=image.x-image.displayOriginX*image.scaleX,top=image.y-image.displayOriginY*image.scaleY;
  if(player.x+24<left||player.x-24>left+image.displayWidth||player.y+26<top||player.y-100>top+image.displayHeight)return 1;
  // A thin pole or the slat of a bench can pass between the body samples.
  if(opaqueOverlap(image,{left:player.x-15,right:player.x+15,top:player.y-97,bottom:player.y-40,depth:player.y+1}))return .22;
  return 1-.76*bodyCoverage(image,player,image.depth,{top:0,bottom:image.height});
}

// Buildings need solid coverage of the body. For low rails and platforms
// include the feet and label but only probe rows this layer actually draws.
export function bodyCoverage(image:Phaser.GameObjects.Image,player:Point,depth=image.depth,band?:{top:number;bottom:number}){
  if(depth<=player.y+1)return 0;
  let transform;
  const ride=!!image.parentContainer&&!band;
  let firstY=-Infinity,lastY=Infinity;
  if(image.parentContainer||image.rotation){
    const bounds=image.getBounds();
    if(band){
      firstY=bounds.top+bounds.height*band.top/image.height;
      lastY=bounds.top+bounds.height*band.bottom/image.height;
    }
    if(player.x+16<bounds.left||player.x-16>bounds.right||player.y-100>bounds.bottom||player.y+(band?26:ride?16:-42)<bounds.top)return 0;
    transform=image.getWorldTransformMatrix();
  }else{
    const left=image.x-image.displayOriginX*image.scaleX,top=image.y-image.displayOriginY*image.scaleY;
    firstY=top+(band?.top??0)*image.scaleY;
    lastY=top+(band?.bottom??image.height)*image.scaleY;
    if(player.x+16<left||player.x-16>left+image.displayWidth||player.y-100>=lastY||player.y+(band?26:-42)<firstY)return 0;
  }
  let hits=0;
  for(let dy=-100;dy<=(ride||band?16:-42);dy+=29){
    if(player.y+dy<firstY||player.y+dy>=lastY)continue;
    for(let dx=-16;dx<=16;dx+=16)
      if(alphaAt(image,player.x+dx,player.y+dy,transform)>96)hits++;
  }
  if(band){
    if(player.y+26>=firstY&&player.y+26<lastY)
      for(let dx=-24;dx<=24;dx+=24)if(alphaAt(image,player.x+dx,player.y+26)>96)hits++;
    return Math.max(0,Math.min(1,(hits-1)/2));
  }
  if(ride)return Math.max(0,Math.min(1,(hits-1)/3));
  return Math.max(0,Math.min(1,(hits-2)/5));
}

// Make room quickly, then let the overlap settle a little more slowly.
export function fadeOccluder(current:number,target:number,dt:number,immediate:boolean){
  if(immediate||current===target)return target;
  const step=Math.max(0,dt)/(target<current?90:145);
  return current+Math.max(-step,Math.min(step,target-current));
}
