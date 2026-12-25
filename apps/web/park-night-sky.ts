import type Phaser from 'phaser';
import {WORLD_SIZE} from '../../packages/park.ts';

export const PARK_SKY_TOP=-1100;
const SKY_HEIGHT=1450;
export const PANORAMA='park-north-snow-mountains-v1';
const FALLBACK='park-night-gradient';
const SEAM='park-north-forest-feather';
const SEAM_TOP=-5,SEAM_HEIGHT=64;

/** The panorama is anchored to the map and stays behind the park and effects. */
export function installNightSky(scene:Phaser.Scene){
 const key=scene.textures.exists(PANORAMA)?PANORAMA:FALLBACK;
 if(key===FALLBACK&&!scene.textures.exists(key)){
  const texture=scene.textures.createCanvas(key,2,64)!,ctx=texture.getContext();
  const sky=ctx.createLinearGradient(0,0,0,64);
  sky.addColorStop(0,'#15243e');sky.addColorStop(1,'#31496b');
  ctx.fillStyle=sky;ctx.fillRect(0,0,2,64);texture.refresh();
 }
 const sky=scene.add.image(0,PARK_SKY_TOP,key).setOrigin(0).setDisplaySize(WORLD_SIZE,SKY_HEIGHT).setDepth(-1001);
 if(key===FALLBACK)return;
 // The painted ground starts on a straight tile edge. Blend only that edge
 // using the exact same part of the backdrop; the rest of each tree stays sharp.
 const drawSeam=()=>{
  const art=scene.textures.get(PANORAMA).getSourceImage() as HTMLImageElement;
  const y=(SEAM_TOP-PARK_SKY_TOP)*art.height/SKY_HEIGHT,span=SEAM_HEIGHT*art.height/SKY_HEIGHT;
  const strip=scene.textures.exists(SEAM)?scene.textures.get(SEAM) as Phaser.Textures.CanvasTexture:
    scene.textures.createCanvas(SEAM,1920,Math.ceil(640*SEAM_HEIGHT/SKY_HEIGHT))!;
  const ctx=strip.getContext(),h=strip.height;
  ctx.globalCompositeOperation='source-over';
  ctx.drawImage(art,0,y,art.width,span,0,0,strip.width,h);
  const feather=ctx.createLinearGradient(0,0,0,h);
  feather.addColorStop(0,'#fff');feather.addColorStop(.07,'#fff');
  feather.addColorStop(.30,'rgba(255,255,255,.76)');feather.addColorStop(.70,'rgba(255,255,255,.16)');
  feather.addColorStop(1,'rgba(255,255,255,0)');
  ctx.globalCompositeOperation='destination-in';ctx.fillStyle=feather;ctx.fillRect(0,0,strip.width,h);strip.refresh();
 };
 drawSeam();
 sky.once('park-art-ready',drawSeam);
 scene.add.image(0,SEAM_TOP,SEAM).setOrigin(0).setDisplaySize(WORLD_SIZE,SEAM_HEIGHT).setDepth(-999.9);
}
