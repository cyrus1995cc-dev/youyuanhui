import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {WORLD_SPAWN} from '../packages/park.ts';
import {walkable} from '../packages/navigation.ts';

// Build with pnpm build or set PEER_PREVIEW_DIST to a separate Vite outDir.
// Uses real sessions/sockets in a disposable server, without changing live data.
const port=Number(process.env.PEER_QA_PORT||42923),host='127.0.0.1',url='http://'+host+':'+port;
const env={...process.env,HOST:host,PORT:String(port+1),REALTIME_PORT:String(port+2),NODE_ENV:'test',DATABASE_URL:':memory:',ADMIN_KEY:'peer-visibility-test-only'};
const root=new URL('../',import.meta.url),children=[],logs=[],errors=[];
function launch(args){
 const p=spawn(process.execPath,args,{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 children.push(p);
 for(const stream of [p.stdout,p.stderr])stream.on('data',buf=>{logs.push(String(buf));if(logs.length>32)logs.shift();});
}
const anchor=WORLD_SPAWN,far={x:anchor.x+155,y:anchor.y},near={x:anchor.x+30,y:anchor.y},across={x:anchor.x-30,y:anchor.y};
assert.ok([far,near,across].every(p=>walkable(p.x,p.y)));
let browser;
try{
 launch(['--import','tsx','apps/server/index.ts']);
 const dist=process.env.PEER_PREVIEW_DIST;
 launch(['node_modules/vite/bin/vite.js','preview','--host',host,'--port',String(port),'--strictPort',...(dist?['--outDir',dist]:[])]);
 let healthy=false;
 for(let i=0;i<100&&!healthy&&!children.some(x=>x.exitCode!==null);i++){
  healthy=await fetch(url+'/api/health',{signal:AbortSignal.timeout(500)}).then(r=>r.ok).catch(()=>false);
  if(!healthy)await wait(180);
 }
 assert.ok(healthy,'isolated preview ready');
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
 async function login(name,mobile){
  const page=await browser.newPage({viewport:mobile?{width:390,height:780}:{width:1280,height:800},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
  const response=await fetch(url+'/api/demo-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});
  assert.ok(response.ok);
  const {token}=await response.json();
  await page.addInitScript(token=>localStorage.setItem('jiudun-carnival-remake-session',token),token);
  await page.goto(url);
  await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:40000});
  return page;
 }
 const name='站着不动的同事';
 const friend=await login(name,false),position=await friend.evaluate(()=>({...window.__carnivalWorld.scene.serverPosition}));
 assert.deepEqual(position,anchor);
 const page=await login('走近的同事',true);
 async function walk(point){
  // Drive the same input as the touch joystick and verify the actual server
  // position, so the test exercises both server membership and client display.
  const reached=await page.evaluate(async target=>{
   const world=window.__carnivalWorld;
   try{
    const deadline=performance.now()+9000;
    while(performance.now()<deadline){
     const {x,y}=world.scene.serverPosition;
     const dx=target.x-x,dy=target.y-y,distance=Math.hypot(dx,dy);
     if(distance<=8)return {x,y};
     const scale=Math.max(60,distance);
     world.input={x:dx/scale,y:dy/scale};
     await new Promise(resolve=>setTimeout(resolve,50));
    }
    return world.scene.serverPosition;
   }finally{
    world.input={x:0,y:0};
   }
  },point);
  assert.ok(Math.hypot(reached.x-point.x,reached.y-point.y)<=8,JSON.stringify({point,reached}));
  await page.waitForTimeout(220);
 }
 async function sample(){
  return page.evaluate(async name=>{
   const data=[];
   for(let i=0;i<20;i++){
    const c=window.__carnivalWorld,a=[...c.scene.avatars.values()].find(p=>p.player.name===name);
    const {x,y}=c.scene.serverPosition;
    data.push({received:!!a,drawn:!!a?.view.visible,online:c.room?.connection.isOpen===true,x:a?.view.x,y:a?.view.y,selfX:x,selfY:y});
    await new Promise(r=>setTimeout(r,65));
   }
   return data;
  },name);
 }
 await walk(far);
 const initial=await sample();assert.ok(initial.every(s=>s.online&&s.received&&s.drawn));
 await walk(near);
 const close=await sample();
 const insideOldCutoff=s=>((s.selfX-position.x)/62)**2+((s.selfY-position.y)/100)**2<1;
 const stillVisible=s=>s.online&&s.received&&s.drawn&&s.x===position.x&&s.y===position.y;
 assert.ok(close.every(insideOldCutoff),'observer is inside the former hiding radius');
 assert.ok(close.every(stillVisible),'standing colleague remains visible when approached');
 await walk(across);
 const opposite=await sample();
 assert.ok(opposite.every(s=>s.selfX<position.x&&insideOldCutoff(s)&&stillVisible(s)),'colleague stays visible on the other side');
 await walk(far);
 const final=await sample();
 assert.ok(final.every(stillVisible));
 assert.deepEqual(await friend.evaluate(()=>({...window.__carnivalWorld.scene.serverPosition})),position);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({onlineAtAllSamples:true,stationaryPeer:position,samples:initial.length+close.length+opposite.length+final.length,nearVisible:close.length+opposite.length}));
}catch(error){console.error(error,errors,logs.slice(-12).join(''));process.exitCode=1;}
finally{await browser?.close();for(const child of children)child.kill();}
