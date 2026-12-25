import {PARK_FONT} from './typography.ts';
import Phaser from 'phaser';
import {WORLD_SIZE} from '../../packages/protocol.ts';
import {greetingPreview,greetingLength} from '../../packages/greetings.ts';
import {onSceneDispose} from './scene-lifetime.ts';
import {logicalCameraZoom} from './render-resolution.ts';

type Bubble={id:string;view:Phaser.GameObjects.Container;paper:Phaser.GameObjects.Container;tail:Phaser.GameObjects.Graphics;target:Phaser.GameObjects.Container;at:number;width:number;height:number;shift:number;self:boolean};
export class GreetingBubbles{
 entries=new Map<string,Bubble>();readonly limit=6;reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 constructor(private scene:Phaser.Scene,private press:()=>void,private read:(text:string,name:string)=>void){onSceneDispose(scene,()=>this.clear());}
 clear(){for(const b of this.entries.values())b.view.destroy(true);this.entries.clear();}
 show(id:string,text:string,target:Phaser.GameObjects.Container,self=false,name='伙伴'){
  const previous=this.entries.get(id);if(previous){previous.view.destroy(true);this.entries.delete(id);}
  if(this.entries.size>=this.limit){const oldest=[...this.entries.values()].find(b=>!b.self)||this.entries.values().next().value!;oldest.view.destroy(true);this.entries.delete(oldest.id);}
  const label=this.scene.add.text(0,0,text,{fontFamily:PARK_FONT,fontSize:'12px',fontStyle:'500',color:'#3c5b50',lineSpacing:2,padding:{x:1,y:1}}).setResolution(Math.min(2,devicePixelRatio||1));
  const preview=greetingPreview(text,t=>label.context.measureText(t).width);label.setText(preview.text);
  const compact=greetingLength(text)<=8&&!preview.text.includes('\n'),padding=compact?37:24;
  const width=Math.max(64,Math.min(170,label.width+padding)),height=Math.max(32,label.height+14),left=-width/2,top=-height-10;
  const shape=this.scene.add.graphics().fillStyle(0x17343c,.18).fillRoundedRect(left,top+3,width,height,16)
   .fillStyle(0xfffae9).fillRoundedRect(left,top,width,height,14).lineStyle(1,0xcdb88a,.95).strokeRoundedRect(left,top,width,height,14);
  if(compact)shape.fillStyle(0xf2e7c5).fillCircle(left+15,top+height/2,7);
  const star=this.scene.add.text(left+15,top+height/2,'✦',{fontFamily:'serif',fontSize:'11px',color:'#ad8c4d'}).setOrigin(.5).setVisible(compact);
  label.setPosition(left+(compact?28:12),top+(height-label.height)/2);
  const paper=this.scene.add.container(0,0,[shape,star,label]),tail=this.scene.add.graphics(),view=this.scene.add.container(0,0,[tail,paper]).setDepth(WORLD_SIZE+390).setName('colleague-greeting');
  if(preview.truncated){view.setInteractive(new Phaser.Geom.Rectangle(left,top,width,height),Phaser.Geom.Rectangle.Contains).setData('greeting-hit',true);view.on('pointerdown',(p:Phaser.Input.Pointer)=>{if(p.downElement===this.scene.game.canvas)this.press();});view.on('pointerup',(p:Phaser.Input.Pointer)=>{if(p.downElement===this.scene.game.canvas&&!p.wasCanceled&&p.getDistance()<12)this.read(text,name);});}
  this.entries.set(id,{id,view,paper,tail,target,at:performance.now(),width,height,shift:Infinity,self});this.update();return true;
 }
 update(){
  const now=performance.now(),camera=this.scene.cameras.main,cam=camera.worldView,z=logicalCameraZoom(camera,(this.scene as any).controller?.renderScale||1),placed:{left:number;right:number;top:number;bottom:number}[]=[];
  const bubbles=[...this.entries.values()].sort((a,b)=>Number(b.self)-Number(a.self)||b.at-a.at);
  for(const b of bubbles){
   const age=now-b.at;if(age>4200||!b.target.scene){b.view.destroy(true);this.entries.delete(b.id);continue;}
   const height=b.target.getData('actor')?.body.displayHeight||146,headY=b.target.y-height*238/256-9/z;
   const x=(b.target.x-cam.x)*camera.zoom,y=(headY-cam.y)*camera.zoom;
   let shift:number|null=null;
   if(b.target.visible&&x>-20&&x<camera.width+20&&y-b.height>85&&y<camera.height-100){
    for(const offset of [0,-b.width*.42,b.width*.42]){
     const center=Math.max(b.width/2+10,Math.min(camera.width-b.width/2-10,x+offset)),area={left:center-b.width/2,right:center+b.width/2,top:y-b.height-11,bottom:y};
     if(Math.abs(center-x)>b.width*.6||placed.some(p=>area.left<p.right+5&&area.right>p.left-5&&area.top<p.bottom+3&&area.bottom>p.top-3))continue;
     shift=center-x;placed.push(area);break;
    }
   }
   b.view.setVisible(shift!==null);if(shift===null)continue;
   const enter=this.reduced?1:Math.min(1,age/160),alpha=enter*Math.min(1,(4200-age)/500);
   b.view.setPosition(b.target.x,headY+(1-enter)*3/z).setScale(1/z).setAlpha(alpha);
   if(Math.abs(shift-b.shift)>.5){b.shift=shift;b.paper.setX(shift);if(b.view.input)(b.view.input.hitArea as Phaser.Geom.Rectangle).setPosition(shift-b.width/2,-b.height-10);const base=Phaser.Math.Clamp(0,shift-b.width/2+17,shift+b.width/2-17);b.tail.clear().fillStyle(0xfffae9).fillTriangle(base-6,-11,base+6,-11,0,0).lineStyle(1,0xcdb88a,.95).lineBetween(base-6,-9,0,0).lineBetween(0,0,base+6,-9);}
  }
 }
}
