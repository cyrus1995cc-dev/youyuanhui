import Phaser from 'phaser';
import { RIDES } from '../../packages/park.ts';
import { contactShadow } from './grounded-actor.ts';
import { PARK_THEME } from './park-theme.ts';
import { bodyCoverage,fadeOccluder } from './sightlines.ts';
import {LandmarkReveal} from './landmark-reveal.ts';
import { ATTRACTIONS, ATTRACTION_LIGHT_MS } from './park-discovery.ts';
import {CAROUSEL_CANOPY_HEIGHT,CAROUSEL_CANOPY_WIDTH,CAROUSEL_LAYOUT,carouselHorsePose} from './carousel-layout.ts';
import {TREE_STAR} from './park-architecture-art.ts';
import {TRAIN_STATION} from './park-renewal-layout.ts';
import {ParkTrain} from './park-train.ts';
import {artRatio} from './park-stream.ts';

const FERRIS_CABIN_COUNT=8;
// The wheel artwork's eight outer hanger bosses sit at a 376px radius in
// the rendered 850px wheel. The cabin hook's ring is 2px below its anchor,
// so use 378px here to keep the ring center on that same circle.
const FERRIS_CABIN_RADIUS=378;

export class ParkRides {
  wheel: Phaser.GameObjects.Image;
  ferris: Phaser.GameObjects.Container; carousel: Phaser.GameObjects.Container;
  cabins: Phaser.GameObjects.Image[] = []; horses: Phaser.GameObjects.Image[] = [];
  train: Phaser.GameObjects.Mesh2D[] = []; reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  railway:ParkTrain;
  private lastSightline=-Infinity;
  private lastUpdate=0;
  private dimmed=new Map<Phaser.GameObjects.Image,number>();
  private smallParts:Phaser.GameObjects.Image[]=[];
  private layers:{image:Phaser.GameObjects.Image;reveal:LandmarkReveal}[]=[];
  effects=new Map<string,{view:Phaser.GameObjects.Graphics;until:number}>();
  tree?:Phaser.GameObjects.Image;
  station:Phaser.GameObjects.Image;
  constructor(private scene: Phaser.Scene) {
    // The generated stand/base includes its own architectural foot. Avoid
    // doubling the pedestal and staircase with the old foundation sprites.
    contactShadow(scene,RIDES.ferris.x+18,RIDES.ferris.y-4,490,85,.7).setDepth(-65);
    contactShadow(scene,RIDES.carousel.x+24,RIDES.carousel.y-55,620,110,.7).setDepth(-65);
    this.ferris = scene.add.container(RIDES.ferris.x, RIDES.ferris.y).setScale(RIDES.ferris.scale).setDepth(RIDES.ferris.y);
    const sized=(image:Phaser.GameObjects.Image,width:number)=>image.setDisplaySize(width,width*artRatio(image));
    const stand = sized(scene.add.image(0, 0, 'ferris-stand').setOrigin(.5, 1),900);
    this.wheel = scene.add.image(0, -600, 'ferris-wheel').setDisplaySize(850, 850);
    this.ferris.add([stand, this.wheel]);
    // The wheel art has eight real outer spoke mounts. Matching the cabin
    // count and radius to those mounts keeps every hanger visually connected
    // to the rim instead of leaving cabins floating between spokes.
    for (let i = 0; i < FERRIS_CABIN_COUNT; i++) { const cabin = sized(scene.add.image(0, 0, 'ferris-cabin').setOrigin(.5, .045),115); this.cabins.push(cabin); this.ferris.add(cabin); }
    this.carousel = scene.add.container(RIDES.carousel.x, RIDES.carousel.y).setScale(RIDES.carousel.scale).setDepth(RIDES.carousel.y);
    this.carousel.add(sized(scene.add.image(0, 0, 'carousel-base').setOrigin(.5, 1),850));
    for (let i = 0; i < 6; i++) { const horse = sized(scene.add.image(0, -175, 'carousel-horse').setOrigin(.5, 1),200); this.horses.push(horse); this.carousel.add(horse); }
    for(const side of [-1,1]){
      const column=scene.add.image(side*CAROUSEL_LAYOUT.columnX,CAROUSEL_LAYOUT.columnFootY,'carousel-column').setOrigin(.5,1).setDepth(19);
      column.setDisplaySize(CAROUSEL_LAYOUT.columnHeight/artRatio(column),CAROUSEL_LAYOUT.columnHeight);this.carousel.add(column);
    }
    // Leave an open gallery below the roof, so moving horses stay visible.
    this.carousel.add(sized(scene.add.image(0, CAROUSEL_LAYOUT.roofY, 'carousel-canopy').setOrigin(.5, 1),CAROUSEL_CANOPY_WIDTH).setDepth(20));
    this.station=sized(scene.add.image(TRAIN_STATION.x,TRAIN_STATION.y,'park-station').setOrigin(.5,.975).setDepth(TRAIN_STATION.y).setTint(PARK_THEME.building),TRAIN_STATION.width);
    this.railway=new ParkTrain(scene);this.train=this.railway.cars;
    for(const image of [...this.ferris.list,...this.carousel.list,...this.train])if(image instanceof Phaser.GameObjects.Image)image.setTint(PARK_THEME.building);
    for(const ride of [this.ferris,this.carousel]){
      for(const image of [...ride.list] as Phaser.GameObjects.Image[]){
        if(image.displayWidth<500){this.smallParts.push(image);continue;}
        // Keep the cropped pieces together at the source's drawing order.
        const layer=scene.add.container(0,0).setDepth(image.depth).setVisible(false);
        ride.addAt(layer,ride.getIndex(image)+1);
        this.layers.push({image,reveal:new LandmarkReveal([image],this.reduced,layer)});
      }
    }
    this.tree=scene.children.list.find(o=>o instanceof Phaser.GameObjects.Image&&o.texture.key==='tree') as Phaser.GameObjects.Image|undefined;
    for(const p of ATTRACTIONS)this.effects.set(p.id,{view:scene.add.graphics().setDepth(p.id==='ferris'?RIDES.ferris.y+1:p.id==='carousel'?RIDES.carousel.y+1:this.tree!.depth+1).setVisible(false),until:0});
    this.update(0);
  }
  celebrate(id:string){
    const time=performance.now();
    const effect=this.effects.get(id);if(!effect||time<effect.until)return false;
    effect.until=time+ATTRACTION_LIGHT_MS;return true;
  }
  trainAnchor(part:'chimney'|'lamp'){
    return this.railway.anchor(part);
  }
  private updateCelebrations(time:number){
    const cam=this.scene.cameras.main.worldView;
    for(const [id,effect] of this.effects){
      const age=time-(effect.until-ATTRACTION_LIGHT_MS),g=effect.view;
      const x=id==='ferris'?RIDES.ferris.x:id==='carousel'?RIDES.carousel.x:this.tree!.x;
      const y=id==='ferris'?RIDES.ferris.y:id==='carousel'?RIDES.carousel.y:this.tree!.y;
      const bounds=id==='tree'?this.tree!.getBounds():null;
      const shown=effect.until>time&&(bounds?bounds.right>cam.x&&bounds.left<cam.right&&bounds.bottom>cam.y&&bounds.top<cam.bottom:cam.x<x+440&&cam.right>x-440&&cam.y<y+80&&cam.bottom>y-790);
      g.setVisible(shown);if(!shown)continue;
      const envelope=Math.min(1,age/450,(effect.until-time)/650);
      const parentAlpha=id==='ferris'?this.ferris.alpha:id==='carousel'?this.carousel.alpha:this.tree?.alpha??1;
      g.clear().setAlpha(envelope*parentAlpha);
      const bulb=(px:number,py:number,r:number,phase:number,color=0xffd783)=>{
        const alpha=this.reduced?1:.8+.2*Math.sin(age/500+phase);
        g.fillStyle(color,.13*alpha).fillCircle(px,py,r*3.8);
        g.fillStyle(color,.36*alpha).fillCircle(px,py,r*2.1);
        g.fillStyle(0xfff4d1,alpha).fillCircle(px,py,r);
      };
      const sparkle=(px:number,py:number,r:number,color=0xffe8a1)=>{
        g.fillStyle(color,.9).fillPoints([new Phaser.Math.Vector2(px,py-r),new Phaser.Math.Vector2(px+r*.28,py-r*.28),new Phaser.Math.Vector2(px+r,py),new Phaser.Math.Vector2(px+r*.28,py+r*.28),new Phaser.Math.Vector2(px,py+r),new Phaser.Math.Vector2(px-r*.28,py+r*.28),new Phaser.Math.Vector2(px-r,py),new Phaser.Math.Vector2(px-r*.28,py-r*.28)],true);
      };
      if(id==='ferris'){
        const s=RIDES.ferris.scale,cx=x,cy=y-600*s,chase=this.reduced?0:Math.floor(age/95)%40;
        for(let i=0;i<40;i++){
          const a=this.wheel.rotation+i*Math.PI/20,d=(i-chase+40)%40;
          bulb(cx+Math.cos(a)*405*s,cy+Math.sin(a)*405*s,d<6?7:4.8,i*.35,i%10<5?0xffce75:0xffa9c4);
        }
        this.cabins.forEach((cabin,i)=>bulb(x+cabin.x*s,y+(cabin.y+55)*s,8,i,0xffca72));
        for(let spoke=0;spoke<8;spoke++){
          const angle=this.wheel.rotation+spoke*Math.PI/4,t=this.reduced?.66:(age/2400+spoke/8)%1;
          const radius=(65+t*230)*s;
          bulb(cx+Math.cos(angle)*radius,cy+Math.sin(angle)*radius,4.5,spoke,0xb8ecf0);
        }
        bulb(cx,cy,17,0);sparkle(cx,cy,23);
      }else if(id==='carousel'){
        const s=RIDES.carousel.scale,roof=y+CAROUSEL_LAYOUT.roofY*s,crown=roof-(CAROUSEL_CANOPY_HEIGHT-22)*s;
        for(const [cy,rx,ry] of [[roof-24*s,420*s,29*s],[y-49*s,385*s,35*s]]){
          const arc=()=>{g.beginPath().moveTo(x-rx,cy);for(let i=1;i<=24;i++){const a=i/24*Math.PI;g.lineTo(x-Math.cos(a)*rx,cy+Math.sin(a)*ry);}g.strokePath();};
          g.lineStyle(12*s,0xffc977,.13);arc();
          g.lineStyle(2.6*s,0xffecaa,.65);arc();
        }
        for(let i=0;i<23;i++){const a=i/22*Math.PI;bulb(x-Math.cos(a)*420*s,roof-24*s+Math.sin(a)*29*s,7+(i%3===0?2.4:0),i*.45,i%3===0?0xffb0bc:0xffd783);}
        for(let i=0;i<15;i++){const a=i/14*Math.PI;bulb(x-Math.cos(a)*385*s,y+(-49+Math.sin(a)*35)*s,6.5,i*.4);}
        bulb(x,crown,18,0);sparkle(x,crown,24);
        for(let i=0;i<5;i++){const a=i*1.33,u=this.reduced?.5:(age/2150+i/5)%1;sparkle(x+Math.cos(a)*475*s,y-(92+u*450)*s,4+6*(1-u));}
      }else{
        const tree=this.tree!,scale=tree.displayWidth/360;
        const tx=(u:number)=>tree.x+(u-tree.originX)*tree.displayWidth,ty=(v:number)=>tree.y+(v-tree.originY)*tree.displayHeight;
        for(let row=0;row<4;row++)for(let i=0;i<5+row*2;i++){
          const t=i/(4+row*2),width=36+row*33;
          bulb(tree.x+(t-.5)*width*2*scale,ty(.30+row*.13)+Math.sin(t*Math.PI)*12*scale,5.5,i+row,i%3===0?0xffb0bc:0xffd783);
        }
        bulb(tx(TREE_STAR.u),ty(TREE_STAR.v),23,0);sparkle(tx(TREE_STAR.u),ty(TREE_STAR.v),29);
        // A small, finite trail of wishes rises beside the tree, away from
        // the walking lane; reduced motion keeps it as a steady light.
        for(let i=0;i<7;i++){
          const t=this.reduced?i/8:((age/2600+i/7)%1);
          bulb(tree.x+(90+Math.sin(i*2.3+t*2)*30)*scale,tree.y-(75+t*210)*scale,2.5,i);
        }
      }
    }
  }
  update(time: number,player?:{x:number;y:number},immediate=false) {
    const cam = this.scene.cameras.main.worldView, t = this.reduced ? 0 : time;
    const ferrisWasVisible=this.ferris.visible,carouselWasVisible=this.carousel.visible;
    this.ferris.setVisible(cam.x < RIDES.ferris.x+650 && cam.right > RIDES.ferris.x-650 && cam.y < RIDES.ferris.y+60 && cam.bottom > RIDES.ferris.y-1200);
    if (this.ferris.visible) {
      const angle = t / 62000 * Math.PI * 2; this.wheel.rotation = angle;
      this.cabins.forEach((cabin, i) => { const a = angle + i * Math.PI * 2 / FERRIS_CABIN_COUNT; cabin.setPosition(Math.cos(a) * FERRIS_CABIN_RADIUS, -600 + Math.sin(a) * FERRIS_CABIN_RADIUS); cabin.rotation = this.reduced ? 0 : Math.sin(t / 1100 + i) * .025; });
    }
    this.carousel.setVisible(cam.x < RIDES.carousel.x+650 && cam.right > RIDES.carousel.x-650 && cam.y < RIDES.carousel.y+60 && cam.bottom > RIDES.carousel.y-1000);
    if (this.carousel.visible) {
      this.horses.forEach((horse, i) => { const p=carouselHorsePose(t,i,this.reduced);horse.setPosition(p.x,p.y).setDepth(10+p.z).setFlipX(p.flipX).setScale(p.scale*200/horse.width); });
      this.carousel.sort('depth');
    }
    this.railway.reduced=this.reduced;this.railway.update(time,player);
    this.station.setVisible(TRAIN_STATION.x>cam.x-250&&TRAIN_STATION.x<cam.right+250&&TRAIN_STATION.y>cam.y-30&&TRAIN_STATION.y<cam.bottom+250);
    if(player){
      const changed=ferrisWasVisible!==this.ferris.visible||carouselWasVisible!==this.carousel.visible;
      const spinning=this.ferris.visible&&!this.reduced&&Math.abs(player.x-this.ferris.x)<480
        &&player.y<this.ferris.y&&player.y>this.ferris.y-1080;
      for(const {image,reveal} of this.layers)reveal.update(time,player,immediate,changed||image===this.wheel&&spinning);
    }
    // A passing horse or cabin should never make its entire ride disappear.
    if(player&&(immediate||time-this.lastSightline>=80)){
      this.lastSightline=time;
      for(const part of this.smallParts){
        const ride=part.parentContainer;
        const nearby=ride.visible&&Math.abs(player.x-ride.x)<570&&player.y>ride.y-1100;
        const target=nearby?1-.76*bodyCoverage(part,player,ride.depth):1;
        if(target<1||this.dimmed.has(part))this.dimmed.set(part,target);
      }
    }
    for(const [part,target] of this.dimmed){
      part.setAlpha(fadeOccluder(part.alpha,target,time-this.lastUpdate,immediate||this.reduced));
      if(part.alpha===1&&target===1)this.dimmed.delete(part);
    }
    this.lastUpdate=time;
    this.updateCelebrations(performance.now());
  }
}
