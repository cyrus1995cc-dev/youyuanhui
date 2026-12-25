import Phaser from 'phaser';
import {drawRemakeRail,preloadGround} from './remake-ground.ts';
import { PARK_BUILDINGS, PARK_PROPS, STAGE_DECK } from '../../packages/park.ts';
import { IllustratedGround } from './illustrated-ground.ts';
import { ParkRides } from './rides.ts';
import { contactShadow } from './grounded-actor.ts';
import { ParkDetails } from './park-details.ts';
import { PARK_THEME } from './park-theme.ts';
import { fadeOccluder,foregroundAlpha } from './sightlines.ts';
import {LandmarkReveal} from './landmark-reveal.ts';
import {ParkGate,preloadGate} from './park-gate.ts';
import {artRatio,ParkStream,preloadPreviews} from './park-stream.ts';
import {IceRink} from './ice-rink.ts';
import {ParkFestive} from './park-festive.ts';
import {parkAsset} from './park-architecture-art.ts';
import {CastleFireworks} from './castle-fireworks.ts';
import {RENEWAL_ASSET} from './park-renewal-layout.ts';
import {PARK_LIFE_ASSET,STALL_EXHIBITS} from './park-life-layout.ts';
import {ParkExhibits} from './park-exhibits.ts';
import {preloadCostumes} from './costumes.ts';
import {preloadArchitectureInteriors,installArchitectureInteriors} from './architecture-interiors.ts';
import {CastleLightShow} from './castle-light-show.ts';
import {installNightSky} from './park-night-sky.ts';
const castleCenter=PARK_BUILDINGS.find(p=>p.id==='castle')!;

const groundedModules=new Set(['castle','tree','gate','stage','cart','bench','balloons','gifts','snowman',...Array.from({length:6},(_,i)=>`booth-${i}`)]);
export function preloadPark(scene: Phaser.Scene) {
  preloadArchitectureInteriors(scene);
  preloadPreviews(scene);
  preloadGround(scene);
  preloadCostumes(scene);
  preloadGate(scene);
  for(const s of STALL_EXHIBITS)scene.load.spritesheet('exhibit-'+s.id,PARK_LIFE_ASSET+'stall-'+s.id+'.webp',{frameWidth:256,frameHeight:256});
  scene.load.image('festive-lamp','/assets/winter-environment-v1/lamp.webp');
  scene.load.image('cart','/assets/park-entry-v1/cart.webp');
  for(const key of ['gifts','snowman'])scene.load.image(key,parkAsset(key));
  for(const key of ['train','carriage'])scene.load.spritesheet(key,RENEWAL_ASSET+key+'.webp',{frameWidth:256,frameHeight:256});
  scene.load.image('park-wayfinding',parkAsset('wayfinding'));
  scene.load.image('park-compass',parkAsset('compass'));
  scene.load.image('snowman-hug','/assets/park-secrets-v2/snowman-hug.webp');
}
export type Placed = { prop:boolean; image: Phaser.GameObjects.Image; attachment?:Phaser.GameObjects.Image; shadow?: Phaser.GameObjects.Image; contacts?:Phaser.GameObjects.Image[]; top: number; bottom:number; width: number; x: number; y: number };
export class ParkEnvironment {
  readonly stream:ParkStream;
  ground: IllustratedGround; rides: ParkRides; objects: Placed[] = []; lastCull = 0;
  details: ParkDetails;gate:ParkGate;rink:IceRink;festive:ParkFestive;fireworks:CastleFireworks;
  exhibits:ParkExhibits;
  lightShow:CastleLightShow;
  private reveal:LandmarkReveal;
  private lastUpdate=0;
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  lights: { x: number; y: number; view: Phaser.GameObjects.Arc; phase: number }[] = [];
  constructor(private scene: Phaser.Scene) {
    this.stream=new ParkStream(scene);
    installArchitectureInteriors(scene);
    installNightSky(scene);
    this.ground = new IllustratedGround(scene);drawRemakeRail(scene);
    const facades:Phaser.GameObjects.Image[]=[];
    for (const object of [...PARK_BUILDINGS, ...PARK_PROPS]) {
      if(object.texture==='balloons'||object.texture==='gate')continue;
      const [originX,anchor]=object.origin||[.5,groundedModules.has(object.texture)?(object.kind==='prop'?.89:.85):1];
      const depth=object.id==='stage'?STAGE_DECK.y:object.y;
      const image = scene.add.image(object.x, object.y, object.texture).setOrigin(originX, anchor).setDepth(depth).setTint(PARK_THEME.building);
      const height = object.width * artRatio(image);
      image.setDisplaySize(object.width, height);
      if(object.kind!=='prop')facades.push(image);
      const shadow=contactShadow(scene,object.x+4,object.y+2,object.width*.82,Math.min(82,object.width*.10),.30).setDepth(-998);
      const contacts=object.texture==='bench'?[-1,1].flatMap(side=>[
        contactShadow(scene,object.x+side*object.width*.40,object.y+1,17,6,.72).setDepth(-997.9),
        contactShadow(scene,object.x+side*object.width*.30,object.y-7,12,4,.48).setDepth(-997.9),
      ]):undefined;
      this.objects.push({ prop:object.kind==='prop',image, shadow, contacts, top: object.y - height*anchor,bottom:object.y+height*(1-anchor), x: object.x+(.5-originX)*object.width, y: object.y, width: object.width });
    }
    this.stream.locate(this.objects);
    this.gate=new ParkGate(scene);
    this.reveal=new LandmarkReveal([...facades,...this.gate.parts],this.reduced);
    this.rink=new IceRink(scene,this.reveal);
    this.rides = new ParkRides(scene);
    this.reveal.addBarrier(this.rides.station);
    this.details = new ParkDetails(scene,this.objects,this.reduced);
    this.festive=new ParkFestive(scene,this.reduced);
    this.fireworks=new CastleFireworks(scene,this.reduced);
    this.lightShow=new CastleLightShow(scene,this.objects.find(o=>o.image.texture.key==='castle')!);
    this.exhibits=new ParkExhibits(scene,this.reduced);
    // All overhead strings now use the surveyed curbside lamp pairs.
    // Ground stars are paving decorations rather than floating labels.
    // The central plaza mosaic is painted into the continuous landscape.
  }
  update(time: number, player: { x: number; y: number },paused=false) {
    this.exhibits.update(time,player,paused);
    const rinkVisible=this.rink.image.visible,stationVisible=this.rides.station.visible;
    this.ground.update(player);this.rink.update(time); this.rides.update(time,player,paused);this.details.update(time);this.festive.update(time,player);
    this.fireworks.update(time,!paused&&Math.hypot(castleCenter.x-player.x,castleCenter.y-player.y)<1200);this.lightShow.update(this.reduced);
    let visibilityChanged=this.gate.update(time)||rinkVisible!==this.rink.image.visible||stationVisible!==this.rides.station.visible;
    if (time - this.lastCull >= 150) {
      this.lastCull = time;
      const view = this.scene.cameras.main.worldView;
      for (const object of this.objects) {
        const visible = object.x + object.width / 2 > view.x - 80 && object.x - object.width / 2 < view.right + 80 && object.bottom > view.y - 80 && object.top < view.bottom + 80;
        if(object.image.visible!==visible)visibilityChanged=true;
        object.image.setVisible(visible); object.shadow?.setVisible(visible);object.contacts?.forEach(c=>c.setVisible(visible));
      }
      for (const light of this.lights) { const visible = light.x > view.x && light.x < view.right && light.y > view.y && light.y < view.bottom; light.view.setVisible(visible); if (visible) light.view.alpha = this.reduced ? .8 : .65 + Math.sin(time / 850 + light.phase) * .25; }
    }
    // At walking speed a single visibility tick can span half an avatar.
    for(const {prop,image,attachment} of this.objects){
      if(!prop)continue;
      let target=image.visible?foregroundAlpha(image,player):1;
      if(image.visible&&attachment)target=Math.min(target,foregroundAlpha(attachment,player));
      if(image.alpha!==target)image.setAlpha(fadeOccluder(image.alpha,target,time-this.lastUpdate,paused||this.reduced||!image.visible));
    }
    this.lastUpdate=time;
    this.reveal.update(time,player,paused,visibilityChanged);
  }
}
