import Phaser from 'phaser';
import {contactShadow} from './grounded-actor.ts';
import {PARK_THEME} from './park-theme.ts';
import {STALL_EXHIBITS,exhibitFrame} from './park-life-layout.ts';

export class ParkExhibits{
 exhibits: {image:Phaser.GameObjects.Image;shadow:Phaser.GameObjects.Image;base:Phaser.GameObjects.Image;contacts:Phaser.GameObjects.Image[];elapsed:number;active:boolean;site:typeof STALL_EXHIBITS[number]}[];
 last=0;
 constructor(private scene:Phaser.Scene,public reduced=false){
  this.exhibits=STALL_EXHIBITS.map(site=>{
   const feet=site.id==='catch'||site.id==='snow'?[-.35,.35]:site.id==='pack'?[-.26,0,.26]:[-.21,.21];
   return{site,elapsed:0,active:false,base:contactShadow(scene,site.x,site.y+2,site.size,24,.22).setDepth(-998),
    image:scene.add.image(site.x,site.y+2,'exhibit-'+site.id,0).setOrigin(.5,238/256).setDisplaySize(site.size,site.size).setTint(PARK_THEME.building).setDepth(site.y),
    shadow:contactShadow(scene,site.x+7,site.y-3,site.size*.95,site.size*.21,.68).setDepth(site.y-.2),
    contacts:feet.map(x=>contactShadow(scene,site.x+x*site.size,site.y+1,site.size*.20,site.size*.047,.95).setDepth(site.y-.1)),
   };
  });
 }
 update(time:number,player:{x:number;y:number},paused=false){
  const dt=this.last?Math.min(60,Math.max(0,time-this.last)):0;this.last=time;
  const view=this.scene.cameras.main.worldView;
  for(const e of this.exhibits){
   const {site,image,shadow,base,contacts}=e,visible=site.x+site.size/2>view.x&&site.x-site.size/2<view.right&&site.y+24>view.y&&site.y-site.size<view.bottom;
   image.setVisible(visible);shadow.setVisible(visible);base.setVisible(visible);for(const c of contacts)c.setVisible(visible);
   const near=Math.hypot(player.x-site.near.x,player.y-site.near.y)<680;
   e.active=visible&&near&&!paused&&!this.reduced;
   if(e.active)e.elapsed+=dt;
   if(!near)e.elapsed=0;
   const frame=exhibitFrame(e.elapsed,this.reduced);if(Number(image.frame.name)!==frame)image.setFrame(frame);
  }
 }
}
