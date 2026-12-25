import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {Client} from '@colyseus/sdk';
import {chromium} from '@playwright/test';
import {decodeMotion} from '../packages/network.ts';
import {NEARBY_PLAYER_LIMIT} from '../packages/presence.ts';
import {retryAdmission,transientAdmissionStatus,transientRoomJoin} from '../packages/admission-retry.ts';

// Run from game/ after pnpm build. Always launch loopback-only services with
// disposable in-memory data. The browser and bots share the real room.
const count=Number(process.env.PRESSURE_CLIENTS||350);
const duration=Number(process.env.PRESSURE_SECONDS||35);
const withBrowsers=process.env.PRESSURE_BROWSER!=='0';
const inviteMode=process.env.PRESSURE_AUTH!=='demo';
const waveWindowMs=Number(process.env.PRESSURE_WAVE_MS??1800);
const reportTag=process.env.PRESSURE_TAG||'';
assert.ok(Number.isInteger(count)&&count>=40&&count<=600&&duration>=25&&duration<=180);
assert.ok(Number.isFinite(waveWindowMs)&&waveWindowMs>=0&&waveWindowMs<=10000&&/^[a-z0-9-]*$/.test(reportTag));
assert.ok(!inviteMode||count<=450,'Invites use the same loopback IP quota');
const host='127.0.0.1',key='isolated-pressure-test-only';
const out=resolve('test-results',reportTag?'pressure-'+reportTag:'pressure-20261201');
await mkdir(out,{recursive:true});
async function freePort(){
 const socket=createServer().listen(0,host);await once(socket,'listening');
 const {port}=socket.address();await new Promise(r=>socket.close(r));return port;
}
async function json(url,options={}){
 const response=await fetch(url,{signal:AbortSignal.timeout(25_000),...options});
 if(!response.ok)throw Object.assign(new Error(new URL(url).pathname+' returned '+response.status),{status:response.status});
 return response.json();
}
async function ready(url,process){
 for(let i=0;i<100&&!process.exitCode;i++){
  try{return await json(url,{signal:AbortSignal.timeout(500)});}catch{await sleep(180);}
 }
 throw new Error('Test service failed to start: '+url);
}
const children=[];
function launch(args,env){
 const child=spawn(process.execPath,args,{cwd:process.cwd(),env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 const record={child,log:''};children.push(record);
 for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{record.log=(record.log+chunk).slice(-13000);});
 return child;
}
const summary=values=>{
 const sorted=[...values].sort((a,b)=>a-b),at=q=>sorted[Math.max(0,Math.ceil(sorted.length*q)-1)]??null;
 return {count:values.length,p50:at(.5),p95:at(.95),p99:at(.99),max:sorted.at(-1)??null};
};
const reason=error=>[String(error),error?.code||error?.cause?.code||error?.cause?.message||''].filter(Boolean).join(': ');
const rooms=[],invites=[],loginTimes=[],joinTimes=[],totals=[],intervals=[],pings=[],browserFailures=[],browserTasks=[];
const report={date:new Date().toISOString(),count,duration,inviteMode,withBrowsers,waveWindowMs,browsers:[],errors:[]};
let timer,browser,closing=false,steady=false,maxOnline=0,maxPeers=0,drops=0,protocolErrors=0,bytes=0,messages=0,retries=0,joinRetries=0;
try{
 const apiPort=await freePort(),realtimePort=await freePort(),webPort=await freePort();
 const api='http://'+host+':'+apiPort,ws='ws://'+host+':'+realtimePort,web='http://'+host+':'+webPort;
 const env={...process.env,HOST:host,PORT:String(apiPort),REALTIME_PORT:String(realtimePort),NODE_ENV:'test',DATABASE_URL:':memory:',ADMIN_KEY:key};
 const backend=launch(['--import','tsx','apps/server/index.ts'],env);
 report.storage=await ready(api+'/api/health',backend);
 assert.ok(report.storage.ok&&report.storage.demo&&report.storage.storage.includes('PGlite'),'Must be the disposable test database');
 const post=(route,payload,headers={})=>json(api+route,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(payload)});
 if(inviteMode){
  for(let i=0;i<count;i+=20){
   const batch=await Promise.all(Array.from({length:Math.min(20,count-i)},(_,j)=>post('/api/admin/invite',{name:'压测同事'+(i+j)},{'x-admin-key':key})));
   invites.push(...batch.map(p=>p.invite));
  }
 }
 async function openBrowser(name,mobile){
  const context=await browser.newContext({viewport:mobile?{width:390,height:760}:{width:1440,height:900},deviceScaleFactor:mobile?2:1.5,isMobile:mobile,hasTouch:mobile});
  const page=await context.newPage(),cdp=await context.newCDPSession(page);
  const data={name,mobile,errors:[],entryRetries:0,coldBytes:0,transfers:0,longTasks:[]};
  report.browsers.push(data);
  page.on('pageerror',e=>data.errors.push(e.message));
  page.on('response',r=>{
   const path=new URL(r.url()).pathname,status=r.status();
   if(status<400)return;
   if(data.readyMs===undefined&&['/api/login','/api/demo-login','/api/event'].includes(path)&&transientAdmissionStatus(status)){data.entryRetries++;return;}
   data.errors.push(status+' '+path);
  });
  await cdp.send('Network.enable');
  const urls=new Map(),files=new Map();
  cdp.on('Network.requestWillBeSent',e=>urls.set(e.requestId,new URL(e.request.url).pathname));
  cdp.on('Network.loadingFinished',e=>{
   if(data.readyMs===undefined){
    const url=urls.get(e.requestId)||'?';
    data.coldBytes+=e.encodedDataLength;data.transfers++;
    files.set(url,(files.get(url)||0)+e.encodedDataLength);
    data.heaviest=[...files].sort((a,b)=>b[1]-a[1]).slice(0,12);
   }
   urls.delete(e.requestId);
  });
  await page.addInitScript(()=>{
   window.__pressureLongTasks=[];
   new PerformanceObserver(list=>{for(const e of list.getEntries())window.__pressureLongTasks.push({at:e.startTime,ms:e.duration});}).observe({type:'longtask',buffered:true});
  });
  await page.goto(web);
  await page.getByLabel('实名登录哟~').fill(name);
  await page.getByRole('button',{name:'带上好运，出发',exact:true}).waitFor();
  return {page,context,cdp,data};
 }
 async function enter({page,data}){
  const start=performance.now();
  await page.getByRole('button',{name:'带上好运，出发',exact:true}).click({timeout:20000});
  try{
   await page.waitForFunction(()=>{
    const c=window.__carnivalWorld;
    return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused&&!document.querySelector('.gate-arrival');
   },undefined,{timeout:55000,polling:100});
  }catch(error){
   data.stalled=await page.evaluate(()=>{
    const c=window.__carnivalWorld,s=c?.scene,g=s?.environment?.ground;
    return {hidden:document.hidden,paused:c?.paused,loop:c?.game?.loop.running,range:g?.range,ready:g?.ready,loaded:g?.chunks.size,
     pending:g?.pending.size,position:s?.serverPosition,connected:c?.room?.connection.isOpen,overlay:document.querySelector('.gate-arrival-note')?.innerText,
     recovery:document.querySelector('.world-recovery')?.innerText};
   });
   console.error(data.name,data.stalled);
   throw error;
  }
  data.readyMs=performance.now()-start;
  console.log(data.name+' cold login to playable: '+Math.round(data.readyMs)+' ms');
 }
 async function sampleBrowser({page,cdp,data}){
  await page.bringToFront();
  await page.waitForTimeout(500);
  const origin=await page.evaluate(()=>({...window.__carnivalWorld.scene.position}));
  if(data.mobile){
   const b=await page.locator('.joystick').boundingBox();assert.ok(b);
   const x=b.x+b.width/2,y=b.y+b.height/2;
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-33}]});
  }else await page.keyboard.down('ArrowUp');
  const movementAt=performance.now();
  try{
   await page.waitForFunction(p=>{
    const s=window.__carnivalWorld.scene,q=s.serverPosition;
    return !!q&&Math.hypot(s.position.x-p.x,s.position.y-p.y)>12&&Math.hypot(q.x-p.x,q.y-p.y)>12;
   },origin,{timeout:2500});
   data.walkAckMs=performance.now()-movementAt;
  }finally{
   if(data.mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   else await page.keyboard.up('ArrowUp');
  }
  const perf=await page.evaluate(()=>new Promise(resolve=>{
   const world=window.__carnivalWorld,scene=world.scene,start=performance.now(),frames=[];
   let previous=0,near=0,visible=0;
   const sample=()=>{
    const now=performance.now();
    if(previous)frames.push(now-previous);previous=now;
    near=Math.max(near,scene.avatars.size);visible=Math.max(visible,[...scene.avatars.values()].filter(a=>a.view.visible).length);
    if(now-start>=7000){
     world.game.events.off('postrender',sample);resolve({frames,near,visible,elapsed:now-start,
      context:world.game.renderer.gl?'WebGL':'Canvas',
      scale:world.renderScale,buffer:[world.game.canvas.width,world.game.canvas.height],
      longTasks:window.__pressureLongTasks.filter(x=>x.at>=start).map(x=>x.ms)});
    }
   };
   world.game.events.on('postrender',sample);
   setTimeout(()=>{world.game.events.off('postrender',sample);resolve(null);},13000);
  }));
  assert.ok(perf?.frames.length,'No rendered frames while the park was active');
  const {frames,longTasks,...rest}=perf;
  Object.assign(data,rest,{frameMs:summary(frames),fps:frames.length*1000/perf.elapsed,framesOver100ms:frames.filter(ms=>ms>100).length,longTasks});
  assert.ok(data.near>=10&&data.visible>=8&&data.fps>=25&&data.frameMs.p95<70&&data.frameMs.max<500,JSON.stringify(data));
  assert.deepEqual(data.errors,[]);
  const {data:preview}=await cdp.send('Page.captureScreenshot',{format:'webp',quality:80});
  await writeFile(resolve(out,(data.mobile?'mobile':'desktop')+'-crowd.webp'),Buffer.from(preview,'base64'));
  console.log(data.name+' '+data.fps.toFixed(1)+' fps, '+data.visible+' peers visible');
 }
 let observers=[];
 if(withBrowsers){
  const frontend=launch(['node_modules/vite/bin/vite.js','preview','--config','vite.preview.config.ts','--host',host,'--port',String(webPort),'--strictPort'],env);
  await ready(web+'/api/health',frontend);
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  observers=await Promise.all([openBrowser('电脑实景',false),openBrowser('手机实景',true)]);
 }
 const waveAt=performance.now();
 console.log('Opening burst: '+count+' '+(inviteMode?'invite':'demo')+' logins over '+waveWindowMs+' ms, '+observers.length+' cold Chrome sessions');
 for(const observer of observers)browserTasks.push(enter(observer).catch(error=>{browserFailures.push(observer.data.name+': '+String(error));}));
 const wave=await Promise.allSettled(Array.from({length:count},async(_,i)=>{
  if(waveWindowMs)await sleep(Math.floor(i*waveWindowMs/count));
  const at=performance.now();
  const attempt=inviteMode?undefined:randomBytes(16).toString('hex');
  const {token}=await retryAdmission(
   ()=>inviteMode?post('/api/login',{invite:invites[i]}):post('/api/demo-login',{name:'压测同事'+i,attempt}),
   e=>transientAdmissionStatus(e.status)||['ECONNREFUSED','ECONNRESET','UND_ERR_SOCKET'].includes(e.cause?.code),
   ()=>{retries++;});
  const loginDone=performance.now();loginTimes.push(loginDone-at);
  const client=new Client(ws);
  const room=await retryAdmission(()=>client.joinOrCreate('carnival',{token}),transientRoomJoin,()=>{joinRetries++;});
  joinTimes.push(performance.now()-loginDone);totals.push(performance.now()-at);
  const state={room,last:0,position:null,near:new Set(),online:0};rooms.push(state);
  room.onDrop(()=>{if(!closing)drops++;});
  room.onLeave(()=>{if(!closing)drops++;});
  room.onMessage('welcome',()=>state.near.clear());
  room.onMessage('presence',data=>{
   for(const id of data.remove)state.near.delete(id);
   for(const p of data.players)state.near.add(p.id);
   maxPeers=Math.max(maxPeers,state.near.size);
   if(state.near.size>NEARBY_PLAYER_LIMIT)protocolErrors++;
   if(steady)bytes+=Buffer.byteLength(JSON.stringify(data));
  });
  room.onMessage('positions',data=>{
   const m=decodeMotion(data),now=performance.now();
   if(steady){if(state.last)intervals.push(now-state.last);bytes+=data.byteLength;messages++;}
   state.last=now;state.position=m.self;state.online=m.online;maxOnline=Math.max(maxOnline,m.online);
   if(m.moves.some(([id])=>!state.near.has(id)))protocolErrors++;
  });
  room.onMessage('pong',sent=>pings.push(performance.now()-sent));
  room.onMessage('emote',()=>{});
  room.onError(()=>protocolErrors++);
  room.send('resync');
 }));
 const failed=wave.filter(x=>x.status==='rejected').map(x=>reason(x.reason));
 report.opening={wallMs:performance.now()-waveAt,loginMs:summary(loginTimes),joinMs:summary(joinTimes),totalMs:summary(totals),retries,joinRetries,failed:failed.length,causes:Object.fromEntries([...new Set(failed)].map(e=>[e,failed.filter(x=>x===e).length]))};
 report.serverOpening=await json(api+'/api/test-metrics');
 console.log(JSON.stringify({opening:report.opening,server:report.serverOpening}));
 let tick=0;
 const movementStart=performance.now();
 steady=true;
 timer=setInterval(()=>{
  tick++;
  for(const [i,s] of rooms.entries()){
   const angle=i*.91+tick/21;
   s.room.send('move',{dx:Math.cos(angle)*.78,dy:Math.sin(angle)*.78});
   if(s.position&&tick%5===0)s.room.send('viewport',{x:s.position.x-360,y:s.position.y-630,width:720,height:1260});
   if(i<16&&tick%10===0)s.room.send('ping',performance.now());
   if(i%25===0&&tick%48===0)s.room.send('emote','wave');
  }
 },100);
 await Promise.all(browserTasks);
 for(const observer of observers){
  if(observer.data.readyMs!==undefined){
   try{await sampleBrowser(observer);}catch(error){browserFailures.push(observer.data.name+': '+String(error));}
  }
 }
 await sleep(Math.max(0,duration*1000-(performance.now()-movementStart)));
 clearInterval(timer);steady=false;
 report.browserFailures=browserFailures;
 report.steady={joined:rooms.length,roomCount:new Set(rooms.map(s=>s.room.roomId)).size,maxOnline,maxPeers,drops,protocolErrors,messages,applicationMiB:bytes/1024**2,
  durationMs:performance.now()-movementStart,pingMs:summary(pings),snapshotMs:summary(intervals),server:await json(api+'/api/test-metrics')};
 console.log(JSON.stringify({steady:report.steady,browserFailures}));
 assert.equal(rooms.length,count);
 assert.equal(report.steady.roomCount,1);
 assert.ok(maxOnline>=count+observers.length&&report.opening.totalMs.p95<8000,JSON.stringify(report.opening));
 assert.ok(report.steady.pingMs.p95<180&&report.steady.snapshotMs.p95<220&&maxPeers<=NEARBY_PLAYER_LIMIT);
 assert.deepEqual({drops,protocolErrors,browserFailures},{drops:0,protocolErrors:0,browserFailures:[]});
}catch(error){
 report.errors.push(error.stack||String(error));process.exitCode=1;
 console.error(error);
 for(const r of children)if(!report.opening)console.error(r.log);
}finally{
 clearInterval(timer);closing=true;
 await Promise.allSettled(rooms.map(s=>s.room.leave()));
 const record=resolve(out,'opening-'+count+(inviteMode?'-invite':'-demo')+(reportTag?'-'+reportTag:'')+'.json');
 await writeFile(record,JSON.stringify(report,null,2));
 for(const {child} of children)child.kill();
 await browser?.close();
 console.log(record);
}
