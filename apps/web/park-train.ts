import Phaser from 'phaser';
import {contactShadow} from './grounded-actor.ts';
import {PARK_THEME} from './park-theme.ts';
import {fadeOccluder,textureAlpha} from './sightlines.ts';
import {trainConsist,trainSchedule,trainArtTransform,trainPixel,trainQuad,TRAIN_HITCH_HEIGHT,type TrainCarPose,type TrainTransform} from './park-train-layout.ts';

// Invert the same shear and scale used by trainPixel. A northbound car's
// nearest coupler can be well below its centre, especially on a curve.
function carAlpha(texture:Phaser.Textures.Texture,p:TrainCarPose,t:TrainTransform,player:{x:number;y:number}){
 const dx=player.x-p.x-t.offsetX,dy=player.y-p.y-t.offsetY;
 if(Math.max(p.front.y,p.back.y)+5<=player.y+1||Math.abs(dx)>115||dy< -180||dy>140)return 1;
 let hits=0;
 for(let ox=-16;ox<=16;ox+=16){
  const x=(dx+ox)/t.scaleX,u=x/t.size+.5;
  if(u<0||u>=1)continue;
  for(let oy=-100;oy<=26;oy+=25){
   const v=(dy+oy-x*t.shear)/t.size+238/256;
   if(textureAlpha(texture,(t.frame+u)/8,v)>96&&++hits===3)return .24;
  }
 }
 return 1-.25*hits;
}

export class ParkTrain{
 cars:Phaser.GameObjects.Mesh2D[]=[];fades:Phaser.GameObjects.Mesh2D[]=[];shadows:Phaser.GameObjects.Image[]=[];links:Phaser.GameObjects.Graphics[]=[];
 steam:Phaser.GameObjects.Graphics;poses:TrainCarPose[]=[];transforms:TrainTransform[]=[];
 reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
 elapsed=0;lastTime=0;speed=0;stopped=true;steamTime=0;whistleUntil=0;
  frames=[-1,-1,-1,-1];previous=[-1,-1,-1,-1];changed=[0,0,0,0];blends=[1,1,1,1];
  private opacity=[1,1,1,1];
  // Keep the last complete pose/transform for a direction change. The old
  // frame must fade from its own geometry; re-fitting it to the new pose
  // stretches the sprite like a paper sheet at sharp bends.
  previousPoses:Array<TrainCarPose|undefined>=[undefined,undefined,undefined,undefined];
  previousTransforms:Array<TrainTransform|undefined>=[undefined,undefined,undefined,undefined];
 constructor(private scene:Phaser.Scene){
  for(let i=0;i<4;i++){
   const car=scene.add.mesh2d(0,0,i?'carriage':'train',Array(16).fill(0),[0,1,2,0,1,2,3,0],true).setSize(256,256).setOrigin(0);
   // Phaser 4.2 exposes this at runtime; Mesh2D's declaration omits its tint.
   (car as Phaser.GameObjects.Mesh2D&{tint:number}).tint=PARK_THEME.building;
   car.buildOrderedIndices(1,true);this.cars.push(car);
   const fade=scene.add.mesh2d(0,0,i?'carriage':'train',Array(16).fill(0),[0,1,2,0,1,2,3,0],true).setSize(256,256).setOrigin(0).setVisible(false);
   (fade as Phaser.GameObjects.Mesh2D&{tint:number}).tint=PARK_THEME.building;fade.buildOrderedIndices(1,true);this.fades.push(fade);
   this.shadows.push(contactShadow(scene,0,0,100,24,.5));
   if(i)this.links.push(scene.add.graphics());
  }
  this.steam=scene.add.graphics();this.update(0);
 }
  anchor(part:'chimney'|'lamp'){
  const chimney=[[.74,.34],[.69,.25],[.50,.22],[.29,.25],[.25,.34],[.31,.19],[.46,.18],[.69,.24]],lamp=[[.82,.56],[.73,.49],[.60,.47],[.22,.49],[.18,.56],[.22,.39],[.50,.46],[.76,.43]];
  const frame=this.transforms[0].frame,[u,v]=(part==='chimney'?chimney:lamp)[frame];
  const p=trainPixel(this.poses[0],this.transforms[0],u,v),old=this.previous[0],oldPose=this.previousPoses[0],oldTransform=this.previousTransforms[0];
  if(this.blends[0]<1&&old>=0&&oldPose&&oldTransform){const [ou,ov]=(part==='chimney'?chimney:lamp)[old],q=trainPixel(oldPose,oldTransform,ou,ov);return{x:q.x+(p.x-q.x)*this.blends[0],y:q.y+(p.y-q.y)*this.blends[0]};}
  return p;
 }
 whistle(){this.whistleUntil=this.elapsed+3400;}
 update(time:number,player?:{x:number;y:number}){
  const dt=this.lastTime?Math.max(0,Math.min(80,time-this.lastTime)):0;this.lastTime=time;
  // Preserve the train service and its station dwell in every motion mode.
  // Reduced motion removes steam and turn fades, rather than parking forever.
  this.elapsed+=dt;
  const schedule=trainSchedule(this.elapsed);this.speed=schedule.speed;this.stopped=schedule.stopped;
  this.setDistance(schedule.distance,player,dt);
  const head=this.cars[0];this.steam.clear().setVisible(head.visible&&!this.reduced);
  if(head.visible&&!this.reduced){
   this.steamTime+=dt;const p=this.anchor('chimney');this.steam.setDepth(head.depth+.2).setAlpha(head.alpha);
   const burst=this.elapsed<this.whistleUntil,count=burst?7:4,period=burst?1550:this.stopped?2900:2000;
   for(let i=0;i<count;i++){
    const age=(this.steamTime/period+i/count)%1;
    this.steam.fillStyle(0xf7f1ef,(1-age)**1.75*(burst?.94:this.stopped?.44:.65))
     .fillEllipse(p.x-age*(burst?39:this.stopped?8:22)+Math.sin(i*2.4)*4,p.y-age*(burst?92:this.stopped?40:60),8+age*(burst?32:22),10+age*20);
   }
  }
 }
 setDistance(distance:number,player?:{x:number;y:number},dt?:number){
  const cam=this.scene.cameras.main.worldView;
  const oldPoses=this.poses,oldTransforms=this.transforms;
  this.poses=trainConsist(distance);this.transforms=this.poses.map((p,i)=>trainArtTransform(p,i));
  this.poses.forEach((p,i)=>{
   const car=this.cars[i],visible=p.x>cam.x-190&&p.x<cam.right+190&&p.y>cam.y-40&&p.y<cam.bottom+220;
   if(this.frames[i]!==p.frame){this.previous[i]=this.frames[i];this.previousPoses[i]=oldPoses[i];this.previousTransforms[i]=oldTransforms[i];this.frames[i]=p.frame;this.changed[i]=this.scene.time.now;}
   const blend=this.reduced||this.previous[i]<0?1:Math.min(1,Math.max(0,(this.scene.time.now-this.changed[i])/160));this.blends[i]=blend;
   car.vertices=trainQuad(p,this.transforms[i]);car.setPosition(p.x,p.y).setFrame(p.frame).setDepth(Math.max(p.front.y,p.back.y)+5).setVisible(visible);
   const fade=this.fades[i];fade.setVisible(visible&&blend<1);
   const oldPose=this.previousPoses[i],oldTransform=this.previousTransforms[i];
   let target=player&&visible?carAlpha(car.texture,p,this.transforms[i],player):1;
   if(player&&fade.visible&&oldPose&&oldTransform)target=Math.min(target,carAlpha(car.texture,oldPose,oldTransform,player));
   const opacity=this.opacity[i]=fadeOccluder(this.opacity[i],target,dt??0,dt===undefined||this.reduced||!visible);
   car.setAlpha(opacity*blend);
   if(fade.visible&&oldPose&&oldTransform){fade.vertices=trainQuad(oldPose,oldTransform);fade.setPosition(oldPose.x,oldPose.y).setDepth(Math.max(oldPose.front.y,oldPose.back.y)+5-.01).setAlpha(opacity*(1-blend));}
   this.shadows[i].setPosition(p.x,p.y+3).setRotation(0).setDisplaySize(55+Math.abs(Math.cos(p.angle))*65,19+Math.abs(Math.sin(p.angle))*16).setDepth(Math.max(p.front.y,p.back.y)-2).setVisible(visible).setAlpha(.5*opacity);
   if(i){
    const front=this.poses[i-1].back,back=p.front,g=this.links[i-1];
    g.clear().setVisible(visible||this.cars[i-1].visible).setDepth(Math.max(front.y,back.y)+1).setAlpha(opacity);
    if(g.visible)g.lineStyle(5,0x4c4038,1).lineBetween(front.x,front.y-TRAIN_HITCH_HEIGHT,back.x,back.y-TRAIN_HITCH_HEIGHT).lineStyle(1.6,0xc29a58,.9).lineBetween(front.x,front.y-TRAIN_HITCH_HEIGHT-1,back.x,back.y-TRAIN_HITCH_HEIGHT-1);
   }
  });
 }
}
