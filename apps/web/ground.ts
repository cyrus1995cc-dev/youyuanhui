import Phaser from 'phaser';
import { WORLD_SIZE } from '../../packages/park.ts';
import { LANDSCAPE_DEPTH } from '../../packages/landscape-depth.ts';
import { PARK_THEME } from './park-theme.ts';
const CHUNK=512, RESOLUTION=.75, BLEED=1/RESOLUTION;
type Chunk={key:string;request:HTMLImageElement;image?:Phaser.GameObjects.Image;foreground:Phaser.GameObjects.Image[];foregroundKeys:string[]};
// Tiles are pre-sliced with a one-pixel bleed. Fetch/decode/upload only nearby
// tiles; no full-world landscape texture or offscreen tile lives on the GPU.
export class ParkGround {
  chunks=new Map<string,Chunk>();range='';disposed=false;ready=false;
  masks=LANDSCAPE_DEPTH.map(shape=>({shape}));
  constructor(private scene:Phaser.Scene){
    scene.events.once('shutdown',()=>{this.disposed=true;for(const c of this.chunks.values())this.release(c);this.chunks.clear();});
  }
  update(){
    const view=this.scene.cameras.main.worldView;
    const minX=Math.max(0,Math.floor(view.x/CHUNK)-1),maxX=Math.min(Math.ceil(WORLD_SIZE/CHUNK)-1,Math.floor(view.right/CHUNK)+1);
    const minY=Math.max(0,Math.floor(view.y/CHUNK)-1),maxY=Math.min(Math.ceil(WORLD_SIZE/CHUNK)-1,Math.floor(view.bottom/CHUNK)+1);
    const range=`${minX},${maxX},${minY},${maxY}`;if(range===this.range)return;this.range=range;
    const current=new Set<string>();
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){const key=`garden-ground-${x}-${y}`;current.add(key);if(!this.chunks.has(key))this.make(key,x,y);}
    for(const [key,chunk]of this.chunks)if(!current.has(key)){this.release(chunk);this.chunks.delete(key);}
  }
  private release(chunk:Chunk){
    chunk.request.onload=null;chunk.request.onerror=null;chunk.image?.destroy();for(const f of chunk.foreground)f.destroy();
    for(const key of [chunk.key,...chunk.foregroundKeys])if(this.scene.textures.exists(key))this.scene.textures.remove(key);
  }
  private make(key:string,x:number,y:number){
    const request=new Image(),chunk:Chunk={key,request,foreground:[],foregroundKeys:[]};this.chunks.set(key,chunk);
    request.onload=()=>{
      if(this.disposed||this.chunks.get(key)!==chunk)return;
      this.scene.textures.addImage(key,request);
      chunk.image=this.scene.add.image(x*CHUNK-BLEED,y*CHUNK-BLEED,key).setOrigin(0).setDisplaySize(CHUNK+BLEED*2,CHUNK+BLEED*2).setDepth(-1000).setTint(PARK_THEME.ground);
      for(const {shape} of this.masks)if(shape.bounds.right>x*CHUNK&&shape.bounds.left<(x+1)*CHUNK&&shape.bounds.bottom>y*CHUNK&&shape.bounds.top<(y+1)*CHUNK){
        // Bake the traced silhouette into a small transparent tile. Phaser 4's
        // GeometryMask is Canvas-only; explicit pixels also avoid per-frame
        // WebGL mask/filter passes. Evict these textures with their ground tile.
        const foregroundKey=`${key}-${shape.id}`,texture=this.scene.textures.createCanvas(foregroundKey,request.width,request.height)!;
        const ctx=texture.getContext(),tileX=x*CHUNK-BLEED,tileY=y*CHUNK-BLEED;
        const factor=request.width/(CHUNK+BLEED*2);
        ctx.save();ctx.beginPath();
        shape.points.forEach((p,i)=>{const px=(p.x-tileX)*factor,py=(p.y-tileY)*factor;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});
        ctx.closePath();ctx.clip();ctx.drawImage(request,0,0);ctx.restore();texture.refresh();
        chunk.foregroundKeys.push(foregroundKey);
        chunk.foreground.push(this.scene.add.image(tileX,tileY,foregroundKey).setOrigin(0).setDisplaySize(CHUNK+BLEED*2,CHUNK+BLEED*2).setDepth(shape.depth).setTint(PARK_THEME.ground));
      }
      if(!this.ready&&[...this.chunks.values()].every(c=>c.image)){
        this.ready=true;this.scene.events.emit('ground-ready');
      }
    };
    request.onerror=()=>{if(this.chunks.get(key)===chunk){this.chunks.delete(key);this.range='';}};
    request.src=`/assets/park-v7/terrain/${x}-${y}.webp`;
  }
}
