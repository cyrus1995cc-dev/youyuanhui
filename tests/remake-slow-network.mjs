// Chrome cold start on a real, isolated loopback server. No upstream connections.
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from '@playwright/test';
const host='127.0.0.1',web='http://'+host+':43895';
const env={...process.env,PORT:'43896',REALTIME_PORT:'43897',HOST:host,NODE_ENV:'test',ADMIN_KEY:'isolate-only',DATABASE_URL:':memory:'};
const tasks=[],logs=[];
for(const args of [['--import','tsx','apps/server/index.ts'],['node_modules/vite/bin/vite.js','preview','--host',host,'--port','43895','--strictPort']]){
 const child=spawn(process.execPath,args,{env,windowsHide:true,stdio:['ignore','ignore','pipe']});
 tasks.push(child);child.stderr.on('data',d=>logs.push(d.toString()));
}
let browser;
try{
 let ok=false;
 for(let i=0;i<60&&!ok;i++){
   const res=await fetch(web+'/api/health').then(r=>r.json()).catch(()=>null);
   ok=res?.demo&&res?.storage.includes('PGlite');if(!ok)await delay(170);
 }
 assert.ok(ok&&tasks.every(t=>t.exitCode===null));
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const c=await p.context().newCDPSession(p);
 const mbps=Number(process.argv[2]||3);
 await c.send('Network.enable');await c.send('Network.emulateNetworkConditions',{offline:false,latency:90,downloadThroughput:mbps*125000,uploadThroughput:125000});
 p.on('pageerror',e=>console.log(e.message));
 const apiFailures=[];
 p.on('requestfailed',r=>{
   const path=new URL(r.url()).pathname;
   if(path.startsWith('/api/'))apiFailures.push(path);
   else if(!path.includes('audio/'))console.log('failed',path,r.failure()?.errorText);
 });
 await p.goto(web,{waitUntil:'domcontentloaded',timeout:35000});
 await p.getByLabel('实名登录哟~').fill('慢网验收');
 const t=Date.now();
 await p.getByRole('button',{name:'带上好运，出发'}).tap();
 let issue=null,shown=false,lastProgress=0;
 for(let i=0;i<85;i++){
   await delay(1000);
   const state=await p.evaluate(()=>{
     const w=window.__carnivalWorld,s=w?.game?.scene?.scenes[0];return {loaded:Math.round(100*(s?.load?.progress||0)),hint:document.querySelector('.gate-arrival-note')?.textContent,issue:document.querySelector('.world-recovery')?.textContent,progress:Number(document.querySelector('.gate-load-progress')?.getAttribute('aria-valuenow')||0),play:!!w?.scene?.serverPosition&&!w?.paused};
   });
   if(i%5===0||state.issue!==issue||state.play)console.log(Math.round((Date.now()-t)/100)/10,state);
   issue=state.issue;
   assert.ok(!issue,issue);
   if(state.progress>0){
     assert.ok(state.progress>=lastProgress&&state.progress<=100);
     lastProgress=state.progress;
     if(!shown&&lastProgress>=28&&lastProgress<100){
       shown=true;
       if(process.env.SLOW_QA_WEBP){
         const {data}=await c.send('Page.captureScreenshot',{format:'webp',quality:81,clip:{x:0,y:0,width:390,height:844,scale:.9}});
         await writeFile(process.env.SLOW_QA_WEBP,Buffer.from(data,'base64'));
       }
     }
   }
   if(state.play){assert.ok(shown);assert.deepEqual(apiFailures,[]);console.log('PASS',mbps,'Mbps',Date.now()-t,'ms, no aborted API requests');break;}
   if(i===84)throw new Error('entry timeout');
 }
}finally{await browser?.close();for(const task of tasks)task.kill();}
