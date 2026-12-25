import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {Client,CloseCode} from '@colyseus/sdk';
import {LANDMARKS} from '../packages/park.ts';
import {decodeMotion} from '../packages/network.ts';

// pnpm build (optionally set RECONNECT_QA_DIST to test another build)
// node --import tsx tests/remake-reconnect.mjs
const port=Number(process.env.RECONNECT_QA_PORT||43851),host='127.0.0.1',url='http://'+host+':'+port;
const env={...process.env,HOST:host,PORT:String(port+1),REALTIME_PORT:String(port+2),NODE_ENV:'test',DATABASE_URL:':memory:',ADMIN_KEY:'reconnect-only'};
const children=[],logs=[],errors=[],rooms=[];
const start=args=>{
 const child=spawn(process.execPath,args,{cwd:new URL('../',import.meta.url),env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 children.push(child);
 for(const stream of [child.stdout,child.stderr])stream.on('data',b=>{logs.push(String(b));if(logs.length>16)logs.shift();});
};
const token=async name=>{
 const r=await fetch(url+'/api/demo-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});
 assert.ok(r.ok);return (await r.json()).token;
};
const rink=LANDMARKS.find(p=>p.id==='rink');
let browser;
try{
 start(['--import','tsx','apps/server/index.ts']);
 start(['node_modules/vite/bin/vite.js','preview','--host',host,'--port',String(port),'--strictPort','--outDir',process.env.RECONNECT_QA_DIST||'dist/web']);
 let ready=false;
 for(let i=0;i<100;i++){
  assert.ok(children.every(c=>c.exitCode===null));
  ready=await fetch(url+'/api/health',{signal:AbortSignal.timeout(500)}).then(r=>r.ok).catch(()=>false);
  if(ready)break;
  await delay(170);
 }
 assert.ok(ready&&children.every(c=>c.exitCode===null),'isolated server ready');
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
 const ticket=await token('重连测试');
 const login=async ticket=>{
  const page=await browser.newPage({viewport:{width:720,height:690},deviceScaleFactor:1,reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(ticket=>{localStorage.setItem('jiudun-carnival-remake-session',ticket);localStorage.setItem('jiudun-remake-view-step','-6');},ticket);
  await page.goto(url);
  await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:40000});
  await page.evaluate(point=>{const c=window.__carnivalWorld;
    window.__reconnectLog={online:0,drops:0,rejoins:0,left:0};
    c.room.onDrop(()=>window.__reconnectLog.drops++);
    c.room.onReconnect(()=>window.__reconnectLog.rejoins++);
    c.room.onLeave(code=>{window.__reconnectLog.left=code;});
    const online=c.ui.onOnline;c.ui.onOnline=n=>{window.__reconnectLog.online=n;online(n);};
    c.visit(point);
  },rink);
  return page;
 };
 const [a,b]=await Promise.all([login(ticket),login(await token('场边同事'))]);
 await Promise.all([a,b].map(page=>page.locator('[data-secret="skate"]').waitFor({timeout:60000})));
 const state=page=>page.evaluate(()=>{const c=window.__carnivalWorld,s=c.scene,r=c.room;
  return {...window.__reconnectLog,open:r.connection.isOpen,queued:r.reconnection.enqueuedMessages.length,me:c.selfId,
   skating:!!s.skating,x:s.position.x,y:s.position.y,server:s.serverPosition,input:c.input,
   others:[...s.avatars.values()].map(v=>[v.player.id,v.skating,v.view.visible,v.actor.costume])};
 });
 const drop=(page,ms)=>page.evaluate(ms=>{
  const r=window.__carnivalWorld.room;r.reconnection.minDelay=ms;
  window.dispatchEvent(new Event('offline'));
 },ms);
 await a.waitForFunction(()=>!window.__carnivalWorld.scene.routeTarget);
 const first=await state(a);
 await a.locator('[data-secret="skate"]').click();
 await b.waitForFunction(()=>[...window.__carnivalWorld.scene.avatars.values()].some(v=>v.skating&&v.view.visible),null,{timeout:5000});
 await delay(800);
 await drop(a,2600);
 await b.waitForFunction(()=>!window.__carnivalWorld.scene.avatars.size,null,{timeout:2500});
 const dropped=await state(a);
 assert.ok(!dropped.skating&&!dropped.open);
 assert.deepEqual(dropped.others,[]);
 const costume=await a.evaluate(()=>{
  const c=window.__carnivalWorld;
  // Repeated overlays and outfit changes must not evict the exit or replay old actions.
  for(let i=0;i<3;i++){c.setPaused(true);c.setPaused(false);}
  c.setCostume((c.costume+1)%4);c.input={x:1,y:0};return c.costume;
 });
 await delay(300);
 const offline=await state(a);
 assert.equal(offline.queued,0);
 await a.waitForFunction(()=>window.__reconnectLog.rejoins===1,null,{timeout:9000});
 await b.waitForFunction(costume=>[...window.__carnivalWorld.scene.avatars.values()].some(v=>!v.skating&&v.actor.costume===costume&&v.view.visible),costume,{timeout:5000});
 const restored=await state(a),observer=await state(b);
 assert.equal(restored.me,first.me);
 assert.ok(restored.open&&!restored.skating);
 assert.deepEqual(restored.input,{x:0,y:0});
 assert.ok(Math.hypot(restored.server.x-first.x,restored.server.y-first.y)<45);
 assert.deepEqual(observer.others,[[first.me,false,true,costume]]);
 // Confirm that both the server and the observer now process walking inputs.
 await a.evaluate(()=>{window.__carnivalWorld.input={x:1,y:0};});
 await a.waitForFunction(x=>window.__carnivalWorld.scene.serverPosition.x>x+40,restored.x,{timeout:4000});
 await a.evaluate(()=>{window.__carnivalWorld.input={x:0,y:0};});
 await b.waitForFunction(x=>[...window.__carnivalWorld.scene.avatars.values()].some(v=>v.view.x>x+40&&!v.skating),restored.x,{timeout:4000});
 await drop(a,2200);
 await b.waitForFunction(()=>window.__reconnectLog.online===1,null,{timeout:2000});
 const replace=async(token=ticket)=>{
  const room=await new Client('ws://'+host+':'+(port+2)).joinOrCreate('carnival',{token});
  rooms.push(room);room.onMessage('*',()=>{});
  return room;
 };
 const other=await replace();
 let latest=0;
 other.onMessage('positions',bytes=>latest=decodeMotion(bytes).online);
 await a.waitForFunction(()=>window.__reconnectLog.left===4001,null,{timeout:8000});
 const replaced=await state(a);
 assert.equal(latest,2);
 assert.equal(replaced.open,false);
 // A duplicate while connected must evict the displaced seat immediately.
 let displaced=0;
 other.onLeave(code=>{displaced=code;});
 const last=await replace();
 for(let i=0;i<40&&!displaced;i++)await delay(50);
 assert.equal(displaced,4001);
 await last.leave();
 await b.waitForFunction(()=>window.__reconnectLog.online===1&&!window.__carnivalWorld.scene.avatars.size,null,{timeout:5000});
 // Rotating a real employee token must evict the previous session before
 // another websocket joins, including a seat held for automatic reconnect.
 const post=async(path,body,headers={})=>{
  const response=await fetch(url+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  assert.equal(response.status,200,path);
  return response.json();
 };
 const {invite}=await post('admin/invite',{name:'邀请码重连验收'},{'x-admin-key':env.ADMIN_KEY});
 const profileStatus=async key=>(await fetch(url+'/api/me',{headers:{Authorization:'Bearer '+key}})).status;
 let current=await post('login',{invite});
 for(const dropped of [false,true]){
  const previous=await replace(current.token);
  let closed=0,rejoined=false;
  previous.onLeave(code=>{closed=code;});
  previous.onReconnect(()=>{rejoined=true;});
  await b.waitForFunction(()=>window.__reconnectLog.online===2,null,{timeout:3000});
  if(dropped){
   previous.reconnection.minUptime=0;
   previous.reconnection.minDelay=1600;
   previous.connection.close(CloseCode.MAY_TRY_RECONNECT);
   await b.waitForFunction(()=>window.__reconnectLog.online===1,null,{timeout:1400});
  }
  const next=await post('login',{invite});
  assert.equal(next.profile.id,current.profile.id);
  assert.notEqual(next.token,current.token);
  assert.equal(await profileStatus(current.token),401);
  assert.equal(await profileStatus(next.token),200);
  for(let i=0;i<100&&!closed&&!rejoined;i++)await delay(50);
  assert.equal(rejoined,false,'The previous login must not reclaim a dropped seat');
  assert.equal(closed,4001,'The old socket must close on HTTP login alone');
  await b.waitForFunction(()=>window.__reconnectLog.online===1,null,{timeout:3000});
  current=next;
 }
 assert.deepEqual(errors,[]);
 console.log({offlineQueue:offline.queued,bank:restored.server,walk:true,peerCostume:costume,duplicateOnline:latest,inviteRotations:2,remaining:(await state(b)).online});
} catch(e){
 console.error(e,errors,logs.slice(-3));process.exitCode=1;
} finally {
 for(const room of rooms)await room.leave().catch(()=>{});
 await browser?.close();for(const p of children)p.kill();
}
