import type Phaser from 'phaser';
import { setActorPose, type ActorVisual } from './grounded-actor.ts';
import { endGesture } from './visitor-gestures.ts';
import {costumeIndex,costumeRow,costumeTexture} from '../../packages/costumes.ts';

// Preserve the legacy six-color identifier used for network staggering.
// Full shared costume atlases now carry each visitor’s actual appearance.
export const VISITOR_PALETTES = [
  ['#a63f48','#f5c7ad'], ['#347b72','#c8ddba'], ['#5077ae','#d4e2f0'],
  ['#976293','#ebc7df'], ['#b1843d','#f5dfab'], ['#bf7765','#ffe0bd'],
] as const;
export function visitorPalette(employee:string){return (parseInt(employee.replace(/-/g,'').slice(0,4),16)||0)%VISITOR_PALETTES.length;}

export function dressVisitor(scene:Phaser.Scene,actor:ActorVisual,color:number,costume=0){
  const index=Math.max(0,Math.floor(color||0))%VISITOR_PALETTES.length;
  actor.accessory?.image.destroy();actor.accessory=undefined;
  endGesture(actor);
  actor.costume=costumeIndex(costume);actor.view.setData('visitor-palette',index).setData('costume',actor.costume);
  const key=costumeTexture(actor.costume,'idle');
  if(scene.textures.exists(key))setActorPose(actor.body,key,costumeRow(actor.facing)*4).setFlipX(false);
}
