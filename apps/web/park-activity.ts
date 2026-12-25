import {PARK_FONT} from './typography.ts';
import Phaser from 'phaser';
import { GAMES, WORLD_SIZE, type GameId } from '../../packages/protocol.ts';
import {setActorPose,updateActorLighting,type ActorVisual} from './grounded-actor.ts';
import { PARK_JUNCTIONS, type ParkJunction } from './park-discovery.ts';
import {wayfindingArt} from './park-wayfinding-art.ts';
import {wayfindingLayout} from './park-wayfinding-layout.ts';
import {STALL_HOSTS,stallHostPose} from './stall-hosts.ts';
import {bodyCoverage,fadeOccluder} from './sightlines.ts';

// Local scene events stay separate from player presence and online counts.
export class ParkActivity {
  host?: ActorVisual;
  hosts=new Map<GameId,{actor:ActorVisual;index:number;waveUntil:number;lastGreeting:number;wasNear:boolean}>();
  // Alias keeps the established Rongrong animation inspection available.
  get waveUntil(){return this.hosts.get('catch')?.waveUntil||0;}
  set waveUntil(value:number){const host=this.hosts.get('catch');if(host)host.waveUntil=value;}
  signs: Phaser.GameObjects.Container[]=[];
  private lastUpdate=0;
  greeting?: Phaser.GameObjects.Container; greetingAt=0;greetingHost:GameId|null=null;
  reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private scene:Phaser.Scene,press:()=>void,open:(p:ParkJunction)=>void) {
    for(const p of PARK_JUNCTIONS){
      const {children,surfaces}=wayfindingArt(scene,p),layout=wayfindingLayout(p);
      const sign=scene.add.container(p.x,p.y,children).setScale(layout.scale).setDepth(p.posted?p.y:0);
      const hit=scene.add.zone(p.x+(p.posted?layout.hitX:0),p.y+(p.posted?layout.hitY:0),p.posted?layout.hitWidth:108,p.posted?layout.hitHeight:100).setInteractive().setDepth(WORLD_SIZE+280);
      hit.on('pointerdown',(pointer:Phaser.Input.Pointer)=>{if(pointer.button===0&&pointer.downElement===scene.game.canvas)press();});
      hit.on('pointerup',(pointer:Phaser.Input.Pointer)=>{if(pointer.button===0&&!pointer.wasCanceled&&pointer.downElement===scene.game.canvas&&pointer.upElement===scene.game.canvas&&pointer.getDistance()<12)open(p);});
      sign.setData('hit',hit);sign.setData('posted',p.posted);
      sign.setData('surfaces',surfaces);
      this.signs.push(sign);
    }
  }
  registerHost(index:number,actor:ActorVisual){
    this.hosts.set(GAMES[index].id,{actor,index,waveUntil:0,lastGreeting:-20000,wasNear:false});
    if(index===0)this.host=actor;
  }
  private greet(time:number,index:number){
    const game=GAMES[index],host=STALL_HOSTS[index],text=this.scene.add.text(0,0,host.greeting.replace('，','，\n'),{fontFamily:PARK_FONT,fontSize:'16px',color:'#4c5b53',align:'center',lineSpacing:5}).setOrigin(.5);
    const w=Math.ceil(text.width)+24,h=Math.ceil(text.height)+17,paper=this.scene.add.graphics();
    paper.fillStyle(0x102b3c,.16).fillRoundedRect(-w/2+1,-h/2+3,w,h,13);
    paper.fillStyle(0xfff2d9,1).fillRoundedRect(-w/2,-h/2,w,h,13).lineStyle(1.2,0xd6bc8b,.9).strokeRoundedRect(-w/2,-h/2,w,h,13);
    paper.fillTriangle(-5,h/2-1,5,h/2-1,0,h/2+6);
    this.greeting?.destroy(true);this.greeting=this.scene.add.container(game.x,game.y-host.height-45,[paper,text]).setDepth(WORLD_SIZE+250);this.greetingAt=time;this.greetingHost=game.id;
  }
  update(time:number,player:{x:number;y:number}){
    const view=this.scene.cameras.main.worldView;
    for(const s of this.signs){
      s.setVisible(s.x>view.x-140&&s.x<view.right+140&&s.y>view.y-70&&s.y<view.bottom+180);
      (s.getData('hit') as Phaser.GameObjects.Zone).setVisible(s.visible);
      if(!s.visible||!s.getData('posted')){if(s.alpha!==1)s.setAlpha(1);continue;}
      // The sign face at the entrance overhangs to one side of the post.
      let coverage=0;
      for(const surface of s.getData('surfaces') as ReturnType<typeof wayfindingArt>['surfaces']){
        coverage=Math.max(coverage,bodyCoverage(surface.image,player,s.depth,surface));
      }
      s.setAlpha(fadeOccluder(s.alpha,1-.78*coverage,time-this.lastUpdate,this.reduced));
    }
    this.lastUpdate=time;
    let closest:{index:number;distance:number}|undefined;
    for(const host of this.hosts.values()){
      const game=GAMES[host.index],distance=Math.hypot(player.x-game.x,player.y-game.y),near=distance<360;
      if(near&&!host.wasNear&&time-host.lastGreeting>14000){
        host.lastGreeting=time;host.waveUntil=time+1600;
        if(!closest||distance<closest.distance)closest={index:host.index,distance};
      }
      host.wasNear=near;
      const visible=game.x>view.x-150&&game.x<view.right+150&&game.y>view.y-30&&game.y<view.bottom+180;
      host.actor.view.setVisible(visible);
      if(visible){updateActorLighting(host.actor,time);const pose=stallHostPose(STALL_HOSTS[host.index].key,time,host.actor.phase,host.waveUntil-time,this.reduced);setActorPose(host.actor.body,pose.key,pose.frame);}
    }
    if(closest)this.greet(time,closest.index);
    if(this.greeting){
      const age=time-this.greetingAt;
      if(age>2500||!this.hosts.get(this.greetingHost!)?.wasNear){this.greeting.destroy(true);this.greeting=undefined;this.greetingHost=null;}
      else this.greeting.setAlpha(age>2100?(2500-age)/400:1);
    }
  }
}
