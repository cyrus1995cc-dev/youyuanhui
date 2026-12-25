import Phaser from 'phaser';
import type {ParkEnvironment,Placed} from './park-environment.ts';
import {COCOA_REST,secretSpot,type Wish} from './park-secrets.ts';
import {activeCostume, costumeTexture} from './costumes.ts';
import {setActorPose} from './grounded-actor.ts';
import {playParkSound,setParkPerformance} from './park-sound.ts';
import {ENTRY_COCOA_CART,SNOWMEN} from '../../packages/park.ts';
import {CASTLE_STAR,CASTLE_LAMPS,CASTLE_FINIALS,TREE_STAR} from './park-architecture-art.ts';
import {onSceneDispose} from './scene-lifetime.ts';
import {CastleIllumination} from './park-light-art.ts';
import {TreeWishEffect,TREE_WISH_DURATION} from './tree-wish-effect.ts';
import {CASTLE_SHOW_DURATION} from './castle-light-show.ts';

import {StageShowEffect} from './stage-show-effect.ts';
import {STAGE_SHOW_DURATION,stageHit} from '../../packages/stage-performance.ts';

type Effect={id:string;at:number;duration:number;view:Phaser.GameObjects.Graphics};
// One shared drawing surface per active discovery, at most two strong effects.
// No timers, network particles or player-specific copies of scene textures.
export class ParkSecrets {
  effects:Effect[]=[];cooldowns=new Map<string,number>();
  reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  stageAt:number|null=null;private stageShow:StageShowEffect;
  sitting=false;wish:Wish='快乐';
  private seatedAt = 0;
  gift:Phaser.GameObjects.Image;lid:Phaser.GameObjects.Image;
  seated:Phaser.GameObjects.Image;steam:Phaser.GameObjects.Graphics;castleHint:Phaser.GameObjects.Graphics;
  wishGreeting:Phaser.GameObjects.Text;private wishCeremony:TreeWishEffect;
  private snowman:Placed;private cart:Placed;private giftHint:Phaser.GameObjects.Graphics;
  private giftAnchor:{x:number;y:number};
  private pool:Phaser.GameObjects.Graphics[]=[];
  private illumination:CastleIllumination;
  constructor(private scene:Phaser.Scene,private park:ParkEnvironment,private onStage?:(active:boolean)=>void,private onFinish?:(id:string)=>void){
    this.stageShow=new StageShowEffect(scene,this.object('stage'));
    const cart=this.cart=this.object('cart',ENTRY_COCOA_CART.x),p=this.uv(cart,.76,.62);
    this.giftAnchor=p;this.snowman=this.object('snowman',SNOWMEN.entry.x);
    this.giftHint=scene.add.graphics().setPosition(p.x,p.y-47).setDepth(cart.y+.5)
      .fillStyle(0xf6c46a,.24).fillCircle(0,0,15).fillStyle(0xfff2b4,.95).fillTriangle(0,-9,6,0,0,9).fillTriangle(0,-9,-6,0,0,9);
    // The existing illustrated gift is sliced at its lid seam, so the ribbon
    // and cover move independently while the box remains on the counter.
    this.gift=scene.add.image(p.x,p.y,'gifts').setOrigin(.5,1).setDisplaySize(58,58).setCrop(0,148,256,108).setDepth(cart.y+.3);
    // The assembled box extends past the art of the cart. Include its full
    // silhouette in the cart check so both halves yield together.
    cart.attachment=this.gift;
    this.lid=scene.add.image(p.x,p.y,'gifts').setOrigin(.5,1).setDisplaySize(58,58).setCrop(0,0,256,148).setDepth(cart.y+.4);
    this.castleHint=scene.add.graphics().setDepth(this.object('castle').y+.4);
    this.illumination=new CastleIllumination(scene,this.object('castle'),this.object('castle').y+.8);
    this.wishCeremony=new TreeWishEffect(scene,this.object('tree'));
    this.wishGreeting=this.wishCeremony.greeting;
    const bench=this.cocoaBench(),actor=COCOA_REST.actor;
    const size = actor.height * 256 / 196;
    this.seated = scene.add.image(bench.x, bench.y + actor.footOffset, costumeTexture(activeCostume(), 'cocoa'), 0)
      .setOrigin(.5, 238 / 256).setDisplaySize(size, size).setDepth(bench.y + 1).setVisible(false);
    this.steam=scene.add.graphics().setDepth(bench.y+2).setVisible(false);
    onSceneDispose(scene,()=>{this.stopStage();this.effects=[];this.pool=[];});
  }
  object(key:string,x?:number){return this.park.objects.find(o=>o.image.texture.key===key&&(x===undefined||Math.abs(o.image.x-x)<5))!;}
  private cocoaBench(){return this.object('bench',COCOA_REST.bench.x);}
  uv(o:Placed,u:number,v:number){return{x:o.x+(u-.5)*o.width,y:o.top+(o.bottom-o.top)*v};}
  anchor(id:string){
    if(id==='train'){
      return this.park.rides.trainAnchor('chimney');
    }
    if(id==='stage')return this.uv(this.object('stage'),.5,.6);
    if(id==='gift')return{x:this.gift.x,y:this.gift.y-39};
    if(id==='castle')return this.uv(this.object('castle'),CASTLE_STAR.u,CASTLE_STAR.v);
    if(id==='wish')return this.uv(this.object('tree'),TREE_STAR.u,TREE_STAR.v);
    if(id==='cocoa')return this.uv(this.cocoaBench(),.5,.64);
    return this.uv(this.snowman,.51,.30);
  }
  hit(point:{x:number;y:number}){
    const car=this.park.rides.train[0],near=(x:number,y:number)=>Math.hypot(point.x-x,point.y-y)<105;
    if(car.visible&&near(car.x,car.y-45))return'train';
    if(stageHit(point,this.object('stage')))return 'stage';
    for(const id of ['gift','snow-entry','wish','castle','cocoa'] as const){
      const a=id==='snow-entry'?this.uv(this.snowman,.50,.56):this.anchor(id),radius=id==='castle'?52:id==='cocoa'?82:id==='wish'?50:id==='gift'?67:56;
      if(Math.hypot(a.x-point.x,a.y-point.y)<radius)return id;
    }
    return null;
  }
  remaining(id:string){return Math.max(0,(this.cooldowns.get(id)||0)-performance.now());}
  private retryWhistleUntil=0;
  whistleTrain(automatic=false){
    if(this.remaining('train')>0)return false;
    // Allow another tap once the two calls have finished.
    if(!automatic)this.cooldowns.set('train',performance.now()+1200);
    const train=this.park.rides.railway;
    train.whistle();
    const played=playParkSound('train',.9);
    this.retryWhistleUntil=automatic&&!played?performance.now()+(train.whistleUntil-train.elapsed):0;
    return true;
  }
  retryWhistle(){
    if(!this.retryWhistleUntil)return;
    // A restored session can see the train before the first user gesture.
    // Retry only its audio during the same visible puff of steam.
    const train=this.park.rides.railway;
    if(performance.now()>=this.retryWhistleUntil||train.elapsed>=train.whistleUntil||playParkSound('train',.9))this.retryWhistleUntil=0;
  }
  play(id:string,wish?:Wish){
    if(this.remaining(id)>0)return false;
    if(id==='stage'){this.stageAt=performance.now();this.cooldowns.set(id,this.stageAt+STAGE_SHOW_DURATION+3000);setParkPerformance(true);this.onStage?.(true);return true;}
    if(id==='cocoa'){
      this.sitting = true;
      this.seatedAt = performance.now();
      playParkSound('cocoa', .9);
      return true;
    }
    if(wish)this.wish=wish;
    const at=performance.now(),duration=id==='castle'?CASTLE_SHOW_DURATION:id==='wish'?TREE_WISH_DURATION:id==='gift'?2600:3000;
    this.cooldowns.set(id,at+(id==='castle'?CASTLE_SHOW_DURATION+3000:id==='snow-entry'||id==='gift'?duration:15000));
    if(this.effects.length>=2)this.finish(this.effects[0]);
    const view=this.pool.pop()||this.scene.add.graphics();
    this.effects.push({id,at,duration,view});
    if(id==='gift')playParkSound('gift-open',.85);
    if(id==='wish')playParkSound('wish-sparkler',.95);
    if(id==='snow-entry')playParkSound('chimes',.42);
    if(id==='castle'){this.park.fireworks.celebrate();this.park.lightShow.celebrate(at);}
    return true;
  }
  get stageAge(){return this.stageAt===null?-1:performance.now()-this.stageAt;}
  stopStage(){
    if(this.stageAt===null)return;
    // If a panel or background switch interrupted the track, the player
    // can start it again immediately instead of waiting out the whole song.
    if(this.stageAge<STAGE_SHOW_DURATION)this.cooldowns.delete('stage');
    this.stageAt=null;
    this.stageShow.hide();
    setParkPerformance(false);
    this.onStage?.(false);
  }
  stand(){this.sitting=false;this.seated.setVisible(false);this.steam.setVisible(false);}
  private finish(e:Effect){e.view.clear().setVisible(false);this.pool.push(e.view);this.effects.splice(this.effects.indexOf(e),1);this.onFinish?.(e.id);}
  private star(g:Phaser.GameObjects.Graphics,x:number,y:number,r:number,alpha=1){
    g.fillStyle(0xffe9b0,alpha).fillTriangle(x,y-r,x+r*.34,y,x,y+r).fillTriangle(x,y-r,x-r*.34,y,x,y+r)
      .fillTriangle(x-r*.72,y,x,y-r*.32,x+r*.72,y).fillTriangle(x-r*.72,y,x,y+r*.32,x+r*.72,y);
  }
  private heart(g:Phaser.GameObjects.Graphics,x:number,y:number,r:number,color:number,alpha:number){
    g.fillStyle(color,alpha).fillCircle(x-r*.43,y-r*.21,r*.56).fillCircle(x+r*.43,y-r*.21,r*.56)
      .fillTriangle(x-r*.92,y,x+r*.92,y,x,y+r*.92);
  }
  private bulb(g:Phaser.GameObjects.Graphics,x:number,y:number,r:number,alpha=1){
    g.fillStyle(0xffca79,.12*alpha).fillCircle(x,y,r*3).fillStyle(0xffd899,.35*alpha).fillCircle(x,y,r*1.7).fillStyle(0xfff0c3,alpha).fillCircle(x,y,r);
  }
  update(viewer?:{x:number;y:number},paused=false){
    const age=this.stageAge,arrival=secretSpot('stage')!;
    if(this.stageAt!==null&&(age>=STAGE_SHOW_DURATION||paused||document.hidden||!!viewer&&Math.hypot(viewer.x-arrival.x,viewer.y-arrival.y)>600))this.stopStage();
    if(this.stageAt!==null)this.stageShow.draw(age,this.reduced);
    const now=performance.now(),cam=this.scene.cameras.main.worldView;
    const active=(id:string)=>this.effects.find(e=>e.id===id&&now<e.at+e.duration);
    this.illumination.hide();
    const hug=active('snow-entry');
    const hugging=hug!==undefined&&now-hug.at>170&&now<hug.at+hug.duration-230;
    const snowImage=this.snowman.image,snowKey=hugging?'snowman-hug':'snowman';
    if(snowImage.texture.key!==snowKey)snowImage.setTexture(snowKey);
    this.wishCeremony.hide();
    const cart=this.cart,gift=active('gift'),gp=this.giftAnchor,visible=cart.image.visible,alpha=cart.image.alpha;
    this.gift.setVisible(visible).setAlpha(alpha);
    this.lid.setVisible(visible).setAlpha(alpha).setPosition(gp.x,gp.y).setRotation(0);
    this.giftHint.setVisible(visible&&!gift).setAlpha(alpha*(this.reduced?.88:.72+.22*Math.sin(now/450)));
    if(gift){const t=(now-gift.at)/gift.duration,open=this.reduced?1:Math.max(0,Math.min(1,t/.12,(1-t)/.20));this.lid.setPosition(gp.x-37*open,gp.y-43*open).setRotation(-.43*open);}
    const castle=this.object('castle'),star=this.anchor('castle');
    this.castleHint.clear().setVisible(castle.image.visible);
    if(castle.image.visible)this.star(this.castleHint,star.x,star.y,10,castle.image.alpha*(this.reduced?.4:.3+Math.sin(now/1100)*.15));
    for(let i=this.effects.length-1;i>=0;i--){
      const e=this.effects[i];if(now>=e.at+e.duration){this.finish(e);continue;}
      const p=this.anchor(e.id),age=now-e.at,t=age/e.duration;
      // The new tree can fill a phone viewport while its star is above it.
      // Cull the wish by the whole tree, rather than the offscreen star.
      const visible=e.id==='wish'?this.object('tree').image.visible:p.x>cam.x-300&&p.x<cam.right+300&&p.y>cam.y-200&&p.y<cam.bottom+300;
      const g=e.view.clear().setVisible(visible);if(!visible)continue;
      const envelope=this.reduced?1:Math.min(1,age/250,(e.duration-age)/450);
      g.setAlpha(envelope).setDepth(e.id==='castle'?this.object('castle').y+1:e.id==='wish'?this.object('tree').y+2:e.id==='gift'?cart.y+1:this.snowman.image.depth+1);
      if(e.id==='gift'){
        g.setAlpha(envelope*alpha);
        const u=this.reduced?.75:Math.min(1,t*2.4),d=1-(1-u)**2;
        const y=p.y-55*d;
        this.bulb(g,p.x,p.y+14,15,.65);
        g.fillStyle(0xa66032,.8).fillRoundedRect(p.x-25,y-20,50,37,6)
          .fillStyle(0xfff2bd,1).fillRoundedRect(p.x-24,y-22,48,36,5)
          .lineStyle(2,0xf7b75f,1).strokeRoundedRect(p.x-24,y-22,48,36,5);
        this.heart(g,p.x,y-3,10,0xb74c55,1);
        for(let i=0;i<7;i++)this.star(g,p.x+Math.cos(i*2.4)*d*75,y+Math.sin(i*2.4)*d*44,4+i%3,.92);
      }else if(e.id==='snow-entry'){
        const u=this.reduced?.55:Math.min(1,t*1.65),x=p.x-26-u*37,y=p.y+25-u*64;
        this.heart(g,x,y,12+u*4,0xffa1a5,.95);
        this.heart(g,x-17,y-14,5+u*3,0xffd1b1,.8);
        this.star(g,x+22,y+10,5,.82);
      }else if(e.id==='castle'){
        const o=this.object('castle');
        const scale=o.width/570;
        this.illumination.show(envelope*(this.reduced?1:.97+Math.sin(age/1600)*.03),this.reduced?1:Math.min(1,age/1450));
        // Follow the painted eaves, towers and entrance arch with warm bulbs.
        for(const [u,v] of CASTLE_LAMPS){const q=this.uv(o,u,v);this.bulb(g,q.x,q.y,2.2*scale,.92);}
        for(let i=0;i<19;i++){const a=Math.PI+i/18*Math.PI,q=this.uv(o,.5+Math.cos(a)*.06,.845+Math.sin(a)*.08);this.bulb(g,q.x,q.y,2*scale,.90);}
        for(const [u,v] of CASTLE_FINIALS){const q=this.uv(o,u,v),phase=this.reduced?1:Math.max(0,Math.sin((t*2-u)*Math.PI));this.star(g,q.x,q.y,5+phase*6,.45+phase*.55);}
        this.star(g,p.x,p.y,10);
      }else if(e.id==='wish'){
        this.wishCeremony.draw(g,this.object('tree'),age,this.reduced,this.wish);

      }
    }
    const seatedVisible=this.sitting&&this.seated.x>cam.x-100&&this.seated.x<cam.right+100&&this.seated.y>cam.y&&this.seated.y-this.seated.displayHeight<cam.bottom;
    this.seated.setVisible(seatedVisible);this.steam.clear().setVisible(seatedVisible);
    if(seatedVisible){
      // Hold the mug, raise it for a sip, then lower it. Start on sitting down.
      const elapsed = this.reduced ? 0 : (now - this.seatedAt) % 5400;
      const frame = elapsed < 650 ? 0 : elapsed < 980 ? 1 : elapsed < 1570 ? 2 : elapsed < 1900 ? 1 : 3;
      setActorPose(this.seated, costumeTexture(activeCostume(), 'cocoa'), frame);
      const rim = this.seated.y - this.seated.displayHeight * [0.36, 0.41, 0.44, 0.36][frame];
      for(let i=0;i<3;i++){
        const u=this.reduced?.4:((now/1900+i/3)%1);
        this.steam.fillStyle(0xfff5df,(1-u)*.55).fillEllipse(this.seated.x+Math.sin(u*4+i)*3,rim-u*22,3+u*5,6+u*10);
      }
    }
  }
}
