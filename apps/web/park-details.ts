import Phaser from 'phaser';
import {CASTLE_WINDOWS,TREE_STAR} from './park-architecture-art.ts';

type Anchor={image:Phaser.GameObjects.Image;x:number;y:number;width:number;top:number};
type WarmLight={image:Phaser.GameObjects.Image;owner:Phaser.GameObjects.Image;phase:number;alpha:number};
type Steam={emitter:Phaser.GameObjects.Particles.ParticleEmitter;owner:Phaser.GameObjects.Image};

// Small local details reuse two textures. Nothing is synchronized, no full-
// screen post-process is used, and offscreen emitters hold no live particles.
export class ParkDetails {
  lights:WarmLight[]=[];steam:Steam[]=[];
  constructor(private scene:Phaser.Scene,objects:Anchor[],private reduced:boolean){
    this.texture('warm-window',true);this.texture('soft-steam',false);
    const light=(o:Anchor,u:number,v:number,w:number,h:number,alpha=.12)=>{
      const height=o.image.displayHeight;
      const image=scene.add.image(o.x+(u-.5)*o.width,o.top+v*height,'warm-window').setDisplaySize(w,h).setDepth(o.y+.1).setAlpha(alpha);
      this.lights.push({image,owner:o.image,phase:this.lights.length*1.7,alpha});
    };
    const steam=(o:Anchor,u:number,v:number,chimney=false)=>{
      if(reduced)return;
      const height=o.image.displayHeight;
      const emitter=scene.add.particles(o.x+(u-.5)*o.width,o.top+v*height,'soft-steam',{
        lifespan:chimney?2500:1800,frequency:chimney?600:500,maxParticles:chimney?6:5,
        speedY:{min:chimney?-26:-20,max:chimney?-20:-14},speedX:{min:2,max:5},
        scale:{start:chimney?.12:.06,end:chimney?.5:.25},alpha:{start:chimney?.26:.42,end:0},
        rotate:{min:-15,max:15},emitting:false,
      }).setDepth(o.y+.2);
      this.steam.push({emitter,owner:o.image});
    };
    const pool=(o:Anchor,dx:number,dy:number,w:number,h:number,alpha:number)=>{
      const image=scene.add.image(o.x+dx,o.y+dy,'warm-window').setDisplaySize(w,h).setDepth(-998).setBlendMode(Phaser.BlendModes.ADD).setAlpha(alpha);
      this.lights.push({image,owner:o.image,phase:this.lights.length*1.7,alpha});
    };
    for(const o of objects){
      if(o.image.texture.key==='castle'){
        const scale=o.width/570;
        for(const [u,v,w,h] of CASTLE_WINDOWS)light(o,u,v,w*1.4*scale,h*1.4*scale,.10);
        light(o,.12,.82,28,45,.07);light(o,.88,.82,28,45,.07);
      }
      if(o.image.texture.key==='booth-1'){
        light(o,.50,.36,26,34);light(o,.815,.44,26,34);steam(o,.32,.12,true);
        light(o,.18,.76,34,42,.06);light(o,.85,.78,32,42,.06);light(o,.50,.76,38,50,.055);
      }
      if(o.image.texture.key==='booth-0'){
        light(o,.16,.70,42,60,.14);light(o,.84,.70,42,60,.14);light(o,.50,.62,64,48,.10);
        pool(o,-105,-6,155,72,.16);pool(o,104,-6,155,72,.16);
      }
      if(o.image.texture.key==='tree'){
        light(o,TREE_STAR.u,TREE_STAR.v,94,94,.26);pool(o,0,25,500,190,.26);
        for(const [u,v]of [[.43,.25],[.62,.32],[.28,.45],[.52,.46],[.73,.50],[.19,.65],[.43,.66],[.68,.69],[.8,.73]])light(o,u,v,17,21,.5);
      }
      if(o.image.texture.key==='cart')steam(o,.36,.36);
    }
  }
  private texture(key:string,warm:boolean){
    if(this.scene.textures.exists(key))return;
    const t=this.scene.textures.createCanvas(key,128,128)!,ctx=t.getContext();
    const g=ctx.createRadialGradient(64,64,1,64,64,62);
    g.addColorStop(0,warm?'rgba(255,213,126,.85)':'rgba(255,252,242,.84)');
    g.addColorStop(.4,warm?'rgba(255,211,123,.38)':'rgba(246,244,237,.36)');
    g.addColorStop(1,warm?'rgba(255,209,120,0)':'rgba(246,244,237,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);t.refresh();
  }
  update(time:number){
    for(const light of this.lights){
      light.image.setVisible(light.owner.visible).setAlpha(light.owner.alpha*light.alpha*(this.reduced?1:.92+Math.sin(time/2100+light.phase)*.08));
    }
    for(const item of this.steam){
      const visible=item.owner.visible&&item.owner.alpha>.9;
      if(visible&&!item.emitter.emitting)item.emitter.start();
      else if(!visible&&item.emitter.emitting)item.emitter.stop(true);
      item.emitter.setVisible(visible);
    }
  }
}
