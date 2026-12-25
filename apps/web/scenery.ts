import {ACTIVE_RESIDENT_IDS,residentArt} from './resident-roster.ts';
import {residentPurpose,type ResidentPurpose} from './resident-purpose.ts';
import {RESIDENT_MOMENTS} from './resident-moments.ts';
import Phaser from 'phaser';
import { WORLD_SIZE, seeded } from '../../packages/protocol.ts';
import { walkable } from '../../packages/navigation.ts';
import { RIDES, ROAD_LINES, KIOSK_SITES, LANDMARKS } from '../../packages/park.ts';
import { createGroundedActor,residentKey,setActorPose,updateGroundedActor,updateActorLighting,type ActorVisual } from './grounded-actor.ts';
import {COCOA_REST} from './park-secrets.ts';
import {residentIdentity,residentGround,residentTransitSegment as residentSegment,type ResidentIdentity,type ResidentKind,type Point} from './residents.ts';
import {residentWalkStep,type ResidentBlocker} from './resident-motion.ts';
import {ResidentRoutePlanner} from './resident-route-planner.ts';
import {onSceneDispose} from './scene-lifetime.ts';
import type {ResidentStoryWorld} from './resident-story-world.ts';
import {residentHomes,residentSeed} from './resident-distribution.ts';
import {ICE_SKATER_COUNT,iceSkaterPose} from './ice-skating.ts';
import {stageBandFrame} from '../../packages/stage-performance.ts';
import {bandFrame,BAND_KINDS,BAND_STAGE_Y} from './park-renewal-layout.ts';
import {residentLifePose} from './park-life-layout.ts';
import {logicalCameraSize,logicalCameraZoom} from './render-resolution.ts';
import {fadeOccluder} from './sightlines.ts';

// The painted figures reach up to 143 pixels above the sole in a 160px frame.
const RESIDENT_TOP=.90;
const RESIDENT_DISPLAY_SCALE=.94;
type Resident = { view: Phaser.GameObjects.Container; actor:ActorVisual; phase: number; skating: boolean;skateIndex:number;skateTime:number; stage: boolean;bandIndex:number; person:ResidentIdentity|null;home:Point;stops:Point[]|null;target:Point|null;wait:number;stop:number;held:boolean;lastSim:number;progressAt:number;bestDistance:number;replans:number;distance:number;purpose:ResidentPurpose|null;gestureUntil:number;gestureElapsed:number };
// Local decorative residents. Server counts and shared player state are separate.
export class CarnivalScenery {
  planner=new ResidentRoutePlanner();
  story?:Pick<ResidentStoryWorld,'purpose'|'moment'>;
  residents: Resident[] = []; lastCull = 0;
  lastTime=0;selected:Resident|null=null;badge:Phaser.GameObjects.Container;badgeId='';
  // Once a resident has been greeted, the nearby invitation should stay
  // quiet for the rest of this play session. The resident remains clickable
  // through the world hit test, so players can still reopen the conversation.
  private greeted = new Set<string>();
  lastPlan=-1000;planCursor=0;
  momentAt=-20000;momentHistory=new Map<string,number>();
  groundFocus:Phaser.GameObjects.Graphics;cueDots:Phaser.GameObjects.Arc[]=[];cueAt=0;
  iceMarks:Phaser.GameObjects.Graphics;
  stageAge=-1;
  bandTime=0;bandLast=0;bandLights:Phaser.GameObjects.Graphics;
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private scene: Phaser.Scene,private onMoment?:(line:string)=>void,private employee='') {
    onSceneDispose(scene,()=>this.planner.destroy());
    const random = seeded(901204);
    const add = (x: number, y: number, frame: number, skating = false, stage = false,id?:string) => {
      if (!skating && !stage && !walkable(x, y)) return;
      if(!stage&&!skating&&KIOSK_SITES.some(s=>Math.hypot(x-s.npc.x,y-s.npc.y)<140||Math.hypot(x-s.arrival.x,y-s.arrival.y)<105))return;
      if(!stage&&!skating&&LANDMARKS.some(p=>Math.hypot(x-p.x,y-p.y)<95))return;
      if(!stage&&!skating&&Math.abs(x-COCOA_REST.bench.x)<125&&Math.abs(y-COCOA_REST.bench.y)<110)return;
      if(!stage&&!skating&&!residentGround({x,y}))return;
      const kind=residentKey(frame).replace('actor-','') as ResidentKind;
      const person=id?residentIdentity(kind,Number(id.split('-')[1])):null,art=id?residentArt(id):undefined;
      if(id&&this.employee){try{if(sessionStorage.getItem(`carnival-met:${this.employee}:${id}`))this.greeted.add(id);}catch{/* Private browsing keeps this in memory only. */}}
      const residentSize=art?Math.round(art.size*RESIDENT_DISPLAY_SCALE):132;
      const bandIndex=stage?this.residents.filter(r=>r.stage).length:-1;
      const texture=skating?`ice-skating-${kind}`:stage?'band-'+BAND_KINDS[bandIndex]:art!.key;
      const actor=createGroundedActor(scene,x,y,texture,skating?122:residentSize),view=actor.view;
      if(art){
        actor.residentArt=art;actor.stride=kind==='ginger'?86:kind==='skater'?112:100;
        setActorPose(actor.body,art.key,art.first).setDisplaySize(residentSize,residentSize);
      }
      const skateIndex=skating?this.residents.filter(r=>r.skating).length:-1;
      if(skating){const pose=iceSkaterPose(0,skateIndex,this.reduced);view.setPosition(pose.x,pose.y);actor.lastX=pose.x;actor.lastY=pose.y;actor.body.setFrame(pose.frame).setDisplaySize(122,122).setFlipX(pose.flip);}
      if(stage)actor.body.setFrame(1).setDisplaySize(144,144);
      this.residents.push({view,actor,purpose:null,gestureUntil:0,gestureElapsed:0,phase:random()*Math.PI*2,skating,skateIndex,skateTime:0,stage,bandIndex,person,home:{x,y},stops:null,target:null,wait:random()*2200,stop:0,held:false,lastSim:0,progressAt:0,bestDistance:Infinity,replans:0,distance:0});
    };
    // Place visitors on the painted paving. Generic offsets around each stall
    // put feet in flowerbeds and directly on the auto-walk arrival point.
    const pool:{x:number;y:number}[]=[];
    for(const road of ROAD_LINES)for(let i=1;i<road.points.length;i++){
      const [ax,ay]=road.points[i-1],[bx,by]=road.points[i],n=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/80));
      for(let j=0;j<=n;j++){const p={x:ax+(bx-ax)*j/n,y:ay+(by-ay)*j/n};if(residentGround(p))pool.push(p);}
    }
    const frames:Record<string,number>={elf:0,ginger:1,girl:3,skater:4,reindeer:5};
    for(const [ordinal,id] of ACTIVE_RESIDENT_IDS.entries()){
      const kind=id.split('-')[0];let placed=false;
      for(let j=0;j<pool.length;j++){
        const p=pool[(ordinal*29+j)%pool.length];
        if(this.residents.some(r=>Math.hypot(r.view.x-p.x,r.view.y-p.y)<70))continue;
        const before=this.residents.length;add(p.x,p.y,frames[kind],false,false,id);
        if(this.residents.length>before){placed=true;break;}
      }
      if(!placed)throw new Error('No paved resident placement for '+id);
    }
    for(const [dx,frame] of [[-100,0],[0,1],[100,5]]) add(RIDES.stage.x+dx,BAND_STAGE_Y,frame,false,true);
    this.bandLights=scene.add.graphics().setDepth(RIDES.stage.y+.5);
    for(const dx of [-100,0,100])this.bandLights.fillStyle(0xffd697,.10).fillEllipse(RIDES.stage.x+dx,BAND_STAGE_Y-2,92,30).fillStyle(0xffe0a4,.12).fillEllipse(RIDES.stage.x+dx,BAND_STAGE_Y-2,56,14);
    for(let i=0;i<ICE_SKATER_COUNT;i++)add(RIDES.lake.x,RIDES.lake.y,i%2?4:3,true);
    this.iceMarks=scene.add.graphics().setDepth(RIDES.lake.y-RIDES.lake.ry-1);
    // Assign homes after identities are created so names, relationships and
    // stories remain stable. Street coverage no longer depends on stall order.
    const homes=residentHomes(this.residents.flatMap(r=>r.person?[r.person.id]:[]));
    for(const r of this.residents)if(r.person){
      const home=homes.get(r.person.id)!;
      r.home=home;r.view.setPosition(home.x,home.y).setDepth(home.y);
      r.actor.lastX=home.x;r.actor.lastY=home.y;
      r.wait=800+residentSeed(r.person.id)%6800;
    }
    this.groundFocus=scene.add.graphics().fillStyle(0xd8b66e,.07).fillEllipse(0,2,82,25)
      .lineStyle(1.6,0xdcc18b,.65).strokeEllipse(0,2,82,25)
      .lineStyle(1,0xfff3cb,.2).strokeEllipse(0,2,94,33).setVisible(false);
    // A compact, camera-scaled speech cue; the invitation card supplies the
    // name and longer copy. The tail points to the resident, never their feet.
    const bubble=scene.add.graphics()
      .fillStyle(0x142c3d,.2).fillRoundedRect(-17,-14,34,24,10)
      .fillStyle(0xfff5df,1).fillRoundedRect(-17,-16,34,23,10)
      .lineStyle(1.1,0xc9ae79,1).strokeRoundedRect(-17,-16,34,23,10)
      .fillStyle(0xfff5df,1).fillTriangle(-4,5,3,5,-2,11)
      .lineStyle(1.1,0xc9ae79,1).lineBetween(-4,7,-2,11).lineBetween(-2,11,3,7);
    this.cueDots=[-6.5,0,6.5].map(x=>scene.add.circle(x,-4,1.8,0x65715c));
    this.badge=scene.add.container(0,0,[bubble,...this.cueDots]).setName('resident-talk-cue').setVisible(false);
    if (!this.reduced) {
      const dot = scene.make.graphics({ x: 0, y: 0 }); dot.fillStyle(0xfffdf6).fillCircle(4, 4, 3).generateTexture('snow-speck', 8, 8); dot.destroy();
      scene.add.particles(0, 0, 'snow-speck', { x: { min: -50, max: 480 }, y: -20, lifespan: 15000, speedY: { min: 24, max: 42 }, speedX: { min: -8, max: 5 }, frequency: 260, scale: { min: .3, max: .7 }, alpha: { start: .65, end: 0 }, maxParticles: 58 }).setScrollFactor(0).setDepth(WORLD_SIZE + 100);
    }
  }
  get(id:string){return this.residents.find(r=>r.person?.id===id);}
  greetedResident(id:string){
    if(!id)return;
    this.greeted.add(id);
    if(this.badgeId===id){
      this.badgeId='';
      this.badge.setVisible(false);
      this.groundFocus.setVisible(false);
    }
  }
  cueContains(p:Point){const b=this.badge;return b.visible&&Math.abs((p.x-b.x)/b.scaleX)<20&&(p.y-b.y)/b.scaleY>-19&&(p.y-b.y)/b.scaleY<14;}
  nearest(p:Point){
    const distance=(r:Resident)=>Math.hypot(r.view.x-p.x,r.view.y-p.y);
    const nearest=this.residents.filter(r=>r.person&&!this.greeted.has(r.person.id)&&r.view.visible&&distance(r)<185).sort((a,b)=>distance(a)-distance(b))[0];
    const previous=this.get(this.badgeId);
    // Retain one target at a road edge instead of alternating between two
    // neighbours every 200ms. Leave beyond 225; enter within 185 world units.
    if(previous?.person&&!this.greeted.has(previous.person.id)&&previous.view.visible&&distance(previous)<225&&(!nearest||distance(previous)<distance(nearest)+45))return previous;
    return nearest||null;
  }
  hit(p:Point){
    return this.residents.filter(r=>r.person&&r.view.visible&&
      Math.abs(p.x-r.view.x)<r.actor.body.displayWidth*.39&&
      p.y>r.view.y-r.actor.body.displayHeight*RESIDENT_TOP&&p.y<r.view.y+12)
      .sort((a,b)=>b.view.depth-a.view.depth)[0]||null;
  }
  hold(id:string){this.release();const r=this.get(id);if(!r?.person)return null;r.held=true;updateGroundedActor(r.actor,this.scene.time.now,false);this.selected=r;this.badge.setVisible(false);this.groundFocus.setVisible(false);return r;}
  release(){if(this.selected){this.selected.held=false;this.selected.wait=1000;this.selected.progressAt=this.lastTime;this.selected.bestDistance=Infinity;}this.selected=null;}
  face(r:Resident,p:Point){const dx=p.x-r.view.x,dy=p.y-r.view.y;r.actor.gait.facing=Math.abs(dx)>Math.abs(dy)*1.2?(dx<0?'left':'right'):(dy<0?'back':'front');r.actor.gait.pending=r.actor.gait.facing;updateGroundedActor(r.actor,this.scene.time.now,false);}
  mark(id:string|null){if((id||'')!==this.badgeId)this.cueAt=this.lastTime;this.badgeId=id||'';if(!id){this.badge.setVisible(false);this.groundFocus.setVisible(false);}}
  update(time: number, occupied: {x:number;y:number}[] = [],paused=false) {
    const cam = this.scene.cameras.main.worldView, cull = time - this.lastCull > 180;this.lastTime=time;
    const bandVisible=cam.x<RIDES.stage.x+300&&cam.right>RIDES.stage.x-300&&cam.y<RIDES.stage.y+30&&cam.bottom>RIDES.stage.y-400;
    const bandDt=this.bandLast?Math.min(60,time-this.bandLast):0;this.bandLast=time;
    if(bandVisible&&!paused&&!this.reduced)this.bandTime+=bandDt;
    this.bandLights.setVisible(bandVisible);
    if(!paused&&!this.planner.busy&&time-this.lastPlan>=140){
      for(let i=0;i<this.residents.length;i++){
        const actor=this.residents[this.planCursor++%this.residents.length];
        if(!actor.person||actor.held||actor.wait>0||actor.stops||actor.target)continue;
        const from={x:actor.view.x,y:actor.view.y},avoid=actor.replans?occupied.filter(q=>Math.hypot(q.x-from.x,q.y-from.y)<220):[];
        const neighbors=this.residents.filter(r=>r.person&&r!==actor).map(r=>({id:r.person!.id,x:r.view.x,y:r.view.y,home:r.home,destination:r.stops?.at(-1)||r.target||undefined}));
        actor.purpose=this.story?.purpose(actor.person,from,actor.stop,neighbors)??residentPurpose(actor.person,from,actor.stop,neighbors);
        this.lastPlan=time;
        this.planner.plan([from,actor.home,actor.phase,actor.stop++,avoid,actor.purpose,neighbors],path=>{
          if(actor.held||actor.target||actor.stops||Math.hypot(actor.view.x-from.x,actor.view.y-from.y)>4)return;
          actor.stops=path.length?path:null;actor.progressAt=this.lastTime;actor.bestDistance=Infinity;
          if(!path.length)actor.wait=3000;
        });
        break;
      }
    }
    this.iceMarks.clear();
    for (const actor of this.residents) {
      if (cull) actor.view.setVisible(actor.view.x > cam.x - 160 && actor.view.x < cam.right + 160 && actor.view.y > cam.y - 160 && actor.view.y < cam.bottom + 160);
      // Offscreen residents continue their trip at the culling tick. Only their
      // pose updates sleep, so walking out of view never freezes the street.
      if(!actor.view.visible&&!cull){actor.actor.lastAt=0;continue;}
      const dt=Math.min(actor.view.visible?60:250,actor.lastSim?time-actor.lastSim:0);actor.lastSim=time;
      if(actor.person){
        let moved=false;
        if(actor.held){if(occupied[0])this.face(actor,occupied[0]);}
        // Reduced motion disables decorative effects, not an interactive
        // resident's ability to walk around the park and meet the player.
        else if(!paused){
          actor.wait-=dt;
          if(actor.wait<=0&&(actor.target||actor.stops?.length)){
            if(!actor.target){actor.target=actor.stops!.shift()!;actor.progressAt=time;actor.bestDistance=Infinity;}
            const d=Math.hypot(actor.target.x-actor.view.x,actor.target.y-actor.view.y),step=Math.min(d,actor.person.speed*dt/1000);
            const from={x:actor.view.x,y:actor.view.y},blockers:ResidentBlocker[]=[];
            for(const q of occupied)if(Math.hypot(q.x-from.x,q.y-from.y)<70)blockers.push({...q,radius:44});
            for(const q of this.residents)if(q!==actor&&!q.skating&&Math.hypot(q.view.x-from.x,q.view.y-from.y)<70)blockers.push({x:q.view.x,y:q.view.y,radius:47});
            const p=residentWalkStep(from,actor.target,step,blockers,residentSegment);
            if(p){actor.view.setPosition(p.x,p.y);moved=true;actor.distance+=Math.hypot(p.x-from.x,p.y-from.y);}
            if(d<5){actor.target=null;actor.progressAt=time;actor.bestDistance=Infinity;if(!actor.stops?.length){actor.stops=null;actor.wait=actor.person.pause*.65;
              const goal=actor.purpose;
              if(goal&&Math.hypot(goal.x-actor.view.x,goal.y-actor.view.y)<260){
                actor.wait=Math.max(actor.wait,4600);actor.gestureUntil=time+actor.wait;actor.gestureElapsed=0;
                if(goal.kind==='cocoa'&&actor.person.kind==='girl'){actor.actor.gait.facing=actor.actor.gait.pending='front';}
                if(goal.kind==='view'&&actor.person.kind==='reindeer'){actor.actor.gait.facing=actor.actor.gait.pending=actor.view.x>actor.home.x?'left':'right';}
                if(goal.kind==='music'&&Math.hypot(goal.x-actor.view.x,goal.y-actor.view.y)<150){actor.wait=6500+residentSeed(actor.person.id)%3000;actor.gestureUntil=time+actor.wait;this.face(actor,RIDES.stage);}
                const friend=goal.friend?this.get(goal.friend):null;
                if(friend&&!friend.held&&Math.hypot(friend.view.x-actor.view.x,friend.view.y-actor.view.y)<170){
                  this.face(actor,friend.view);this.face(friend,actor.view);friend.wait=Math.max(friend.wait,3000);friend.gestureUntil=time+3000;friend.gestureElapsed=0;friend.purpose={x:actor.view.x,y:actor.view.y,kind:'friend',friend:actor.person.id};friend.progressAt=time;friend.bestDistance=Infinity;
                  const moment=this.story?.moment(actor.person.id,friend.person?.id||'')??RESIDENT_MOMENTS.find(m=>m.a===actor.person!.id&&m.b===friend.person?.id||m.b===actor.person!.id&&m.a===friend.person?.id);
                  const key=moment?.a+':'+moment?.b,viewer=occupied[0];
                  if(moment&&viewer&&Math.hypot(viewer.x-actor.view.x,viewer.y-actor.view.y)<450&&time-this.momentAt>16000&&time-(this.momentHistory.get(key)||-120000)>120000){this.momentAt=time;this.momentHistory.set(key,time);this.onMoment?.(moment.line);}
                }
              }}}
            else if(d<actor.bestDistance-8){actor.bestDistance=d;actor.progressAt=time;}
            else if(time-actor.progressAt>2000){actor.target=null;actor.stops=null;actor.wait=250;actor.progressAt=time;actor.replans++;}
          }
        }
        if(paused)actor.actor.idleAt=time;
        if(actor.view.visible)updateGroundedActor(actor.actor,time,moved);else actor.actor.lastAt=0;
      }
      else if (actor.skating) {
        // Skating remains a living part of the park under reduced motion.
        // Slow the lap and stroke together; omit the decorative blade trails.
        if(!paused)actor.skateTime+=dt;
        const pose=iceSkaterPose(actor.skateTime,actor.skateIndex,this.reduced),visual=actor.actor;
        actor.view.setPosition(pose.x,pose.y);
        // Soften the resident as they pass directly behind the visitor.
        const viewer=occupied[0];
        const overlap=viewer?Math.min(1,(78-Math.abs(viewer.x-pose.x))/56,(98-Math.abs(viewer.y-pose.y))/52):0;
        const target=1-.8*Math.max(0,overlap);
        if(actor.view.alpha!==target)actor.view.setAlpha(fadeOccluder(actor.view.alpha,target,dt,this.reduced||paused));
        setActorPose(visual.body,visual.baseKey,pose.frame);
        visual.body.setFlipX(pose.flip);
        visual.facing=pose.facing;visual.moving=!paused;visual.lastX=pose.x;visual.lastY=pose.y;visual.lastAt=time;
        if(actor.view.visible&&!this.reduced){
          // Short blade traces share one graphics object, below all skaters.
          // No particle allocations or networking are needed for the rink.
          for(let n=1;n<=4;n++){
            const a=iceSkaterPose(Math.max(0,actor.skateTime-n*95),actor.skateIndex),b=iceSkaterPose(Math.max(0,actor.skateTime-(n-1)*95),actor.skateIndex);
            this.iceMarks.lineStyle(1.2,0xd6edf1,(5-n)*.045).lineBetween(a.x,a.y+1,b.x,b.y+1);
          }
        }
      }
      else if(actor.stage){
        const frame=this.stageAge>=0?stageBandFrame(this.stageAge,actor.bandIndex,this.reduced):bandFrame(this.bandTime,actor.bandIndex,this.reduced);
        if(Number(actor.actor.body.frame.name)!==frame)actor.actor.body.setFrame(frame);
        actor.actor.moving=false;
      }
      else updateGroundedActor(actor.actor,time,false);
      const posing=!!actor.person&&!actor.held&&actor.wait>0&&time<actor.gestureUntil&&actor.view.visible;
      let lean=0;
      if(posing&&!paused){
        // Resolve a settled activity facing after locomotion. The last walking
        // step must not immediately overwrite a drink or audience turn.
        const purpose=actor.purpose;
        if(actor.gestureElapsed<350){
          if(purpose?.kind==='music')this.face(actor,RIDES.stage);
          if(purpose?.kind==='friend'&&purpose.friend){const friend=this.get(purpose.friend);if(friend&&Math.hypot(friend.view.x-actor.view.x,friend.view.y-actor.view.y)<225)this.face(actor,friend.view);}
          const facing=purpose?.kind==='cocoa'&&actor.person!.kind==='girl'?'front':purpose?.kind==='view'&&actor.person!.kind==='reindeer'?(actor.view.x>actor.home.x?'left':'right'):null;
          if(facing){actor.actor.gait.facing=actor.actor.gait.pending=facing;updateGroundedActor(actor.actor,time,false);}
        }
        actor.gestureElapsed+=dt;
        const pose=residentLifePose(actor.person!.kind,actor.purpose?.kind,actor.actor.facing,actor.gestureElapsed,this.reduced);
        if(pose&&!this.reduced)lean=Math.sin(actor.gestureElapsed/230)*.025;
      }
      actor.actor.body.setRotation(lean);
      updateActorLighting(actor.actor,time);
      const depth=actor.stage?RIDES.stage.y+1:actor.view.y;if(actor.view.depth!==depth)actor.view.setDepth(depth);
    }
    const marked=this.get(this.badgeId),camera=this.scene.cameras.main,renderScale=(this.scene as any).controller?.renderScale||1,logical=logicalCameraSize(camera,renderScale),z=logicalCameraZoom(camera,renderScale);
    const age=Math.max(0,time-this.cueAt),enter=this.reduced?1:Math.min(1,age/180),ease=1-(1-enter)**3;
    const cueY=marked?marked.view.y-marked.actor.body.displayHeight*RESIDENT_TOP-15/z:0;
    const screenY=(cueY-camera.worldView.y)*z;
    // Keep the HUD action available when a cue would cover the visitor or nameplate.
    const player=occupied[0];
    const coversPlayer=marked&&player&&Math.abs(marked.view.x-player.x)<52+17/z&&cueY>player.y-125-14/z&&cueY<player.y+40+14/z;
    const visible=!!marked?.person&&!coversPlayer&&!this.greeted.has(marked.person.id)&&marked.view.visible&&!this.selected&&screenY>90&&screenY<logical.height-110;
    this.badge.setVisible(visible).setAlpha(ease).setScale((.86+.14*ease)/z);
    this.groundFocus.setVisible(visible);
    if(marked){
      this.badge.setPosition(marked.view.x,cueY+(1-ease)*6/z);
      if(this.badge.depth!==WORLD_SIZE+220)this.badge.setDepth(WORLD_SIZE+220);
      this.groundFocus.setPosition(marked.view.x,marked.view.y);
      if(this.groundFocus.depth!==marked.view.y-.5)this.groundFocus.setDepth(marked.view.y-.5);
      for(const [i,dot]of this.cueDots.entries())dot.setAlpha(this.reduced?1:.7+.3*Math.max(0,Math.sin(time/480-i*.8)));
    }
    if (cull) this.lastCull = time;
  }
}
