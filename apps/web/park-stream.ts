import Phaser from 'phaser';
import {KIOSK_SITES, PARK_RAIL_STATION, RIDES, WALK_SPEED, WORLD_SIZE} from '../../packages/park.ts';
import {costumeTexture} from '../../packages/costumes.ts';
import {decodeImage} from './image-loading.ts';
import {onSceneDispose} from './scene-lifetime.ts';
import {STALL_HOSTS} from './stall-hosts.ts';
import {COCOA_REST} from './park-secrets.ts';
import {BAND_KINDS} from './park-renewal-layout.ts';
import {ICE_SKATING_KINDS} from './ice-skating.ts';
import type {Placed} from './park-environment.ts';
import type {CarnivalScenery} from './scenery.ts';
import {PANORAMA,PARK_SKY_TOP} from './park-night-sky.ts';
import {GROUND_BASE,HD_VIEW_AREA} from './remake-ground.ts';
import atlas from './park-previews.json';

const PREVIEW='park-entry-preview';
const originals:Record<string,{url:string;frame:number;width:number;height:number}>={
  ...atlas.items,
  [GROUND_BASE]:{url:'/assets/remake-v3/ground-wide-v1.webp',frame:0,width:1840,height:1978},
};
type Point={x:number;y:number};
type Area=Point&{width:number;height:number};
type Peer={view:Point;show:boolean;actor:{costume?:number;gesture?:{action:string}};skating:boolean};
type Site=Area&{keys:string[]};
const ferris=['ferris-wheel','ferris-stand','ferris-cabin'];
const carousel=['carousel-canopy','carousel-base','carousel-horse','carousel-column'];
const band=BAND_KINDS.map(k=>'band-'+k);
const skaters=ICE_SKATING_KINDS.map(k=>'ice-skating-'+k);

// Use the original aspect ratio even while the preview has rounded pixel
// dimensions. Ride mounts, light maps and collision anchors must stay put.
export function artRatio(image:Phaser.GameObjects.Image){
  const size=originals[image.texture.key]??image;
  return size.height/size.width;
}

export function preloadPreviews(scene:Phaser.Scene){
  scene.load.image(PREVIEW,'/assets/park-entry-v1/preview.webp?v='+atlas.version);
}

export function hasParkPreview(key:string){
  return Object.hasOwn(atlas.items,key);
}

// The previews have the same frame layout as the original sheets. Every
// costume, direction and attraction is drawable even if a request fails.
function installPreviews(scene:Phaser.Scene,loaded:Set<string>){
  const textures=scene.textures;
  const sheet=textures.get(PREVIEW).getSourceImage() as HTMLImageElement;
  for(const [key,{x,y,w,h,frame,width}] of Object.entries(atlas.items)){
    if(textures.exists(key)){loaded.add(key);continue;}
    const canvas=document.createElement('canvas');
    canvas.width=w;
    canvas.height=h;
    canvas.getContext('2d')!.drawImage(sheet,x,y,w,h,0,0,w,h);
    const texture=textures.create(key,canvas)!;
    if(frame)textures.addSpriteSheet(key,texture,{frameWidth:frame*w/width});
    else texture.add('__BASE',0,0,0,w,h);
  }
  textures.remove(PREVIEW);
}

function replaceImages(list:Phaser.GameObjects.GameObject[],previous:Phaser.Textures.Texture,key:string){
  for(const item of list){
    if(item instanceof Phaser.GameObjects.Container)replaceImages(item.list,previous,key);
    if(!(item instanceof Phaser.GameObjects.Image)||item.texture!==previous)continue;
    const {displayWidth,displayHeight,frame}=item;
    item.setCrop().setTexture(key,frame.name).setDisplaySize(displayWidth,displayHeight);
    item.emit('park-art-ready');
  }
}

function distance(view:Area,site:Area){
  return Math.hypot(
    Math.max(site.x-view.x-view.width,view.x-site.x-site.width,0),
    Math.max(site.y-view.y-view.height,view.y-site.y-site.height,0)
  );
}

function around(point:Point,radius:number):Area{
  return {x:point.x-radius,y:point.y-radius,width:radius*2,height:radius*2};
}

// Limit concurrent decodes and stagger uploads across frames. New camera
// positions replace obsolete queued work. Only the two active requests finish.
export class ParkStream{
  private sites:Site[]=[];
  private loaded=new Set<string>();
  private running=new Map<string,Promise<void>>();
  private priorities=new Map<string,number>();
  private retries=new Map<string,{attempt:number;at:number}>();
  private abort=new AbortController();
  private nextScan=0;
  private lastPoint?:Point;
  private nextUpload:Promise<void>=Promise.resolve();

  constructor(private scene:Phaser.Scene){
    installPreviews(scene,this.loaded);
    onSceneDispose(scene,()=>{
      this.abort.abort();
      this.priorities.clear();
    });
  }

  locate(objects:Placed[]){
    for(const o of objects){
      const key=o.image.texture.key;
      if(!originals[key])continue;
      this.sites.push({x:o.x-o.width/2,y:o.top,width:o.width,height:o.bottom-o.top,keys:[key]});
    }
    const {ferris:wheel,carousel:horses,lake}=RIDES;
    this.sites.push(
      {x:wheel.x-480,y:wheel.y-1100,width:960,height:1170,keys:ferris},
      {x:horses.x-550,y:horses.y-930,width:1100,height:1000,keys:carousel},
      {x:lake.x-700,y:lake.y-470,width:1400,height:760,keys:['winter-ice-rink']},
      {...around(PARK_RAIL_STATION,225),keys:['park-station']},
      {x:0,y:PARK_SKY_TOP,width:WORLD_SIZE,height:1450,keys:[PANORAMA]}
    );
  }

  private async load(key:string){
    const {url,frame,width,height}=originals[key];
    const image=await decodeImage(url,15000,this.abort.signal);
    if(image.naturalWidth!==width||image.naturalHeight!==height)throw Error('Unexpected texture dimensions: '+key);
    const upload=this.nextUpload.then(()=>new Promise<void>(done=>requestAnimationFrame(()=>done())));
    this.nextUpload=upload;
    await upload;
    if(this.abort.signal.aborted)return;
    // Register the decoded original first. A failed decode/upload leaves the
    // entire existing frame set and its game objects usable.
    const textures=this.scene.textures;
    const temporary='full-'+key;
    const full=frame?textures.addSpriteSheet(temporary,image,{frameWidth:frame}):textures.addImage(temporary,image);
    if(!full)throw Error('Texture upload failed: '+key);
    const previous=textures.get(key);
    textures.renameTexture(key,'preview-'+key);
    textures.renameTexture(temporary,key);
    replaceImages(this.scene.children.getChildren(),previous,key);
    textures.remove(previous);
    this.loaded.add(key);
    this.retries.delete(key);
  }

  private request(key:string){
    const current=this.running.get(key);
    if(current)return current;
    const task=this.load(key).catch(error=>{
      if(!this.abort.signal.aborted){
        const attempt=(this.retries.get(key)?.attempt??0)+1;
        const delay=attempt===1?900:attempt===2?3500:60000;
        this.retries.set(key,{attempt,at:performance.now()+delay});
      }
      throw error;
    }).finally(()=>{
      this.running.delete(key);
      this.pump();
    });
    this.running.set(key,task);
    return task;
  }

  private pump(){
    if(this.abort.signal.aborted||document.hidden)return;
    while(this.running.size<2){
      let next='',best=Infinity;
      for(const [key,priority] of this.priorities){
        if(priority>=best||this.loaded.has(key)||this.running.has(key))continue;
        if((this.retries.get(key)?.at??0)>performance.now())continue;
        next=key;
        best=priority;
      }
      if(!next)break;
      this.priorities.delete(next);
      void this.request(next).catch(()=>{}); // The next scan will retry while still in range.
    }
  }

  private want(key:string,priority:number){
    if(this.loaded.has(key)||!originals[key])return;
    if(priority<(this.priorities.get(key)??Infinity))this.priorities.set(key,priority);
  }

  retryVisible(){
    this.retries.clear();
    this.nextScan=0;
  }

  // Use the entrance animation to sharpen residents immediately in front
  // of us. Never wait on them to let the visitor enter.
  warmEntrance(player:Point,scenery:CarnivalScenery){
    const view=this.scene.cameras.main.worldView;
    for(const r of scenery.residents){
      if(r.person&&view.contains(r.view.x,r.view.y)&&Math.hypot(player.x-r.view.x,player.y-r.view.y)<480)
        this.want(r.actor.baseKey,1);
    }
    this.pump();
  }

  // Require HD for the subject and people. An unrelated booth at the
  // edge of the shot can retain its preview if its download has failed.
  async preparePhoto(spot:string|undefined,bodies:Phaser.GameObjects.Image[]){
    const keys=new Set(bodies.map(body=>body.texture.key));
    if(spot==='ferris')for(const key of ferris)keys.add(key);
    if(spot==='tree'||spot==='castle')keys.add(spot);
    const deadline=performance.now()+15000;
    for(const key of keys){
      if(!originals[key]||this.loaded.has(key))continue;
      if(this.abort.signal.aborted)throw Error('园区已关闭，请重新入园后拍照。');
      const remaining=deadline-performance.now();
      if(remaining<=0)throw Error('景点高清画面还没加载好，请稍后再拍。');
      let timeout:ReturnType<typeof setTimeout>|undefined;
      try{
        await Promise.race([this.request(key),new Promise<never>((_,reject)=>{timeout=setTimeout(reject,remaining);})]);
      }
      catch{throw Error('景点高清画面还没加载好，请稍后再拍。');}
      finally{clearTimeout(timeout);}
    }
  }

  update(time:number,player:Point,goal:Point|null,costume:number,scenery:CarnivalScenery,peers:Iterable<Peer>){
    if(time<this.nextScan||document.hidden)return;
    this.nextScan=time+160;
    const camera=this.scene.cameras.main.worldView;
    if(!camera.width||!camera.height)return;
    this.priorities.clear();
    const wide=camera.width*camera.height>HD_VIEW_AREA;
    if(wide)this.want(GROUND_BASE,1);
    // In a panorama, retain previews on the horizon. A wide shot must not
    // turn into a request for every attraction in the park.
    const view=wide?around(player,1100):camera;
    const dx=player.x-(this.lastPoint?.x??player.x);
    const dy=player.y-(this.lastPoint?.y??player.y);
    this.lastPoint={x:player.x,y:player.y};
    const moved=Math.hypot(dx,dy);
    const lead=moved>1?2.5*WALK_SPEED/moved:0;
    const ahead={x:view.x+dx*lead,y:view.y+dy*lead,width:view.width,height:view.height};
    const destination=goal&&around(goal,340);
    const score=(site:Area)=>{
      if(distance(view,site)<80)return 2;
      if(destination&&distance(destination,site)===0)return 3;
      if(lead&&distance(ahead,site)<100)return 4;
      return Infinity;
    };
    for(const site of this.sites){
      const priority=score(site);
      for(const key of site.keys)this.want(key,priority);
    }
    for(const [i,host] of STALL_HOSTS.entries()){
      const priority=score(around(KIOSK_SITES[i].npc,145));
      this.want(host.key+'-idle',priority);
      this.want(host.key+'-wave',priority+1);
    }
    const ice=score(around(RIDES.lake,550));
    this.want(costumeTexture(costume,'skate'),ice);
    for(const key of skaters)this.want(key,ice+1);
    const stage=score(around(RIDES.stage,350));
    for(const key of band)this.want(key,stage);
    this.want(costumeTexture(costume,'cocoa'),score(around(COCOA_REST.bench,170)));
    for(const resident of scenery.residents){
      if(resident.person)this.want(resident.actor.baseKey,score(around(resident.view,120))+1);
    }
    const visitor=(index:number,showWave:boolean)=>{
      this.want(costumeTexture(index,'idle'),0);
      this.want(costumeTexture(index,'walk'),1);
      if(showWave)this.want(costumeTexture(index,'wave'),2);
    };
    visitor(costume,true);
    for(const peer of peers){
      if(!peer.show||peer.actor.costume===undefined||distance(view,around(peer.view,100))>100)continue;
      if(peer.skating)this.want(costumeTexture(peer.actor.costume,'skate'),1);
      else visitor(peer.actor.costume,peer.actor.gesture?.action==='wave');
    }
    this.pump();
  }
}
