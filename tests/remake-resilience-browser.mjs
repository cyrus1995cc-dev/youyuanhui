import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {base,installPark} from './isolated-park.mjs';

// Run after pnpm build. No real session, server or database is needed.
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
try{
 const context=await browser.newContext({viewport:{width:390,height:760},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await installPark(context,{pieces:['A','C'],restore:false});
 await context.addInitScript(()=>{
  for(const key of ['localStorage','sessionStorage'])Object.defineProperty(window,key,{get(){throw new DOMException('blocked','SecurityError');}});
  Object.defineProperty(AbortSignal,'timeout',{value:undefined});
  // A slow first camera frame used to put the game to sleep behind the gate.
  const raf=requestAnimationFrame;
  window.requestAnimationFrame=fn=>{
   if(!window.__delayed&&window.__carnivalWorld?.scene?.self){
    window.__delayed=true;
    return raf(()=>setTimeout(()=>raf(fn),350));
   }
   return raf(fn);
  };
 });
 const errors=[],requests=new Map();
 let blocked=true,allowHD;
 const hold=new Promise(resolve=>{allowHD=resolve;});
 let first;
 await context.route('**/ground-hd/*.webp',async route=>{
  const url=route.request().url();
  first??=url;
  const count=(requests.get(url)||0)+1;
  requests.set(url,count);
  if((url===first&&count===1)||(blocked&&url.endsWith('/0-0.webp')))return route.fulfill({status:503});
  await hold;
  await route.fallback();
 });
 const page=await context.newPage();
 const button=name=>page.getByRole('button',{name,exact:true});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400&&!(r.status()===503&&r.url().includes('/ground-hd/')))errors.push(r.status()+' '+r.url());});
 let profiles=0;
 page.on('request',r=>{if(r.url()===base+'/api/me')profiles++;});
 await page.goto(base);
 await page.getByLabel('实名登录哟~').fill('弱网验收');
 await button('带上好运，出发').tap();
 await page.waitForFunction(()=>{
  const c=window.__carnivalWorld;
  return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;
 },undefined,{timeout:18000});
 const where=await page.evaluate(()=>{
  const c=window.__carnivalWorld,g=c.scene.environment.ground;
  return {position:c.getPosition(),delayed:window.__delayed,loaded:g.chunks.size,pending:g.pending.size};
 });
 assert.ok(where.delayed&&first&&where.pending>0);
 assert.equal(where.loaded,0);
 await page.keyboard.down('ArrowUp');
 await page.waitForFunction(p=>Math.abs(window.__carnivalWorld.getPosition().y-p.y)>12,where.position,{timeout:3000});
 await page.keyboard.up('ArrowUp');
 allowHD();
 await page.waitForFunction(()=>{
  const g=window.__carnivalWorld.scene.environment.ground;
  return !g.pending.size&&g.wanted.size>0&&[...g.wanted].every(k=>g.chunks.has(k));
 },undefined,{timeout:9000});
 assert.equal(requests.get(first),2);
 console.log('PASS slow entry, restricted storage, movement on base map and HD retry');

 // A photo must wait for HD. A failed download must not pause the park.
 const photo=async()=>page.evaluate(async()=>{
  const g=window.__carnivalWorld.scene.environment.ground;
  const region={x:5,y:5,width:10,height:10},key='remake-ground-0-0';
  try{
   const [releaseA,releaseB]=await Promise.all([g.prepareRegion(region),g.prepareRegion(region)]);
   releaseA();releaseA();
   const pinned=g.chunks.get(key).image.visible;
   releaseB();
   return {pinned,visible:g.chunks.get(key).image.visible,pins:g.photo.size};
  }catch(error){return {error:error.message,pins:g.photo.size};}
 });
 const failed=await photo();
 assert.match(failed.error,/高清地图/);assert.equal(failed.pins,0);
 blocked=false;
 assert.deepEqual(await photo(),{pinned:true,visible:false,pins:0});
 assert.equal(await page.locator('.world-recovery').count(),0);
 console.log('PASS photo retry and overlapping HD captures');

 await button('我的拼图').tap();
 const download=async full=>{
  if(full)await button('预览完整画面').tap();
  await button('放大欣赏').tap();
  assert.equal(await page.locator('.puzzle-download-notice').count(),0);
  const event=page.waitForEvent('download',{timeout:6000});
  await button('下载拼图').tap();
  const file=await event;
  assert.equal(file.suggestedFilename(),full?'九吨双旦拼图完整预览.png':'九吨双旦拼图.png');
  const png=await readFile(await file.path());
  const quadrants=await page.evaluate(async encoded=>{
   const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();
   const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
   const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
   const colors=[[125,125],[925,125],[125,725],[925,725]].map(([x,y])=>{
    const pixels=ctx.getImageData(x,y,90,90).data;
    return new Set(new Uint32Array(pixels.buffer)).size;
   });
   return {w:image.width,h:image.height,colors};
  },png.toString('base64'));
  assert.deepEqual([quadrants.w,quadrants.h],[1600,1200]);
  assert.deepEqual(quadrants.colors.map(n=>n>100),[true,full,true,full]);
  await page.keyboard.press('Escape');
  await page.locator('.puzzle-viewer').waitFor({state:'detached'});
  assert.equal(await page.locator('.holiday-collection').count(),1);
 };
 await download(false);await download(true);await page.keyboard.press('Escape');
 console.log('PASS both 1600x1200 puzzle downloads and dialog navigation');

 const initial=profiles;
 await page.evaluate(()=>{
  Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));
  const now=Date.now;Date.now=()=>now()+25000;
 });
 await page.waitForTimeout(200);
 assert.equal(profiles,initial);
 const resumed=page.waitForResponse(base+'/api/me',{timeout:3000});
 await page.evaluate(()=>{
  delete document.hidden;
  document.dispatchEvent(new Event('visibilitychange'));document.dispatchEvent(new Event('visibilitychange'));
 });
 await resumed;
 await page.waitForTimeout(200);assert.equal(profiles,initial+1);
 assert.equal(await page.locator('.world-recovery').count(),0);
 console.log('PASS one overdue refresh on foreground');

 await page.evaluate(()=>{
  const s=window.__carnivalWorld.scene;
  s.receive({players:[2,3].map((id,i)=>({id:String(id),name:'同事'+id,x:s.position.x,y:s.position.y+40+i*55,
   color:id,costume:id,rev:1,busy:false})),remove:[]});
 });
 await page.waitForFunction(()=>{
  const s=window.__carnivalWorld.scene;
  return s.avatars.size===2&&[...s.avatars.values()].every(a=>a.view.visible&&a.view.depth<s.self.depth);
 },undefined,{timeout:2500});
 await page.evaluate(()=>window.__carnivalWorld.scene.receive({players:[],remove:['2','3']}));
 await page.waitForFunction(()=>{
  const s=window.__carnivalWorld.scene;
  return s.self.depth===s.self.y+1;
 },undefined,{timeout:2500});
 console.log('PASS local avatar remains visible in a group and returns to normal depth');

 const gpu=await page.evaluate(async()=>{
  const s=window.__carnivalWorld.scene,g=s.environment.ground,add=s.textures.addImage;
  s.textures.addImage=function(key,...args){
   if(key==='remake-ground-10-0')throw new Error('Injected texture upload failure');
   return add.call(this,key,...args);
  };
  try{await g.prepareRegion({x:5500,y:0,width:1,height:1});return false;}
  catch{return g.photo.size===0;}
  finally{s.textures.addImage=add;}
 });
 assert.ok(gpu);await page.locator('.world-recovery').waitFor({timeout:2000});
 assert.deepEqual(errors,[]);
 console.log('PASS graphics upload errors still offer recovery');
}finally{await browser.close();}
