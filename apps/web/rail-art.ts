import type Phaser from 'phaser';
import {railPoint,railOffset,RAIL_LENGTH} from './park-train-layout.ts';
import {onSceneDispose} from './scene-lifetime.ts';

// The surveyed rail is static. Rasterize short sections once, then let Phaser
// batch and viewport-cull ordinary images instead of replaying ~7,000 lines.
export function drawRemakeRail(scene:Phaser.Scene){
 const count=40,steps=40,views:Phaser.GameObjects.Image[]=[],keys:string[]=[];
 for(let section=0;section<count;section++){
  const start=section/count*RAIL_LENGTH,end=(section+1)/count*RAIL_LENGTH;
  const points=Array.from({length:steps+1},(_,i)=>railPoint(start+(end-start)*i/steps));
  const left=Math.floor(Math.min(...points.map(p=>p.x))-52),top=Math.floor(Math.min(...points.map(p=>p.y))-32);
  const width=Math.ceil(Math.max(...points.map(p=>p.x))-left+52),height=Math.ceil(Math.max(...points.map(p=>p.y))-top+32);
  const key=`remake-rail-section-${section}`;keys.push(key);
  if(!scene.textures.exists(key)){
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
   const c=canvas.getContext('2d',{willReadFrequently:true})!;c.translate(-left,-top);c.lineJoin='round';
   const stroke=(line:readonly {x:number;y:number}[],size:number,color:string)=>{c.beginPath();for(const [i,p]of line.entries())i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y);c.strokeStyle=color;c.lineWidth=size;c.stroke();};
   const bed=(span:number,drop:number,color:string)=>{
    c.beginPath();
    for(const [side,samples] of [[1,points],[-1,[...points].reverse()]] as const){
     for(const [i,p] of samples.entries()){const n=railOffset(p.angle,span*side);if(side===1&&!i)c.moveTo(p.x+n.x,p.y+n.y+drop);else c.lineTo(p.x+n.x,p.y+n.y+drop);}
    }
    c.closePath();c.fillStyle=color;c.fill();
   };
   // An opaque stone bed supports the sleepers at every projected heading.
   bed(43,4,'#625b66');bed(42,0,'#8b7d79');
   stroke(points,32,'#a99b8b');
   stroke(points,26,'#94806e');
   c.lineWidth=1;c.strokeStyle='#c9b6a1aa';c.beginPath();
   for(let d=Math.ceil(start/55)*55;d<end;d+=55){
    const p=railPoint(d),n=railOffset(p.angle,28);c.moveTo(p.x-n.x,p.y-n.y);c.lineTo(p.x+n.x,p.y+n.y);
   }c.stroke();
   c.strokeStyle='rgba(118,86,64,.95)';c.lineWidth=5;c.beginPath();
   for(let distance=Math.ceil(start/25)*25;distance<end;distance+=25){const p=railPoint(distance),n=railOffset(p.angle,38);c.moveTo(p.x-n.x,p.y-n.y);c.lineTo(p.x+n.x,p.y+n.y);}c.stroke();
   for(const side of [-1,1]){const line=points.map(p=>{const n=railOffset(p.angle,20*side);return{x:p.x+n.x,y:p.y+n.y};});stroke(line,4.5,'#a98b62');stroke(line,1.5,'rgba(246,219,154,.9)');}
   scene.textures.addCanvas(key,canvas);
  }
  views.push(scene.add.image(left,top,key).setOrigin(0).setDepth(-990));
 }
 onSceneDispose(scene,()=>{for(const view of views)view.destroy();for(const key of keys)if(scene.textures.exists(key))scene.textures.remove(key);});
 return views;
}
