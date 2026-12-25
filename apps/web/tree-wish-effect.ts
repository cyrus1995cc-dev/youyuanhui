import Phaser from 'phaser';
import type {Placed} from './park-environment.ts';
import type {Wish} from './park-secrets.ts';
import {PARK_FONT} from './typography.ts';
import {TREE_STAR} from './park-architecture-art.ts';
import {logicalCameraSize,logicalCameraZoom} from './render-resolution.ts';

export const TREE_WISH_DURATION=9200;
const blessings:Record<Wish,string>={健康:'愿你岁岁安康',顺利:'愿你所愿皆成',快乐:'愿你日日有欢喜'};
const clamp=Phaser.Math.Clamp;

/** One local ceremony: winding light, a crown, then falling stardust. */
export class TreeWishEffect{
 readonly greeting:Phaser.GameObjects.Text;
 readonly subtitle:Phaser.GameObjects.Text;
 readonly caption:Phaser.GameObjects.Text;
 readonly back:Phaser.GameObjects.Graphics;
 readonly dust:Phaser.GameObjects.Image[]=[];
 readonly ribbonMotes:Phaser.GameObjects.Image[]=[];
 constructor(private scene:Phaser.Scene,tree:Placed){
  this.back=scene.add.graphics().setDepth(tree.y-.2).setVisible(false);
  this.greeting=scene.add.text(0,0,'Merry Christmas',{fontFamily:'Georgia, "Palatino Linotype", serif',fontSize:'64px',fontStyle:'italic',color:'#fff1cf',stroke:'#6c4c32',strokeThickness:1.4,padding:{x:12,y:8},resolution:2})
   .setOrigin(.5).setShadow(0,2,'#4c3829',5,false,true).setDepth(tree.y+3).setVisible(false);
  this.subtitle=scene.add.text(0,0,blessings.快乐,{fontFamily:PARK_FONT,fontSize:'32px',color:'#ffebc3',padding:{x:8,y:5},resolution:2})
   .setOrigin(.5).setShadow(0,1,'#483a32',4,false,true).setDepth(tree.y+3.1).setVisible(false);
  this.caption=scene.add.text(0,0,'CHRISTMAS WISH',{fontFamily:'Georgia, serif',fontSize:'24px',color:'#f2d29a',padding:{x:8,y:5},resolution:2})
   .setOrigin(.5).setLetterSpacing(5).setShadow(0,1,'#483a32',4,false,true).setDepth(tree.y+3.1).setVisible(false);
  if(!scene.textures.exists('tree-wish-mote')){
   const texture=scene.textures.createCanvas('tree-wish-mote',48,48)!,ctx=texture.getContext();
   const glow=ctx.createRadialGradient(24,24,0,24,24,24);
   glow.addColorStop(0,'rgba(255,250,227,1)');glow.addColorStop(.08,'rgba(255,242,198,.95)');
   glow.addColorStop(.24,'rgba(255,215,138,.24)');glow.addColorStop(1,'rgba(255,200,100,0)');
   ctx.fillStyle=glow;ctx.fillRect(0,0,48,48);texture.refresh();
  }
  for(let i=0;i<72;i++)this.dust.push(scene.add.image(0,0,'tree-wish-mote').setBlendMode(Phaser.BlendModes.ADD).setDepth(tree.y+2.5).setVisible(false));
  for(let i=0;i<96;i++)this.ribbonMotes.push(scene.add.image(0,0,'tree-wish-mote').setBlendMode(Phaser.BlendModes.ADD).setVisible(false));
 }
 hide(){this.back.clear().setVisible(false);this.greeting.setVisible(false);this.subtitle.setVisible(false);this.caption.setVisible(false);for(const p of [...this.dust,...this.ribbonMotes])p.setVisible(false);}
 private glint(g:Phaser.GameObjects.Graphics,x:number,y:number,r:number,alpha:number){
  g.fillStyle(0xffd994,alpha*.10).fillCircle(x,y,r*2.6);
  g.fillStyle(0xfff0c9,alpha).fillPoints([
   new Phaser.Math.Vector2(x,y-r),new Phaser.Math.Vector2(x+r*.18,y-r*.18),new Phaser.Math.Vector2(x+r*.65,y),new Phaser.Math.Vector2(x+r*.18,y+r*.18),
   new Phaser.Math.Vector2(x,y+r),new Phaser.Math.Vector2(x-r*.18,y+r*.18),new Phaser.Math.Vector2(x-r*.65,y),new Phaser.Math.Vector2(x-r*.18,y-r*.18),
  ],true);
 }
 draw(front:Phaser.GameObjects.Graphics,tree:Placed,age:number,reduced:boolean,wish:Wish){
  const cam=this.scene.cameras.main,view=cam.worldView,h=tree.bottom-tree.top,viewport=logicalCameraSize(cam,(this.scene as any).controller?.renderScale||1);
  const envelope=Math.min(1,age/450,(TREE_WISH_DURATION-age)/1000),z=logicalCameraZoom(cam,(this.scene as any).controller?.renderScale||1);
  const back=this.back.setVisible(true).setAlpha(envelope);
  front.setAlpha(envelope);
  // Front and back halves are separated by the real tree's depth.
  const head=reduced?1:clamp((age-200)/3000,0,1),ribbonAlpha=age>4200?Math.max(.5,1-(age-4200)/5000):1;
  const helix=(u:number,phase:number)=>{
   const angle=-u*Math.PI*6+phase,radius=tree.width*(.53*(1-u)+.025);
   return{x:tree.x+Math.cos(angle)*radius,y:tree.top+h*(.88-.80*u)+Math.sin(angle)*radius*.13,front:Math.sin(angle)>0};
  };
  const wake=reduced?.55:clamp(age/1500,0,1);
  back.lineStyle(1/z,0xffd795,.23).strokeEllipse(tree.x,tree.bottom-h*.045,tree.width*(.9+wake*.2),h*.09);
  for(let strand=0;strand<2;strand++){
   const phase=strand*Math.PI+.3,begin=reduced?0:Math.max(0,head-.52);
   for(let i=0;i<120;i++){
    const u=i/120,v=(i+1)/120;if(u<begin||v>head)continue;
    const a=helix(u,phase),b=helix(v,phase),g=a.front?front:back;
    const intensity=(reduced?.55:.18+.82*(u-begin)/Math.max(.01,head-begin))*ribbonAlpha;
    const color=strand?0xb4eee2:0xffd795;
    g.lineStyle(13/z,color,intensity*.13).lineBetween(a.x,a.y,b.x,b.y)
     .lineStyle(4.5/z,color,intensity*.32).lineBetween(a.x,a.y,b.x,b.y)
     .lineStyle(1.4/z,0xfff1d5,intensity*.96).lineBetween(a.x,a.y,b.x,b.y);
    if(i%5===0)this.glint(g,a.x,a.y,(i%3===0?4:2.2)/z,intensity*.8);
   }
   if(head>0&&age<3900&&!reduced){const p=helix(head,phase),g=p.front?front:back;g.fillStyle(0xffe3ac,.12).fillCircle(p.x,p.y,18/z);this.glint(g,p.x,p.y,10/z,1);}
  }
  for(let i=0;i<this.ribbonMotes.length;i++){
   const strand=i%2,u=Math.floor(i/2)/47;if(u>head)continue;
   const p=helix(u,strand*Math.PI+.3),trail=reduced?.6:Math.max(.25,1-Math.abs(head-u)*1.2),size=(i%7===0?34:23)/z;
   this.ribbonMotes[i].setPosition(p.x,p.y).setDisplaySize(size,size).setDepth(tree.y+(p.front?2.4:-.1))
    .setTint(strand?0xe2fff1:0xffd381).setAlpha(envelope*trail*ribbonAlpha*.9).setVisible(true);
  }
  // The star opens a delicate halo. It never covers the painted gold star.
  const sx=tree.x+(TREE_STAR.u-.5)*tree.width,sy=tree.top+TREE_STAR.v*h;
  const crown=reduced?.65:clamp((age-2850)/700,0,1),bloom=reduced?.6:Math.sin(Math.PI*clamp((age-2850)/2400,0,1));
  if(crown>0){
   const radius=tree.width*(.065+.07*bloom);
   back.lineStyle(1.1/z,0xffe3a0,crown*.45).strokeEllipse(sx,sy,radius*2,radius*.68);
   for(let i=0;i<12;i++){
    const angle=i*Math.PI/6-.3,r=radius*(1.1+(i%2)*.2);
    this.glint(front,sx+Math.cos(angle)*r,sy+Math.sin(angle)*r*.7,(i%3===0?5:2.5)/z,crown*.68);
   }
   for(let i=0;i<8;i++){
    const a=i*Math.PI/4,r=radius*(1.3+bloom*.35);
    front.lineStyle((i%2?.8:1.2)/z,0xffe8b3,crown*.42).lineBetween(sx+Math.cos(a)*radius*.72,sy+Math.sin(a)*radius*.72,sx+Math.cos(a)*r,sy+Math.sin(a)*r);
   }
  }
  // A finite shower peels away from the crown and follows the canopy.
  const shower=reduced?.4:clamp((age-3200)/5300,0,1);
  for(let i=0;i<this.dust.length;i++){
   const random=(Math.sin(i*127.1+19)*43758.5453)%1,seed=random-Math.floor(random);
   const t=reduced?seed:clamp(shower*1.65-seed*.65,0,1),angle=i*2.39996;
   if(t<=0||t>=1)continue;
   const spread=tree.width*(.07+t*.52),x=sx+Math.cos(angle)*spread,y=sy+h*(t*.88)+Math.sin(angle)*spread*.14;
   const alpha=reduced?.32:Math.sin(t*Math.PI)*(.45+seed*.5),size=(9+seed*11)/z;
   this.dust[i].setPosition(x,y).setDisplaySize(size,size).setAlpha(alpha*envelope).setVisible(true);
   if(i%3===0)this.glint(front,x,y,(3+seed*3)/z,alpha*.9);
  }
  const reveal=reduced?1:clamp((age-3100)/650,0,1);
  if(reveal<=0)return;
  const fontPixels=viewport.width<600?31:44,scale=Math.min(fontPixels/(64*z),tree.width*.97/this.greeting.width);
  this.greeting.setScale(scale);
  const halfW=this.greeting.displayWidth/2,halfH=this.greeting.displayHeight/2;
  const top=viewport.height<500?85:155,bottom=viewport.height<500?115:185;
  const x=clamp(tree.x,view.x+halfW+14/z,view.right-halfW-14/z);
  const minY=view.y+(top+35)/z+halfH,maxY=view.bottom-bottom/z-halfH-35/z;
  const y=maxY<minY?view.centerY:clamp(tree.top+h*.43,minY,maxY);
  this.greeting.setPosition(x,y).setVisible(true).setAlpha(reveal*envelope);
  this.caption.setPosition(x,y-32/z).setScale((viewport.width<600?9:11)/(24*z)).setVisible(true).setAlpha(reveal*envelope*.85);
  this.subtitle.setText(blessings[wish]).setPosition(x,y+34/z).setScale((viewport.width<600?15:18)/(32*z)).setVisible(true).setAlpha(reveal*envelope);
  // Fine rules and diamond stops frame the blessing without a filled plaque.
  const lineY=y+63/z,span=Math.min(tree.width*.24,100/z);
  front.lineStyle(.65/z,0xf4d196,reveal*.6).lineBetween(x-span,lineY,x-10/z,lineY).lineBetween(x+10/z,lineY,x+span,lineY);
  this.glint(front,x,lineY,3/z,reveal*.9);
 }
}
