import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {parkAsset} from '../apps/web/park-architecture-art.ts';
const urls:Record<string,string>=Object.fromEntries(['castle','tree','stage','cart','bench','gifts','snowman','ferris-wheel','ferris-stand','ferris-cabin','carousel-canopy','carousel-base','carousel-horse','carousel-column',...Array.from({length:6},(_,i)=>'booth-'+i)].map(key=>[key,parkAsset(key)]));
urls['festive-lamp']='/assets/winter-environment-v1/lamp.webp';
urls['park-gate-bridge']='/assets/remake-v3/map-gate-cn-christmas-bridge.webp';
urls['park-gate-columns']='/assets/remake-v3/map-gate-cn-v3-columns.webp';
urls['winter-ice-rink']='/assets/remake-v2/rink.webp';
urls['park-station']='/assets/park-renewal-v13/station.webp';
urls['park-wayfinding']=parkAsset('wayfinding');
urls['snowman-hug']='/assets/park-secrets-v2/snowman-hug.webp';
for(const key of ['train','carriage'])urls[key]='/assets/park-renewal-v13/'+key+'.webp';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{const page=await browser.newPage();await page.goto(process.env.MASK_BASE||'http://127.0.0.1:8092/');
 const result=await page.evaluate(async urls=>{
  const result:Record<string,{width:number;height:number;sourceWidth:number;sourceHeight:number;bits:string}>={};
  for(const [key,url]of Object.entries(urls)){
   const image=new Image();image.src=url;await image.decode();
   const limit=key==='train'||key==='carriage'?256:128;
   const ratio=Math.min(1,limit/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
   const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.drawImage(image,0,0,canvas.width,canvas.height);
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data,bits=new Uint8Array(Math.ceil(pixels.length/32));
   for(let i=0;i<pixels.length/4;i++)if(pixels[i*4+3]>96)bits[i>>3]|=1<<(i&7);
   result[key]={width:canvas.width,height:canvas.height,sourceWidth:image.width,sourceHeight:image.height,bits:btoa(String.fromCharCode(...bits))};
  }return result;
 },urls);
 const path=resolve(import.meta.dirname,'../apps/web/sightline-masks.json');await writeFile(path,JSON.stringify(result));console.log(Object.keys(result).length,'exact browser alpha masks saved');
}finally{await browser.close();}
