import type Phaser from 'phaser';
import {bodyCoverage,fadeOccluder} from './sightlines.ts';

type Image=Phaser.GameObjects.Image;
type Point={x:number;y:number};
type Surface={image:Image;top:number;bottom:number;barrier:boolean};
const steps=[-1,-.67,-.34,0,.34,.67,1];
const last=steps.length-1;

// Draw a soft window around the visitor using the existing atlas and
// per-corner opacity. Buildings share a pool. A ride keeps its own tiles
// beside the original layer, below the cabins or above the horses.
export class LandmarkReveal{
  private surfaces:Surface[];
  private tiles:Image[]=[];
  private owners:Image[]=[];
  private used=0;
  private amounts=new Map<Image,number>();
  private lastTime=0;
  private lastX=NaN;
  private lastY=NaN;
  private easing=false;
  private xs=new Float64Array(steps.length);
  private ys=new Float64Array(steps.length);
  private opacity=new Float32Array(steps.length*steps.length);
  constructor(images:Image[],private reduced:boolean,private layer?:Phaser.GameObjects.Container){
    this.surfaces=images.map(image=>this.surface(image,0,image.height,false));
  }

  private surface(image:Image,top:number,bottom:number,barrier:boolean){
    const surface={image,top,bottom,barrier};
    const height=image.height;
    image.once('park-art-ready',()=>{
      // The original and preview share a silhouette and world size but their
      // source rows differ. Rebuild even if the visitor has stopped walking.
      surface.top=top/height*image.height;
      surface.bottom=bottom/height*image.height;
      if(top||bottom!==height)image.setCrop(0,surface.top,image.width,surface.bottom-surface.top);
      this.lastX=NaN;
      this.owners.length=0;
    });
    return surface;
  }

  // Low barriers can cover just the name plate. Preserve the original
  // source rows so the rink never redraws the ice above the skaters.
  addBarrier(image:Image,top=0,bottom=image.height){
    this.surfaces.push(this.surface(image,top,bottom,true));
    if(top||bottom!==image.height)image.setCrop(0,top,image.width,bottom-top);
    return image;
  }

  update(time:number,player:Point,immediate:boolean,visibilityChanged:boolean){
    const dt=Math.max(0,time-this.lastTime);
    this.lastTime=time;
    if(!immediate&&!visibilityChanged&&!this.easing&&player.x===this.lastX&&player.y===this.lastY)return;
    this.lastX=player.x;this.lastY=player.y;
    const oldCount=this.used;
    this.used=0;this.easing=false;
    for(const surface of this.surfaces){
      const {image,top,bottom,barrier}=surface;
      const previous=this.amounts.get(image)??0;
      const parent=image.parentContainer,visible=image.visible&&(!parent||parent.visible);
      const target=visible?bodyCoverage(image,player,parent?.depth,barrier?surface:undefined):0;
      if(!target&&!previous)continue;
      const amount=1-fadeOccluder(1-previous,1-target,dt,immediate||!visible||this.reduced);
      if(Math.abs(target-amount)>.001)this.easing=true;
      if(amount<.001){
        if(top||bottom!==image.height)image.setCrop(0,top,image.width,bottom-top);
        else image.setCrop();
        this.amounts.delete(image);
        continue;
      }
      this.amounts.set(image,amount);
      this.reveal(surface,player,amount);
    }
    for(let i=this.used;i<oldCount;i++)this.tiles[i].setVisible(false);
    this.layer?.setVisible(this.used>0);
  }

  private reveal({image,top,bottom}:Surface,player:Point,amount:number){
    const sx=image.scaleX,sy=image.scaleY,w=image.width;
    const parent=image.parentContainer;
    const local=parent?image.getWorldTransformMatrix().applyInverse(player.x,player.y-45):null;
    const cx=image.displayOriginX+(local?local.x:(player.x-image.x)/sx);
    const cy=image.displayOriginY+(local?local.y:(player.y-45-image.y)/sy);
    // A circular window on the rotating wheel stays fixed in world space.
    const rx=(image.texture.key==='ferris-wheel'?158:Math.min(119,image.displayWidth*.40))/(sx*(parent?.scaleX??1));
    const ry=158/(sy*(parent?.scaleY??1));
    const {xs,ys,opacity}=this;
    for(let i=0;i<=last;i++){
      xs[i]=Math.max(0,Math.min(w,Math.round(cx+steps[i]*rx)));
      ys[i]=Math.max(top,Math.min(bottom,Math.round(cy+steps[i]*ry)));
    }
    // The four outside strips stay fully opaque. Keep the original image
    // as the top strip, preserving its depth, bounds and animation anchors.
    image.setCrop(0,top,w,ys[0]-top);
    const webgl='gl' in image.scene.game.renderer;
    const tile=(x:number,y:number,right:number,bottom:number,tl=1,tr=1,bl=1,br=1)=>{
      if(right<=x||bottom<=y)return;
      const i=this.used++;
      let part=this.tiles[i];
      if(this.owners[i]!==image){
        this.owners[i]=image;
        if(!part){
          part=this.tiles[i]=image.scene.add.image(0,0,image.texture.key).setName('landmark-reveal');
          this.layer?.add(part);
        }else part.setTexture(image.texture.key);
        part.setOrigin(image.originX,image.originY).setScale(sx,sy).setPosition(image.x,image.y)
          .setDepth(image.depth).setTint(image.tintTopLeft);
      }
      if(part.rotation!==image.rotation)part.setRotation(image.rotation);
      part.setCrop(x,y,right-x,bottom-y).setVisible(true);
      if(webgl)part.setAlpha(tl,tr,bl,br);
      else part.setAlpha((tl+tr+bl+br)/4);
    };
    tile(0,ys[last],w,bottom);
    tile(0,ys[0],xs[0],ys[last]);
    tile(xs[last],ys[0],w,ys[last]);
    for(let j=0;j<=last;j++)for(let i=0;i<=last;i++){
      const r=Math.hypot((xs[i]-cx)/rx,(ys[j]-cy)/ry);
      const t=Math.min(1,Math.max(0,(1-r)/.52));
      opacity[j*steps.length+i]=1-.86*amount*t*t*(3-2*t);
    }
    for(let j=0;j<last;j++)for(let i=0;i<last;i++){
      const k=j*steps.length+i,l=k+steps.length;
      tile(xs[i],ys[j],xs[i+1],ys[j+1],opacity[k],opacity[k+1],opacity[l],opacity[l+1]);
    }
  }
}
