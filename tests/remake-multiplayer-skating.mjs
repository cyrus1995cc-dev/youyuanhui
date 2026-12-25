import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';
import { RIDES, LANDMARKS, WORLD_SIZE } from '../packages/park.ts';
import { VISITOR_LANE } from '../apps/web/ice-skating.ts';

// Run with node --import tsx, after pnpm build.
const port=Number(process.env.SKATE_QA_PORT||42892);
const host='127.0.0.1';
const url=`http://${host}:${port}`,lake=RIDES.lake,entry=LANDMARKS.find(p=>p.id==='rink');
const env={...process.env,HOST:host,PORT:String(port+1),REALTIME_PORT:String(port+2),NODE_ENV:'test',DATABASE_URL:':memory:',ADMIN_KEY:'skate-test-only'};
const children=[],logs=[],errors=[];
function launch(args){
 const child=spawn(process.execPath,args,{cwd:new URL('../',import.meta.url),env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 children.push(child);
 for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{logs.push(String(data));if(logs.length>80)logs.shift();});
 return child;
}
async function waitForServer(){
 for(let i=0;i<100;i++){
  if(children.some(p=>p.exitCode!==null))break;
  if(await fetch(url+'/api/health',{signal:AbortSignal.timeout(500)}).then(r=>r.ok).catch(()=>false))return;
  await delay(150);
 }
 throw new Error('Isolated test server did not start');
}
let browser;
try{
 launch(['--import','tsx','apps/server/index.ts']);
 launch(['node_modules/vite/bin/vite.js','preview','--host',host,'--port',String(port)]);
 await waitForServer();
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
 async function login(name,viewport,isMobile){
  const page=await browser.newPage({viewport,isMobile,hasTouch:isMobile,deviceScaleFactor:1});
  const failed=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',r=>failed.push(r.failure()?.errorText+' '+new URL(r.url()).pathname));
  page.on('response',r=>{if(r.status()>=400)failed.push(r.status()+' '+new URL(r.url()).pathname);});
  const response=await fetch(url+'/api/demo-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});
  assert.ok(response.ok);
  const {token}=await response.json();
  await page.addInitScript(token=>localStorage.setItem('jiudun-carnival-remake-session',token),token);
  await page.goto(url);
  try{await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:40000});}
  catch(error){
   const state=await page.evaluate(()=>{const c=window.__carnivalWorld;return {world:!!c,game:!!c?.game,scene:!!c?.scene,room:!!c?.room,canvas:document.querySelectorAll('canvas').length,text:document.body.innerText.slice(0,250)};});
   throw new Error(name+': '+JSON.stringify({state,failed:failed.slice(-20)}),{cause:error});
  }
  // Choose a view that fits the whole ice before walking there. The rink
  // must respect that choice on entry, during skating and on exit.
  await page.getByRole('button',{name:isMobile?'远景':'近景',exact:true}).click();
  await page.evaluate(entry=>window.__carnivalWorld.visit(entry),entry);
  await page.locator('[data-secret="skate"]').waitFor({timeout:55000});
  return page;
 }
 const desktop=await login('桌面滑冰验收',{width:1280,height:800},false);
 const mobile=await login('手机滑冰验收',{width:390,height:844},true);
 const start=async page=>{await page.locator('[data-secret="skate"]').click();await page.locator('[data-skating]').waitFor();};
 await start(desktop);await delay(850);await start(mobile);
 async function visible(page,name){
  await page.waitForFunction(name=>[...window.__carnivalWorld.scene.avatars.values()].some(a=>a.player.name===name&&a.skating&&a.view.visible&&a.actor.body.texture.key.endsWith('-skate')),name,{timeout:4500});
 }
 await Promise.all([visible(desktop,'手机滑冰验收'),visible(mobile,'桌面滑冰验收')]);
 function measure(page,name){
  return page.evaluate(async ({lane,name})=>{
   const {scene:s}=window.__carnivalWorld,read=()=>{
    const peer=[...s.avatars.values()].find(a=>a.player.name===name);
    const view=s.cameras.main.worldView;
    return {visible:!!peer?.view.visible&&peer.skating,inside:!!peer&&view.contains(peer.view.x,peer.view.y-60),
     self:!!s.skating&&s.self.visible&&view.contains(s.self.x,s.self.y-60),
     layered:!!peer&&peer.view.depth>s.environment.rink.rear.depth&&peer.view.depth<s.self.depth&&s.self.depth<s.environment.rink.front.depth,
     angle:peer?Math.atan2((peer.view.y-lane.y)/lane.ry,(peer.view.x-lane.x)/lane.rx):null,
     cameraX:view.centerX,cameraY:view.centerY,viewWidth:view.width,zoom:s.cameras.main.zoom};
   };
   const frames=[];
   for(let i=0;i<35;i++){frames.push(read());await new Promise(r=>setTimeout(r,54));}
   return frames;
  },{lane:VISITOR_LANE,name});
 }
 function check(frames,direction){
  assert.ok(frames.every(f=>f.visible&&f.inside&&f.self),'Both skaters stay on screen');
  assert.ok(frames.every(f=>f.layered),'Local skater stays above passing skaters and below the rail');
  const steps=frames.slice(1).map((f,i)=>Math.atan2(Math.sin(f.angle-frames[i].angle),Math.cos(f.angle-frames[i].angle))*direction);
  const sweep=steps.reduce((a,b)=>a+b,0),backtrack=steps.reduce((a,b)=>a+Math.max(0,-b),0);
  assert.ok(sweep>.65,`Remote player moved ${sweep.toFixed(2)} rad`);
  assert.ok(backtrack<.07,`Remote motion reversed unexpectedly by ${backtrack.toFixed(2)} rad`);
  assert.ok(Math.max(...steps)<.34,'Remote player did not jump between positions');
  const expectedX=Math.min(lake.x,WORLD_SIZE-frames[0].viewWidth/2);
  assert.ok(Math.max(...frames.map(f=>Math.hypot(f.cameraX-expectedX,f.cameraY-frames.at(-1).cameraY)))<18,'Rink focus is steady within the park bounds');
  return {sweep,backtrack};
 }
 await desktop.keyboard.press('ArrowLeft',{delay:150});
 await delay(850);
 const [desktopFrames,mobileFrames]=await Promise.all([measure(desktop,'手机滑冰验收'),measure(mobile,'桌面滑冰验收')]);
 const result={desktop:check(desktopFrames,1),mobile:check(mobileFrames,-1)};
 assert.ok(desktopFrames.every(f=>Math.abs(f.zoom-.72)<.001),'Desktop keeps close view');
 assert.ok(mobileFrames.every(f=>Math.abs(f.zoom-mobileFrames[0].zoom)<.001&&f.zoom<.25),'Phone keeps wide view');
 await desktop.getByRole('button',{name:'远景',exact:true}).click();
 await delay(1200);
 const wideFrames=await measure(desktop,'手机滑冰验收');
 check(wideFrames,1);
 assert.ok(wideFrames.every(f=>f.zoom<desktopFrames[0].zoom),'Manual switch works while skating');
 if(process.env.SKATE_QA_SHOT)await mobile.screenshot({path:process.env.SKATE_QA_SHOT});
 await desktop.locator('[data-skating]').click();
 await mobile.waitForFunction(()=>[...window.__carnivalWorld.scene.avatars.values()].some(a=>a.player.name==='桌面滑冰验收'&&!a.skating&&!a.actor.body.texture.key.endsWith('-skate')),undefined,{timeout:3500});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({...result,exit:'peer switches back to walking'},null,2));
}catch(error){
 console.error(error,errors,logs.slice(-18).join(''));process.exitCode=1;
}finally{
 await browser?.close();
 for(const child of children)child.kill();
}
