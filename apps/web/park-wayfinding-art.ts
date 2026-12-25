import {PARK_FONT} from './typography.ts';
import Phaser from 'phaser';
import {junctionDestinations,directionTo,signDestinationLabel,type ParkJunction} from './park-discovery.ts';
import {wayfindingLayout} from './park-wayfinding-layout.ts';
import {PARK_THEME} from './park-theme.ts';

// Generated furniture carries the scene style. Text and arrows remain upright
// and driven by actual navigation, independent of the painted decoration.
export function wayfindingArt(scene:Phaser.Scene,p:ParkJunction){
 const children:Phaser.GameObjects.GameObject[]=[];
 const surfaces:{image:Phaser.GameObjects.Image;top:number;bottom:number}[]=[];
 const compact=p.id==='entrance',{width,offset}=wayfindingLayout(p);
 const text=(x:number,y:number,value:string,size:number,color:string,bold=false)=>{
  const t=scene.add.text(x,y,value,{fontFamily:PARK_FONT,fontSize:size+'px',fontStyle:bold?'bold':'normal',color,resolution:2});children.push(t);return t;
 };
 if(p.posted){
  const source=scene.textures.get('park-wayfinding').getSourceImage(),height=width*source.height/source.width;
  // Shared registration; keep the foot on its original collision point while
  // the entrance sign face overhangs toward the verge.
  const split=Math.round(source.height*.70);
  const face=scene.add.image(offset,0,'park-wayfinding').setOrigin(.5,1).setDisplaySize(width,height).setCrop(0,0,source.width,split).setTint(PARK_THEME.building);
  const post=scene.add.image(0,0,'park-wayfinding').setOrigin(.5,1).setDisplaySize(width,height).setCrop(0,split,source.width,source.height-split).setTint(PARK_THEME.building);
  children.push(face,post);
  surfaces.push({image:face,top:0,bottom:split},{image:post,top:split,bottom:source.height});
  text(offset,-height*.72,compact?'迎宾街导览':'心愿广场导览',compact?12:14,'#44594d',true).setOrigin(.5);
  for(const [i,destination] of junctionDestinations(p).slice(0,2).entries()){
   const y=-height*(i===0?.585:.425),arrow=directionTo(p.anchor,destination).arrow;
   text(offset-width*.35,y,arrow,compact?20:23,'#f3d699',true).setOrigin(.5);
   text(offset+width*.055,y,signDestinationLabel(destination),compact?17:20,'#fff1cf',true).setOrigin(.5);
  }
 }else{
  children.push(scene.add.image(0,0,'park-compass').setDisplaySize(112,63).setTint(PARK_THEME.building));
  const label={north:'北街导览',west:'西园导览',east:'雪湖导览'}[p.id]||'路口导览';
  text(0,43,label,16,'#efe3c7',true).setOrigin(.5).setStroke('#555467',2);
 }
 return {children,offset,width,surfaces};
}
