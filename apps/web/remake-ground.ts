import type Phaser from 'phaser';
import {WORLD_SIZE} from '../../packages/park.ts';

import {decodeImage} from './image-loading.ts';
import {onSceneDispose} from './scene-lifetime.ts';
const CHUNK=512;
export const GROUND_BASE='remake-ground-wide-v1';
const SOUTH_APRON=420;
// Use the camera's world area, independent of device pixel ratio and tile
// crossings. A full-width panorama should never enqueue the entire HD map.
export const HD_VIEW_AREA=28*CHUNK*CHUNK;
const FIRST_VIEW_WAIT=900;
const RETRY_DELAYS=[900,3500];
type Region={x:number;y:number;width:number;height:number};
type Chunk={key:string;image:Phaser.GameObjects.Image};
type Tile={key:string;x:number;y:number};
export function preloadGround(scene:Phaser.Scene){
  scene.load.image(GROUND_BASE,'/assets/park-entry-v1/ground.webp');
}
// Generated ground contains landscaping and paving only. Structures, guests,
// lights, rides, train and rails all remain independent interactive layers.
export class IllustratedGround{
 chunks=new Map<string,Chunk>();groves:never[]=[];masks:never[]=[];lastCull=-Infinity;ready=false;range='';cacheLimit=32;
 private pending=new Map<string,Promise<void>>();private wanted=new Set<string>();private photo=new Map<string,number>();private disposed=false;
 private retries=new Map<string,Tile&{attempt:number;at:number}>();
 private readyTimer?:ReturnType<typeof setTimeout>;
 private active=0;private loaders:(()=>void)[]=[];private uploads:(()=>void)[]=[];private uploadFrame=0;private failed=new Set<string>();
 private abort=new AbortController();
 constructor(private scene:Phaser.Scene){
  // The same terrain master as the HD tiles, with a snowy forest continuing
  // below the gate. This stays behind streaming tiles and contains no rides.
  scene.add.image(0,0,GROUND_BASE).setOrigin(0)
    .setDisplaySize(WORLD_SIZE,WORLD_SIZE+SOUTH_APRON).setDepth(-1000.5);
  onSceneDispose(scene,()=>{
   this.disposed=true;clearTimeout(this.readyTimer);this.retries.clear();
   this.abort.abort();cancelAnimationFrame(this.uploadFrame);this.uploadFrame=0;
   while(this.uploads.length)this.uploads.shift()!();
   this.pump();
   for(const c of this.chunks.values()){c.image.destroy();if(scene.textures.exists(c.key))scene.textures.remove(c.key);}
   this.chunks.clear();this.wanted.clear();this.photo.clear();
  });
 }
 private tiles(v:Region,margin=0){
  const out=[],last=Math.ceil(WORLD_SIZE/CHUNK)-1;
  const left=Math.max(0,Math.floor((v.x-margin)/CHUNK)),right=Math.min(last,Math.floor((v.x+v.width+margin)/CHUNK));
  const top=Math.max(0,Math.floor((v.y-margin)/CHUNK)),bottom=Math.min(last,Math.floor((v.y+v.height+margin)/CHUNK));
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)out.push({x,y,key:`remake-ground-${x}-${y}`});
  return out;
 }
 private needed(key:string){return this.wanted.has(key)||this.photo.has(key);}
 private trim(){for(const[k,c]of this.chunks){if(this.chunks.size<=this.cacheLimit)break;if(this.needed(k))continue;c.image.destroy();if(this.scene.textures.exists(k))this.scene.textures.remove(k);this.chunks.delete(k);}}
 private checkReady(fallback=false){
  if(this.disposed||this.ready||!this.range)return;
  // The full map is already drawn. HD downloads must not block entry.
  if(!fallback&&[...this.wanted].some(k=>!this.chunks.has(k)&&!this.retries.has(k))){
   this.readyTimer??=setTimeout(()=>this.checkReady(true),FIRST_VIEW_WAIT);
   return;
  }
  clearTimeout(this.readyTimer);this.ready=true;this.scene.events.emit('ground-ready');
 }
 private pump(){while(this.active<4&&this.loaders.length){this.active++;this.loaders.shift()!();}}
 private upload(run:()=>void){if(this.disposed)return Promise.resolve();return new Promise<void>((resolve,reject)=>{this.uploads.push(()=>{try{if(!this.disposed)run();resolve();}catch(error){reject(error);}});if(!this.uploadFrame){const tick=()=>{this.uploadFrame=0;/* Loading screen can batch two; walking uploads at most one per frame. */for(let i=0,budget=this.ready?1:2;i<budget&&this.uploads.length;i++)this.uploads.shift()!();if(this.uploads.length&&!this.disposed)this.uploadFrame=requestAnimationFrame(tick);};this.uploadFrame=requestAnimationFrame(tick);}});}
 private load(x:number,y:number,key:string){
  if(this.chunks.has(key)){const c=this.chunks.get(key)!;this.chunks.delete(key);this.chunks.set(key,c);return Promise.resolve();}
  const old=this.pending.get(key);if(old)return old;
  const request=new Promise<void>((resolve,reject)=>{this.loaders.push(()=>{void(async()=>{
   try{
    if(this.disposed||!this.needed(key))return resolve();
    let image:HTMLImageElement;
    try{
     image=await decodeImage(`/assets/remake-v3/ground-hd/${x}-${y}.webp`,12000,this.abort.signal);
    }catch{
     if(!this.disposed&&this.wanted.has(key)){
      const attempt=this.retries.get(key)?.attempt??0;
      const delay=RETRY_DELAYS[attempt]??60000;
      this.retries.set(key,{key,x,y,attempt:attempt+1,at:performance.now()+delay});
     }
     // A photograph still requires every HD tile, so let its caller retry.
     return reject(new Error('高清地图还没加载好，请稍后再拍。'));
    }
    this.retries.delete(key);
    await this.upload(()=>{
     if(!this.needed(key))return;
     this.scene.textures.addImage(key,image);
     const top=y*CHUNK-2;
     const view=this.scene.add.image(x*CHUNK-2,top,key).setOrigin(0).setDepth(-1000);
     // The last row is edge-padded to 516px. Reveal the apron below it.
     if(top+image.height>WORLD_SIZE)view.setCrop(0,0,image.width,WORLD_SIZE-top);
     this.chunks.set(key,{key,image:view});
     this.trim();
    });
    resolve();
   }catch(error){if(!this.disposed&&this.needed(key)&&!this.failed.has(key)){this.failed.add(key);this.scene.events.emit('ground-error',error);}reject(error);}
   finally{this.active--;this.pump();}
  })();});}).finally(()=>{this.pending.delete(key);this.checkReady();});
  this.pending.set(key,request);this.pump();return request;
 }
 retryVisible(){
  for(const tile of this.retries.values())tile.at=0;
  this.lastCull=-Infinity;
 }
 update(_player?:{x:number;y:number}){
  const now=this.scene.time.now,camera=this.scene.cameras.main,v=camera.worldView;
  if(now-this.lastCull<150||!v.width||!v.height)return;
  // worldView comes from the last preRender. Skip stale intermediate zooms
  // rather than streaming tiles we will immediately discard on the next frame.
  if(Math.abs(camera.displayWidth-v.width)>v.width*.01)return;
  this.lastCull=now;
  // Keep a short lookahead for walking. Photos pin their own HD tiles
  // through prepareRegion even when the live camera is showing the panorama.
  const tiles=v.width*v.height>HD_VIEW_AREA?[]:this.tiles(v,128);
  const range=tiles.length?tiles[0].key+'/'+tiles[tiles.length-1].key:'wide';
  if(range!==this.range){
   this.range=range;
   this.wanted=new Set(tiles.map(t=>t.key));
   for(const key of this.retries.keys())if(!this.wanted.has(key))this.retries.delete(key);
   // Put the visitor's feet and the gate ahead of the outer buffer tiles.
   const distance=(t:Tile)=>Math.hypot((t.x+.5)*CHUNK-v.centerX,(t.y+.5)*CHUNK-v.centerY);
   tiles.sort((a,b)=>distance(a)-distance(b));
   for(const t of tiles)if(!this.failed.has(t.key)&&!this.retries.has(t.key))void this.load(t.x,t.y,t.key).catch(()=>{});
   for(const[k,c]of this.chunks)c.image.setVisible(this.needed(k));
   this.trim();
   this.checkReady();
  }
  for(const t of this.retries.values()){
   if(t.at>performance.now()||this.pending.has(t.key))continue;
   void this.load(t.x,t.y,t.key).catch(()=>{});
  }
 }
 async prepareRegion(region:Region){
  const tiles=this.tiles(region);
  for(const {key} of tiles){
   this.photo.set(key,(this.photo.get(key)||0)+1);
   this.chunks.get(key)?.image.setVisible(true);
  }
  let released=false;
  const release=()=>{
   if(released)return;
   released=true;
   for(const {key} of tiles){
    const count=this.photo.get(key)||0;
    if(count>1)this.photo.set(key,count-1);else this.photo.delete(key);
    this.chunks.get(key)?.image.setVisible(this.needed(key));
   }
   this.trim();
  };
  try{
   for(let i=0;i<tiles.length;i+=5)await Promise.all(tiles.slice(i,i+5).map(t=>this.load(t.x,t.y,t.key)));
   return release;
  }catch(error){release();throw error;}
 }
}
export {drawRemakeRail} from './rail-art.ts';
