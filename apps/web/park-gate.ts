import Phaser from 'phaser';
import {PARK_GATE as GATE} from '../../packages/park.ts';
import {ensureSoftLights} from './park-light-art.ts';
export function preloadGate(scene:Phaser.Scene){
 scene.load.image('park-gate-bridge','/assets/remake-v3/map-gate-cn-christmas-bridge.webp');
 scene.load.image('park-gate-columns','/assets/remake-v3/map-gate-cn-v3-columns.webp');
}
export class ParkGate{
 parts:Phaser.GameObjects.Image[]=[];glows:Phaser.GameObjects.Image[]=[];
 reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
 constructor(private scene:Phaser.Scene){
  const source=scene.textures.get('park-gate-bridge').getSourceImage(),height=GATE.width*source.height/source.width;
  ensureSoftLights(scene);
  for(const part of ['columns','bridge'])this.parts.push(scene.add.image(GATE.x,GATE.y,'park-gate-'+part).setOrigin(.5,.99).setDisplaySize(GATE.width,height).setDepth(GATE.y+(part==='bridge'?220:0)));
  for(const u of [.19,.81])this.glows.push(scene.add.image(GATE.x+(u-.5)*GATE.width,GATE.y-(.99-.18)*height,'park-soft-halo').setDisplaySize(130,155).setDepth(GATE.y+221).setAlpha(.24).setBlendMode(Phaser.BlendModes.ADD));
 }
 update(time:number){
  const v=this.scene.cameras.main.worldView,visible=GATE.x+700>v.x&&GATE.x-700<v.right&&GATE.y>v.y-40&&GATE.y-900<v.bottom;
  const changed=this.parts[0].visible!==visible;
  for(const p of this.parts)p.setVisible(visible);
  for(const l of this.glows)l.setVisible(visible).setAlpha(this.reduced?.24:.23+Math.sin(time/1900)*.01);
  return changed;
 }
}
