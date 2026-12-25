import Phaser from 'phaser';
import {LANDMARKS} from '../../packages/park.ts';
import {PARK_PROGRAM_TITLE,ParkProgramClock,parkProgramLights,type ParkProgramState} from '../../packages/park-program.ts';
import type {ParkEnvironment,Placed} from './park-environment.ts';
import {CASTLE_LAMPS,CASTLE_FINIALS,CASTLE_STAR} from './park-architecture-art.ts';
import {onSceneDispose} from './scene-lifetime.ts';
import {CastleIllumination} from './park-light-art.ts';

type Point={x:number;y:number};
const PROGRAM_CASTLE=LANDMARKS.find(l=>l.id==='castle')!;
const PROGRAM_EAVES=[[.31,.35,.055,.026],[.5,.40,.10,.024],[.67,.40,.056,.019],[.5,.845,.06,.08]] as const;
/** One bounded facade layer; the existing fireworks renderer owns its pool. */
export class ParkProgram{
 readonly lights:Phaser.GameObjects.Graphics;
 state:ParkProgramState|null=null;
 reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 private castle:Placed;private lastDraw=-Infinity;private upcoming=-1;private playing=-1;private shown=false;
 private starPoints=Array.from({length:10},()=>new Phaser.Math.Vector2());
 private illumination:CastleIllumination;
 constructor(private scene:Phaser.Scene,private park:ParkEnvironment,readonly clock:ParkProgramClock,private notify:(text:string)=>void|boolean){
  this.castle=park.objects.find(o=>o.image.texture.key==='castle')!;
  this.lights=scene.add.graphics().setDepth(this.castle.y+.8).setVisible(false);
  this.illumination=new CastleIllumination(scene,this.castle,this.castle.y+.75);
  onSceneDispose(scene,()=>{this.park.fireworks.setProgramTime(null);});
 }
 private uv(u:number,v:number){const c=this.castle;return{x:c.x+(u-.5)*c.width,y:c.top+(c.bottom-c.top)*v};}
 private bulb(x:number,y:number,r:number,color:number,alpha:number){this.lights.fillStyle(color,alpha*.10).fillCircle(x,y,r*3.4).fillStyle(color,alpha*.36).fillCircle(x,y,r*1.8).fillStyle(0xfff4d5,alpha*.94).fillCircle(x,y,r);}
 private star(x:number,y:number,r:number,alpha:number){this.lights.fillStyle(0xffe1a0,alpha*.13).fillCircle(x,y,r*2);for(const [i,p]of this.starPoints.entries()){const a=-Math.PI/2+i*Math.PI/5,s=i%2?r*.43:r;p.set(x+Math.cos(a)*s,y+Math.sin(a)*s);}this.lights.fillStyle(0xffedbf,alpha).fillPoints(this.starPoints,true);}
 private hide(){if(this.shown)this.lights.clear().setVisible(false);this.illumination.hide();this.shown=false;this.lastDraw=-Infinity;}
 update(player:Point,paused=false,exporting=false,localCastle=false){
  const now=performance.now();this.state=this.clock.state(now);
  const state=this.state,view=this.scene.cameras.main.worldView;
  const near=Math.hypot(player.x-PROGRAM_CASTLE.x,player.y-PROGRAM_CASTLE.y)<1500;
  const quiet=paused||document.hidden;
  if(state&&near&&!quiet&&!exporting){
   if(state.phase==='upcoming'&&this.upcoming!==state.id){if(this.notify(`${PARK_PROGRAM_TITLE}即将开始，路过可以一起看。`)!==false)this.upcoming=state.id;}
   if(state.phase==='playing'&&this.playing!==state.id){if(this.notify(`${PARK_PROGRAM_TITLE}正在上演，和身边的伙伴一起赏灯吧。`)!==false)this.playing=state.id;}
  }
  const personalAge=localCastle?this.park.lightShow.personalAge(now):null;
  if(!state||state.phase!=='playing'){this.park.fireworks.setProgramTime(quiet?-1:personalAge);this.park.lightShow.setProgramAge(null);this.hide();return;}
  const score=parkProgramLights(state.elapsed,this.reduced);
  // Even while hidden, use the shared score so re-entry never restarts a salvo.
  // An explicit discovery takes priority even during a quiet show cue.
  this.park.fireworks.setProgramTime(quiet?-1:personalAge??score.fireworks);
  this.park.lightShow.setProgramAge(quiet?-1:state.elapsed);
  const c=this.castle,visible=near&&!quiet&&this.scene.cameras.main.zoom>=.14&&c.x+c.width/2>view.x&&c.x-c.width/2<view.right&&c.bottom>view.y&&c.top<view.bottom;
  // A personal castle discovery has its own complete light-show sequence.
  if(!visible||localCastle){this.hide();return;}
  if(now-this.lastDraw<1000/30)return;this.lastDraw=now;this.shown=true;
  const g=this.lights.clear().setVisible(true).setAlpha(score.envelope*c.image.alpha),scale=c.width/570;
  this.illumination.show(score.envelope*score.gold,score.sweep);
  for(const [i,[u,v]]of CASTLE_LAMPS.entries()){
   const p=this.uv(u,v),color=i%3===0&&score.rose>.1?0xff9fba:i%3===1&&score.teal>.1?0x91e3d8:0xffd186;
   this.bulb(p.x,p.y,2.4*scale,color,.86);
  }
  // Color is confined to the painted eaves and entrance, leaving paths legible.
  for(const [j,[baseU,baseV,radiusU,radiusV]]of PROGRAM_EAVES.entries()){
   const count=j===3?19:9;
   for(let i=0;i<count;i++){const a=Math.PI+i/(count-1)*Math.PI,p=this.uv(baseU+Math.cos(a)*radiusU,baseV+Math.sin(a)*radiusV);this.bulb(p.x,p.y,(j===3?2.1:1.8)*scale,j%2?0xf3b1ca:0x9ce1d8,.34+(j%2?score.rose:score.teal)*.5);}
  }
  for(const [u,v]of CASTLE_FINIALS){const p=this.uv(u,v);this.star(p.x,p.y,6.5*scale,score.star*.85);}
  const star=this.uv(CASTLE_STAR.u,CASTLE_STAR.v);this.star(star.x,star.y,9*scale,score.star);
 }
}
