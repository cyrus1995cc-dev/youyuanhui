import Phaser from 'phaser';
import {PARK_BUILDINGS} from '../../packages/park.ts';
import {playParkSound} from './park-sound.ts';
import {logicalCameraSize,logicalCameraZoom} from './render-resolution.ts';
import {CASTLE_FIREWORKS,CASTLE_FIREWORK_BOUNDS,CASTLE_FIREWORK_LAUNCH_Y,FIREWORK_CYCLE,FIREWORK_ROCKET_MS,FIREWORK_SPARKS,FIREWORK_POOL,fireworkLifetime,fireworkSpark,fireworkPlacement} from './castle-fireworks-layout.ts';

const castle=PARK_BUILDINGS.find(p=>p.id==='castle')!;

type Shell={head:Phaser.GameObjects.Image;core:Phaser.GameObjects.Image;sparks:Phaser.GameObjects.Image[]};
export class CastleFireworks{
 private last=0;private elapsed=0;private shown=false;private normalShown=false;
 private programTime:number|null=null;
 private lastScore=-1;
 suppressed=false;
 readonly trails:Phaser.GameObjects.Graphics;
 readonly shells:Shell[]=[];
 readonly bounds=CASTLE_FIREWORK_BOUNDS;
 constructor(private scene:Phaser.Scene,private reduced:boolean){
  if(!scene.textures.exists('castle-firework-spark')){
   const texture=scene.textures.createCanvas('castle-firework-spark',32,32)!,ctx=texture.getContext();
   const glow=ctx.createRadialGradient(16,16,0,16,16,16);
   glow.addColorStop(0,'rgba(255,255,255,1)');glow.addColorStop(.18,'rgba(255,255,255,1)');glow.addColorStop(.28,'rgba(255,255,255,.45)');glow.addColorStop(1,'rgba(255,255,255,0)');
   ctx.fillStyle=glow;ctx.fillRect(0,0,32,32);texture.refresh();
  }
  this.trails=scene.add.graphics().setDepth(castle.y-.6).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
  // Slots are reused across the score. More salvos never grow this pool.
  for(let i=0;i<FIREWORK_POOL;i++){
   const point=()=>scene.add.image(0,0,'castle-firework-spark').setDepth(castle.y-.5).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
   this.shells.push({head:point(),core:point(),sparks:Array.from({length:FIREWORK_SPARKS},point)});
  }
 }
 celebrate(){this.elapsed=0;return true;}
 // An absolute public score reuses every shell and spark. -1 is its quiet cue.
 setProgramTime(age:number|null){this.programTime=age===null?null:Number.isFinite(age)?age:-1;}
 private hide(){
  this.trails.clear().setVisible(false);
  for(const shell of this.shells){shell.head.setVisible(false);shell.core.setVisible(false);for(const spark of shell.sparks)spark.setVisible(false);}
 }
 update(time:number,audible=false){
  const camera=this.scene.cameras.main,view=camera.worldView,b=this.bounds;
  const visible=!this.suppressed&&(this.programTime===null||this.programTime>=0)&&camera.zoom>=.10&&view.right>b.left&&view.x<b.right&&view.bottom>b.top&&view.y<b.bottom;
  const delta=this.last?Math.max(0,Math.min(70,time-this.last)):0;this.last=time;
  if(!visible){if(this.programTime===null)this.normalShown=false;if(this.shown)this.hide();this.shown=false;this.lastScore=-1;return;}
  if(this.programTime===null){if(!this.normalShown)this.elapsed=0;this.normalShown=true;this.elapsed=(this.elapsed+delta*(this.reduced?.72:1))%FIREWORK_CYCLE;}
  const scoreTime=this.programTime===null?this.elapsed:this.programTime%FIREWORK_CYCLE;
  const last=this.lastScore;this.lastScore=scoreTime;
  this.shown=true;
  const renderScale=(this.scene as any).controller?.renderScale||1,logicalZoom=logicalCameraZoom(camera,renderScale);
  this.hide();const g=this.trails.setVisible(true),castleX=castle.x,viewportWidth=logicalCameraSize(camera,renderScale).width;
  let slot=0;
  for(const event of CASTLE_FIREWORKS){
   const age=scoreTime-event.at,life=fireworkLifetime(event);
   if(age<0||age>FIREWORK_ROCKET_MS+life)continue;
   if(slot>=this.shells.length)break;
   const shell=this.shells[slot++],{x:cx,y:cy,radius:displayRadius}=fireworkPlacement(event,viewportWidth);
   if(age<FIREWORK_ROCKET_MS){
    const t=age/FIREWORK_ROCKET_MS,ease=1-(1-t)**1.65,startX=cx+(cx<castleX?155:cx>castleX?-155:0),startY=CASTLE_FIREWORK_LAUNCH_Y;
    const point=(u:number)=>({x:Phaser.Math.Linear(startX,cx,u)+Math.sin(u*Math.PI)*18,y:Phaser.Math.Linear(startY,cy,u)});
    const p=point(ease),tail=point(Math.max(0,ease-.20));
    g.lineStyle(10,event.color,.10).lineBetween(tail.x,tail.y,p.x,p.y).lineStyle(2.8,event.color,.85).lineBetween(tail.x,tail.y,p.x,p.y);
    shell.head.setTint(0xfff2cb).setPosition(p.x,p.y).setDisplaySize(25,33).setAlpha(.95).setVisible(true);
    continue;
   }
   const burst=age-FIREWORK_ROCKET_MS;
   const beat=event.at+FIREWORK_ROCKET_MS;
   if(audible&&burst<180&&last<beat&&scoreTime>=beat){
    playParkSound('firework-burst',event.willow?.85:.62,Math.max(-.75,Math.min(.75,(cx-camera.midPoint.x)/1200)));
   }
   // A soft bloom sits behind the long filaments, rather than a white flash.
   // Spatial scale remains generous in reduced motion; density and speed fall.
   const glow=Math.sin(Math.PI*Math.min(1,burst/1600));
   shell.core.setTint(event.color).setPosition(cx,cy).setDisplaySize(displayRadius*1.6,displayRadius*1.6).setAlpha(glow*(this.reduced?.055:.10)).setVisible(burst<1600);
   const radius=displayRadius*(this.reduced?.92:1),tailLength=event.willow?1150:650;
   const segments=this.reduced?2:4;
   for(let n=0;n<FIREWORK_SPARKS;n++){
    if(this.reduced&&n%2)continue;
    const p=fireworkSpark(burst,n,radius,!!event.willow,!!event.ring);
    // Curved, fading tails follow the same ballistic path as the bright tip.
    for(let segment=0;segment<segments;segment++){
     // Leave the ignition point clear: a hundred additive tails meeting there
     // would bleach every colour into a large white core.
     const from=Math.max(80,burst-tailLength*(1-segment/segments)),to=Math.max(0,burst-tailLength*(1-(segment+1)/segments));
     if(to<=from)continue;
     const a=fireworkSpark(from,n,radius,!!event.willow,!!event.ring),z=fireworkSpark(to,n,radius,!!event.willow,!!event.ring);
     const alpha=p.alpha*(.10+.50*(segment+1)/segments)*(this.reduced?.85:1),color=n%5===0?(event.accent||event.color):event.color;
     g.lineStyle(Math.max(8,3/logicalZoom),color,alpha*.10).lineBetween(cx+a.x,cy+a.y,cx+z.x,cy+z.y).lineStyle(Math.max(2.2,.75/logicalZoom),color,alpha).lineBetween(cx+a.x,cy+a.y,cx+z.x,cy+z.y);
    }
    const size=Math.max(p.size*4,2.6/logicalZoom),shimmer=.8+.2*Math.sin(n*2.1+burst/280);
    shell.sparks[n].setTint(n%5===0?(event.accent||event.color):event.color).setPosition(cx+p.x,cy+p.y).setDisplaySize(size,size).setAlpha(p.alpha*(this.reduced?.85:shimmer)).setVisible(p.alpha>.015);
   }
  }
 }
}

