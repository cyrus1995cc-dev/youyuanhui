import Phaser from 'phaser';
import {FESTIVE_LAMPS} from './park-festive-layout.ts';
import {FESTIVE_STRING_PAIRS} from '../../packages/park.ts';
import {fadeOccluder,foregroundAlpha} from './sightlines.ts';
import {ensureSoftLights} from './park-light-art.ts';
import {contactShadow} from './grounded-actor.ts';

type Lamp={image:Phaser.GameObjects.Image;halo:Phaser.GameObjects.Image;pool:Phaser.GameObjects.Image;shadow:Phaser.GameObjects.Image};
type FestiveString={wire:Phaser.GameObjects.Graphics;bulbs:Phaser.GameObjects.Graphics;lights:Phaser.GameObjects.Image[];bounds:{left:number;right:number;top:number;bottom:number}};
// A shared pair of tiny gradient textures, with no post-processing or network
// traffic. The street furniture is on surveyed snow shoulders, never the path.
export class ParkFestive{
 private lastUpdate=0;
 lamps:Lamp[]=[];
 strings:FestiveString[]=[];
 constructor(private scene:Phaser.Scene,private reduced:boolean){
  ensureSoftLights(scene);
  const source=scene.textures.get('festive-lamp').getSourceImage(),height=255,width=height*source.width/source.height;
  for(const site of FESTIVE_LAMPS){
   const image=scene.add.image(site.x,site.y,'festive-lamp').setOrigin(.62,.985).setDisplaySize(width,height).setDepth(site.y);
   const halo=scene.add.image(site.x-width*.3,site.y-height*.755,'park-soft-halo').setDisplaySize(86,102).setDepth(site.y+.1).setBlendMode(Phaser.BlendModes.ADD).setAlpha(.48);
   const pool=scene.add.image(site.glowX,site.glowY,'park-soft-pool').setDisplaySize(260,124).setDepth(-996).setBlendMode(Phaser.BlendModes.ADD).setAlpha(.48);
   const shadow=contactShadow(scene,site.x+3,site.y+1,36,12,.43).setDepth(-998);
   this.lamps.push({image,halo,pool,shadow});
  }
  for(const [from,to]of FESTIVE_STRING_PAIRS){
   const a=FESTIVE_LAMPS[from],b=FESTIVE_LAMPS[to];
   const top=Math.min(a.y,b.y)-247,bottom=Math.max(a.y,b.y)-200,depth=Math.max(a.y,b.y)+.2;
   const wire=scene.add.graphics().setDepth(depth),bulbs=scene.add.graphics().setDepth(depth+.1),points:Phaser.Math.Vector2[]=[],lights:Phaser.GameObjects.Image[]=[];
   for(let n=0;n<=24;n++){const t=n/24;points.push(new Phaser.Math.Vector2(Phaser.Math.Linear(a.x,b.x,t),Phaser.Math.Linear(a.y,b.y,t)-239+Math.sin(t*Math.PI)*35));}
   wire.lineStyle(3,0x214d4d,.86).strokePoints(points).lineStyle(1,0x617f69,.8).strokePoints(points);
   for(let n=1;n<12;n++){
    const t=n/12,x=Phaser.Math.Linear(a.x,b.x,t),y=Phaser.Math.Linear(a.y,b.y,t)-239+Math.sin(t*Math.PI)*35;
    bulbs.lineStyle(1.6,0x385b5a,1).lineBetween(x,y,x,y+9).fillStyle(n%4?0xffd58d:0xf2a798,1).fillEllipse(x,y+12,5,8);
    lights.push(scene.add.image(x,y+12,'park-soft-halo').setDisplaySize(24,28).setDepth(depth+.2).setAlpha(.5).setBlendMode(Phaser.BlendModes.ADD));
    if(n===6){
     bulbs.fillStyle(0xc34e59,1).fillTriangle(x,y+8,x-12,y+3,x-10,y+18).fillTriangle(x,y+8,x+12,y+3,x+10,y+18).fillCircle(x,y+9,4);
     bulbs.fillStyle(0xffd48b,1).fillPoints(Array.from({length:10},(_,i)=>new Phaser.Math.Vector2(x+Math.sin(i*Math.PI/5)*(i%2?4:9),y+29-Math.cos(i*Math.PI/5)*(i%2?4:9))),true);
    }
   }
   this.strings.push({wire,bulbs,lights,bounds:{left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),top,bottom}});
  }
 }
 update(time:number,player:{x:number;y:number}){
  const view=this.scene.cameras.main.worldView;
  for(const [i,lamp]of this.lamps.entries()){
   const {image,halo,pool,shadow}=lamp,visible=image.x>view.x-200&&image.x<view.right+200&&image.y>view.y-80&&image.y<view.bottom+300;
   image.setVisible(visible);halo.setVisible(visible);pool.setVisible(visible);shadow.setVisible(visible);
   if(!visible){if(image.alpha!==1)image.setAlpha(1);continue;}
   const alpha=fadeOccluder(image.alpha,foregroundAlpha(image,player),time-this.lastUpdate,this.reduced),pulse=this.reduced?1:.97+Math.sin(time/2600+i*1.8)*.03;
   image.setAlpha(alpha);halo.setAlpha(alpha*.48*pulse);pool.setAlpha(.48*pulse);
  }
  this.lastUpdate=time;
  for(const [i,string]of this.strings.entries()){
   const b=string.bounds,visible=b.right>view.x-30&&b.left<view.right+30&&b.bottom>view.y-30&&b.top<view.bottom+30;
   string.wire.setVisible(visible);string.bulbs.setVisible(visible);for(const light of string.lights)light.setVisible(visible).setAlpha(this.reduced?.5:.47+Math.sin(time/2400+i)*.03);
  }
 }
}
