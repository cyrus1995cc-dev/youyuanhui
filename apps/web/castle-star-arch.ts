import type Phaser from 'phaser';
import {CASTLE_ARCH_BOUNDS,castleArchPoint} from './castle-fireworks-layout.ts';

const bounds=CASTLE_ARCH_BOUNDS,key='castle-star-arch';
const width=bounds.right-bounds.left,height=bounds.bottom-bounds.top;
const limit=(n:number)=>Math.max(0,Math.min(1,n));

export function createCastleArch(scene:Phaser.Scene,depth:number){
 if(!scene.textures.exists(key)){
  const w=Math.ceil(width*.72),h=Math.ceil(height*.72);
  const texture=scene.textures.createCanvas(key,w,h)!,ctx=texture.getContext();
  ctx.scale(w/width,h/height);ctx.translate(-bounds.left,-bounds.top);
  ctx.lineCap='round';ctx.lineJoin='round';
  const trail=(offset:number)=>{
   ctx.beginPath();
   for(let i=0;i<=144;i++){
    const t=i/144,p=castleArchPoint(t),y=p.y+offset*Math.sin(t*Math.PI);
    if(i)ctx.lineTo(p.x,y);else ctx.moveTo(p.x,y);
   }
  };
  const gold=ctx.createLinearGradient(bounds.left,0,bounds.right,0);
  gold.addColorStop(0,'#ffc4a1');gold.addColorStop(.48,'#ffe8ae');gold.addColorStop(1,'#ffd0a0');
  const stroke=(size:number,color:string|CanvasGradient,alpha:number)=>{
   ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke();
  };
  trail(19);stroke(13,'#93b9ff',.13);stroke(3.5,'#d4e8ff',.78);
  trail(0);stroke(35,'#ffb962',.09);stroke(21,gold,.13);stroke(11,gold,.24);
  stroke(5,gold,.94);stroke(1.8,'#fff7df',1);
  // Sparse pearls and star points keep the curve legible at phone scale.
  for(let i=0;i<=42;i++){
   const t=i/42,p=castleArchPoint(t),hero=i%7===0;
   const wing=i%2===0?-1:1,x=p.x+Math.sin(i*7.4)*6,y=p.y+wing*(hero?4:7+(i*9%19));
   const r=hero?5:1.8+i%4*.62;
   ctx.fillStyle=hero?'#fff1c6':i%3?'#ffe6b3':'#b4d6ff';
   ctx.globalAlpha=hero?.19:.13;ctx.beginPath();ctx.arc(x,y,r*2.3,0,Math.PI*2);ctx.fill();
   ctx.globalAlpha=hero?.99:.78;ctx.beginPath();
   if(hero){
    ctx.moveTo(x,y-r*2);ctx.lineTo(x+r*.40,y-r*.33);ctx.lineTo(x+r*1.3,y);ctx.lineTo(x+r*.40,y+r*.33);
    ctx.lineTo(x,y+r*2);ctx.lineTo(x-r*.40,y+r*.33);ctx.lineTo(x-r*1.3,y);ctx.lineTo(x-r*.40,y-r*.33);ctx.closePath();
   }else ctx.arc(x,y,r,0,Math.PI*2);
   ctx.fill();
  }
  texture.refresh();
 }
 return scene.add.image(bounds.left,bounds.top,key).setOrigin(0).setDisplaySize(width,height).setDepth(depth).setVisible(false);
}

/** Reveal the same cached trail from each side, then hold the full arc. */
export function updateCastleArch(arch:Phaser.GameObjects.Image,age:number,duration:number,envelope:number,reduced:boolean,personal:boolean){
 const finaleAt=personal?15700:20700;
 const finale=age>=finaleAt,elapsed=age-(finale?finaleAt:900),reveal=finale?2100:4300;
 const end=finale?(personal?duration:duration-1800)-finaleAt:7900;
 const alpha=reduced?.8:Math.min(limit(elapsed/460),limit((end-elapsed)/1400))*(finale?1:.86);
 if(alpha<=0){arch.setVisible(false);return null;}
 arch.setAlpha(alpha*envelope).setVisible(true);
 const fraction=reduced?1:limit(elapsed/reveal);
 if(fraction===1){if(arch.isCropped)arch.setCrop();return null;}
 const t=finale?1-fraction:fraction,point=castleArchPoint(t);
 const cut=(point.x-bounds.left)/width*arch.width;
 if(finale)arch.setCrop(cut,0,arch.width-cut,arch.height);
 else arch.setCrop(0,0,cut,arch.height);
 return point;
}
