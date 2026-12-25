import Phaser from 'phaser';
import {ENTRY_COCOA_CART,RIDES} from '../../packages/park.ts';
import type {ParkEnvironment} from './park-environment.ts';
import type {ResidentIdentity,Point} from './residents.ts';
import type {ResidentMemory} from './resident-story.ts';
import type {ResidentPurpose} from './resident-purpose.ts';
import {PHOTO_PREP_SITE,storyWorldPlans,storyMusicPurpose,storyMusicMoment,type StoryNeighbor,type StoryWorldPlans} from './resident-story-world-plan.ts';
import {onSceneDispose} from './scene-lifetime.ts';

// Story progress is local, just like the existing optional conversations.
// Three small, preallocated views reuse the park's lighting and floor plane;
// there are no extra residents, hit zones, colliders, particles or messages.
export class ResidentStoryWorld{
 plans:StoryWorldPlans={music:null,photo:null,cookies:null};
 readonly photo:Phaser.GameObjects.Container;
 readonly cookies:Phaser.GameObjects.Container;
 readonly music:Phaser.GameObjects.Graphics;
 private photoArt:Phaser.GameObjects.Graphics;
 private cookieArt:Phaser.GameObjects.Graphics;
 private shutter:Phaser.GameObjects.Graphics;
 private rhythm=-1;private time=0;private visualTime=0;private lastTime=0;
 private invited=new Map<string,number>();private noticed=new Set<string>();private noticeAt=-20000;
 reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 constructor(private scene:Phaser.Scene,private environment:ParkEnvironment,private onNotice?:(line:string)=>void){
  this.photoArt=scene.add.graphics();this.shutter=scene.add.graphics();
  this.photo=scene.add.container(PHOTO_PREP_SITE.x,PHOTO_PREP_SITE.y,[this.photoArt,this.shutter]).setName('story-photo-preparation').setDepth(PHOTO_PREP_SITE.y+.2).setVisible(false);
  this.cookieArt=scene.add.graphics();
  const cart=environment.objects.find(o=>o.image.texture.key==='cart'&&o.x===ENTRY_COCOA_CART.x),source=cart?.image.texture.getSourceImage();
  const counterY=cart&&source?cart.top+cart.width*source.height/source.width*.612:ENTRY_COCOA_CART.y-57;
  this.cookies=scene.add.container(ENTRY_COCOA_CART.x,counterY,[this.cookieArt]).setName('story-cookie-preparation').setDepth(ENTRY_COCOA_CART.y+.3).setVisible(false);
  this.music=scene.add.graphics().setName('story-music-preparation').setDepth(RIDES.stage.y+.6).setVisible(false);
  onSceneDispose(scene,()=>this.destroy());
 }
 setMemory(memory:ResidentMemory){
  const next=storyWorldPlans(memory),old=this.plans;
  this.plans=next;
  if(next.photo!==old.photo||next.cookies!==old.cookies||next.music!==old.music)this.rhythm=-1;
  if(next.photo!==old.photo)this.drawPhoto();
  if(next.cookies!==old.cookies)this.drawCookies();
  if(next.music!==old.music){this.invited.clear();this.rhythm=-1;}
 }
 purpose(person:ResidentIdentity,from:Point,trip:number,neighbors:readonly StoryNeighbor[]):ResidentPurpose|null{
  if(this.time-(this.invited.get(person.id)??-90000)<60000)return null;
  const result=storyMusicPurpose(this.plans,person.id,from,trip,neighbors);
  if(result)this.invited.set(person.id,this.time);
  return result;
 }
 moment(a:string,b:string){return storyMusicMoment(this.plans,a,b);}
 private drawPhoto(){
  const g=this.photoArt.clear();if(!this.plans.photo)return;
  // A little wooden tripod lives at the forecourt's edge. The lens has a
  // side-on highlight, and each leg touches its own contact shadow.
  for(const x of [-20,0,20])g.fillStyle(0x243745,.15).fillEllipse(x,2,15,5);
  g.lineStyle(5,0x725437,1).lineBetween(0,-48,-20,0).lineBetween(0,-48,20,0).lineBetween(0,-44,0,0);
  g.lineStyle(1.2,0xcfa870,.9).lineBetween(-1,-46,-19,-2).lineBetween(2,-46,19,-2);
  g.fillStyle(0x29464a,1).fillRoundedRect(-24,-77,48,30,6).lineStyle(1.5,0xd7b779,1).strokeRoundedRect(-24,-77,48,30,6);
  g.fillStyle(0xb48d55,1).fillRoundedRect(-13,-82,14,6,2).fillStyle(0x1c303a,1).fillCircle(3,-63,11).lineStyle(2,0xe3c18b,1).strokeCircle(3,-63,11);
  g.fillStyle(0x56777d,.9).fillCircle(3,-63,6).fillStyle(0xeaf1df,.75).fillEllipse(1,-66,3,2);
  const offsets=this.plans.photo==='timer'?[240,300,360]:[270,340];
  for(const [i,x]of offsets.entries()){
   const y=-55+(i%2)*9;
   g.lineStyle(1.6,0xd9bd83,.7).strokeEllipse(x,y,34,12).lineStyle(1,0xffedc3,.3).strokeEllipse(x,y,40,16);
  }
  if(this.plans.photo==='extra')g.lineStyle(1.4,0xc9ae7b,.72).beginPath().moveTo(270,-41).lineTo(270,-34).lineTo(340,-34).lineTo(340,-41).strokePath();
  // The reverse of a small place card, rather than another permanent NPC label.
  g.fillStyle(0x234d48,1).fillRoundedRect(29,-28,26,18,3).lineStyle(1,0xd7ba7e,.9).strokeRoundedRect(29,-28,26,18,3);
  g.lineStyle(1.4,0xf2dfb4,1).strokeRoundedRect(35,-23,13,8,2).strokeCircle(42,-19,2.2);
 }
 private drawCookies(){
  const g=this.cookieArt.clear();if(!this.plans.cookies)return;
  // The trays sit on the existing cocoa cart counter, not on the road.
  const tray=(x:number,y:number,width:number)=>{
   g.fillStyle(0x263c3d,.26).fillEllipse(x+1,y+2,width+3,7).fillStyle(0xb28b50,1).fillEllipse(x,y,width,8).fillStyle(0xffe3a8,1).fillEllipse(x,y-1,width-3,5);
  };
  if(this.plans.cookies==='two'){
   tray(23,0,21);tray(47,0,21);
   this.star(g,23,-3,8,4,9);
   for(const [x,y]of [[43,-4],[49,-4],[46,0]])g.fillStyle(0xc7894f,1).fillRoundedRect(x-2,y-2,4,4,1);
  }else{
   for(const [i,x]of [15,33,51].entries()){
    tray(x,0,15);g.fillStyle([0xc88c4c,0xaa6741,0xd7a25d][i],1).fillEllipse(x,-3,8,4);
    g.fillStyle(0xf8e5b8,1).fillRoundedRect(x-4,6,8,8,1).fillStyle(0x805e3e,.8).fillCircle(x,10,1.2);
   }
  }
 }
 private star(g:Phaser.GameObjects.Graphics,x:number,y:number,outer:number,inner:number,tips:number){
  const points=Array.from({length:tips*2},(_,i)=>new Phaser.Math.Vector2(x+Math.sin(i*Math.PI/tips)*(i%2?inner:outer),y-Math.cos(i*Math.PI/tips)*(i%2?inner:outer)*.55));
  g.fillStyle(0xc68a45,1).fillPoints(points,true).lineStyle(.8,0xffd68e,.9).strokePoints(points,true);
 }
 update(time:number,player:Point,paused=false){
  this.time=time;const dt=this.lastTime?Math.max(0,Math.min(100,time-this.lastTime)):0;this.lastTime=time;
  if(!paused&&!document.hidden)this.visualTime+=dt;
  const view=this.scene.cameras.main.worldView;
  const visible=(p:Point,padding=150)=>p.x>view.x-padding&&p.x<view.right+padding&&p.y>view.y-40&&p.y<view.bottom+padding;
  const photoVisible=!!this.plans.photo&&visible(PHOTO_PREP_SITE);
  this.photo.setVisible(photoVisible);
  const cart=this.environment.objects.find(o=>o.image.texture.key==='cart'&&o.x===ENTRY_COCOA_CART.x);
  this.cookies.setVisible(!!this.plans.cookies&&!!cart?.image.visible).setAlpha(cart?.image.alpha??1);
  const stage=this.environment.objects.find(o=>o.image.texture.key==='stage');
  const musicVisible=!!this.plans.music&&!!stage?.image.visible;
  this.music.setVisible(musicVisible).setAlpha(stage?.image.alpha??1);
  // Steady indicators replace motion for reduced-motion preference. Animation
  // never triggers an automatic photo or a claim that the rehearsal is done.
  const beat=this.reduced?0:Math.floor(this.visualTime/650)%8;
  if(beat!==this.rhythm){
   this.rhythm=beat;this.shutter.clear();
   if(this.plans.photo==='timer')for(let i=0;i<3;i++)this.shutter.fillStyle(0xffd487,this.reduced||beat%4===i?.9:.2).fillCircle(-14+i*6,-71,1.6);
   if(this.plans.photo==='extra')this.shutter.fillStyle(0xffd487,.75).fillCircle(-15,-69,2);
   this.music.clear();
   if(this.plans.music){
    const lamps=this.plans.music==='count'?[-46,-15,15,46]:[-70,-47,47,70];
    for(const [i,x]of lamps.entries()){
     const alpha=this.reduced?.65:this.plans.music==='count'?(beat%4===i?.95:.26):(Math.floor(beat/2)%2===Math.floor(i/2)?.92:.25);
     this.music.fillStyle(0x253c3c,.25).fillEllipse(RIDES.stage.x+x,RIDES.stage.y-19,19,6).fillStyle(0xe9c98d,alpha).fillEllipse(RIDES.stage.x+x,RIDES.stage.y-21,12,5);
    }
   }
  }
  if(paused||document.hidden||time-this.noticeAt<16000)return;
  const notices=[
   {key:'music:'+this.plans.music,active:musicVisible&&!!this.plans.music,site:RIDES.stage,line:this.plans.music==='count'?'音乐台留好了四拍的试拍灯，麦芽可以先把起拍多听一遍。':'音乐台把试拍灯分成两组，先各试一小段，再一起商量。'},
   {key:'photo:'+this.plans.photo,active:photoVisible&&!!this.plans.photo,site:PHOTO_PREP_SITE,line:this.plans.photo==='timer'?'安安先摆好定时相机，站在哪里，仍由每位朋友自己选。':'相机旁留好了轮换的位置：先拍大家，再给奶盖留一张。'},
   {key:'cookies:'+this.plans.cookies,active:this.cookies.visible,site:ENTRY_COCOA_CART,line:this.plans.cookies==='two'?'可可车上留出了两只小纸托，九角星和小方块都能放下。':'可可车备好了不署名的小试吃盘，先聊口味，也试试怎样好拿。'},
  ];
  const next=notices.find(n=>n.active&&!this.noticed.has(n.key)&&Math.hypot(player.x-n.site.x,player.y-n.site.y)<360);
  if(next){this.noticed.add(next.key);this.noticeAt=time;this.onNotice?.(next.line);}
 }
 destroy(){this.photo.destroy(true);this.cookies.destroy(true);this.music.destroy();}
}
