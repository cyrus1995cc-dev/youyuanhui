import Phaser from 'phaser';
import { PARK_THEME } from './park-theme.ts';
import { advanceGait, createGait, type Gait } from '../../packages/locomotion.ts';
import {residentPoseRow} from './resident-animation.ts';
import {costumeIdleFrame,costumeRow,costumeTexture} from '../../packages/costumes.ts';
import {actorTintAt} from './park-lighting.ts';
import {endGesture,gesturePose,lightWand,type VisitorGesture} from './visitor-gestures.ts';

let reducedIdle:MediaQueryList|undefined;

export const ACTOR_FOOT = { x: 128, y: 238, frame: 256 };
const frameKeys = ['actor-elf','actor-ginger','actor-snow','actor-girl','actor-skater','actor-reindeer'];
export const residentKey = (frame:number) => frameKeys[frame] || frameKeys[0];

export function ensureContactTexture(scene:Phaser.Scene) {
  if(scene.textures.exists('ground-contact'))return;
  const t=scene.textures.createCanvas('ground-contact',128,64)!,ctx=t.getContext();
  ctx.translate(64,32);ctx.scale(1,.5);
  const g=ctx.createRadialGradient(0,0,2,0,0,62);
  g.addColorStop(0,'rgba(29,46,70,.74)');g.addColorStop(.35,'rgba(41,60,80,.43)');g.addColorStop(1,'rgba(51,72,98,0)');
  ctx.fillStyle=g;ctx.fillRect(-64,-64,128,128);t.refresh();
}
export function contactShadow(scene:Phaser.Scene,x:number,y:number,width:number,height:number,alpha=.65) {
  ensureContactTexture(scene);
  return scene.add.image(x,y,'ground-contact').setDisplaySize(width,height).setAlpha(alpha);
}

export type ActorVisual={
  view:Phaser.GameObjects.Container;
  body:Phaser.GameObjects.Image;
  accessory?:{image:Phaser.GameObjects.Image;color:number;facing:string};
  costume?:number;
  gesture?:VisitorGesture;
  wandGlow?:Phaser.GameObjects.Image;
  pendingGesture?:{action:VisitorGesture['action'];at:number};
  stride?:number;
  residentArt?:{key:string;first:number};
  footY:number;moving:boolean;phase:number;baseKey:string;facing:Gait['facing'];gait:Gait;
  idleAt:number;lastAt:number;lastX:number;lastY:number;
  lighting?:{at:number;x:number;y:number;tint:number};
};
export function updateActorLighting(actor:ActorVisual,time:number){
  if(!actor.view.visible)return;
  const previous=actor.lighting,x=actor.view.x,y=actor.view.y;
  if(previous&&time-previous.at<120)return;
  if(previous&&Math.abs(x-previous.x)+Math.abs(y-previous.y)<3){previous.at=time;return;}
  const tint=actorTintAt(x,y);
  if(!previous||previous.tint!==tint)actor.body.setTint(tint);
  actor.lighting={at:time,x,y,tint};
}
export function setActorPose(body:Phaser.GameObjects.Image,key:string,frame:number|string=0){
  if(body.texture.key!==key){
    // The same actor can move between a preview and a full-resolution sheet.
    const {displayWidth,displayHeight}=body;
    body.setTexture(key,frame).setDisplaySize(displayWidth,displayHeight);
  }else if(String(body.frame.name)!==String(frame))body.setFrame(frame);
  return body;
}
export function createGroundedActor(scene:Phaser.Scene,x:number,y:number,key:string,height=138) {
  const view=scene.add.container(x,y).setDepth(y);
  const shadow=contactShadow(scene,4,3,height*.37,height*.13,.48);
  const sole=contactShadow(scene,0,0,height*.24,height*.052,.84);
  const body=scene.add.image(0,0,key).setOrigin(ACTOR_FOOT.x/256,ACTOR_FOOT.y/256).setDisplaySize(height,height).setTint(PARK_THEME.actor);
  view.add([shadow,sole,body]);
  const visual:ActorVisual={view,body,footY:0,moving:false,phase:Math.random()*Math.PI*2,baseKey:key,facing:'front',gait:createGait(),idleAt:0,lastAt:0,lastX:x,lastY:y};
  view.setData('actor',visual);updateActorLighting(visual,0);return visual;
}
export function updateGroundedActor(actor:ActorVisual,time:number,moving:boolean,dx=0,dy=0) {
  updateActorLighting(actor,time);
  const elapsed=actor.lastAt ? (time-actor.lastAt)/1000 : 0;
  const stepX=actor.view.x-actor.lastX,stepY=actor.view.y-actor.lastY;
  actor.lastAt=time;actor.lastX=actor.view.x;actor.lastY=actor.view.y;
  // A planted idle has no vertical oscillation. Walking frames share exactly
  // the same sole baseline; do not squash/bounce the whole actor container.
  if(actor.costume!==undefined) {
    const wasMoving=actor.moving;
    advanceGait(actor.gait,moving&&elapsed<.15?stepX:0,moving&&elapsed<.15?stepY:0,elapsed);
    actor.moving=actor.gait.moving;actor.facing=actor.gait.facing;
    if(wasMoving||!actor.idleAt)actor.idleAt=time;
    const reduced=(reducedIdle??=matchMedia('(prefers-reduced-motion:reduce)')).matches;
    if (actor.moving && actor.pendingGesture) actor.pendingGesture=undefined;
    if (actor.gesture) {
      const pose = actor.moving ? null : gesturePose(actor.gesture, performance.now(), reduced);
      if (pose) {
        const sheet = actor.gesture.action === 'wave' ? 'wave' : 'gestures';
        setActorPose(actor.body, costumeTexture(actor.costume, sheet), pose.frame).setFlipX(false);
        actor.body.y = -pose.lift;
        if (actor.gesture.action === 'wand') lightWand(actor, actor.costume, pose.frame);
        return;
      }
      endGesture(actor);
    }
    const part=actor.moving?'walk':'idle';
    const index=costumeRow(actor.facing)*4 + (actor.moving ? actor.gait.frame : costumeIdleFrame(time-actor.idleAt,actor.phase,reduced));
    setActorPose(actor.body, costumeTexture(actor.costume,part), index).setFlipX(false);
  } else if(actor.residentArt) {
    // Residents stroll more slowly than the player. Their illustrated poses
    // share a foot anchor; never bob the whole cutout.
    const ratio=224/(actor.stride||100),wasMoving=actor.moving;
    advanceGait(actor.gait,moving&&elapsed<.15?stepX*ratio:0,moving&&elapsed<.15?stepY*ratio:0,elapsed);
    actor.moving=actor.gait.moving;actor.facing=actor.gait.facing;
    if(wasMoving||!actor.idleAt)actor.idleAt=time;
    const row=residentPoseRow(actor.facing),art=actor.residentArt;
    setActorPose(actor.body,art.key,art.first+row*5+(actor.moving?1+actor.gait.frame:0)).setFlipX(actor.facing==='left');
  } else {
    actor.moving=moving;
    if(Math.abs(dx)>.2)actor.body.setFlipX(dx<0);
  }
}
