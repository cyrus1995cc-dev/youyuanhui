import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {migrate,openDatabase} from '../apps/server/database.ts';
import {CarnivalService,ServiceError} from '../apps/server/service.ts';
import {GAMES} from '../packages/protocol.ts';
import {memoryDeck} from '../packages/rules.ts';
import {renderAudioCue} from '../packages/audio-cues.ts';

// From game/: node --import tsx tests/remake-challenge-recovery.mjs [retry race pagehide settlement]
// Browser requests run actual service methods against a disposable PGlite instance.
const port=Number(process.env.RECOVERY_QA_PORT||43861),base='http://127.0.0.1:'+port;
const selected=new Set(process.argv.slice(2)),run=name=>!selected.size||selected.has(name);
const output=process.env.RECOVERY_QA_WEBP;
if(output)await mkdir(output,{recursive:true});
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],
 {windowsHide:true,stdio:['ignore','pipe','pipe']});
let log='',browser,db;
server.stdout.on('data',data=>{log+=data;});
server.stderr.on('data',data=>{log+=data;});

const errors=[];
try{
 let healthy=false;
 for(let i=0;i<100&&!healthy&&server.exitCode===null;i++){
  healthy=await fetch(base,{signal:AbortSignal.timeout(500)}).then(r=>r.ok).catch(()=>false);
  if(!healthy)await delay(100);
 }
 assert.ok(healthy,log);
 db=await openDatabase(':memory:');
 await migrate(db);
 let rolls=0;
 const service=new CarnivalService(db,Date.now,()=>0,()=>{rolls++;return 0;});
 const employee=await service.invite('断线恢复验收');
 const {token}=await service.issueSession(employee.id);
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
 let round,pauseStatus=0,losePause=false,loseFinish=false,holdBegin;
 const clockCalls=[],finishes=[];
 await context.route(base+'/api/**',async route=>{
  const path=new URL(route.request().url()).pathname,body=route.request().postDataJSON();
  try{
   if(path==='/api/event')return await route.fulfill({json:await service.event()});
   if(path==='/api/me')return await route.fulfill({json:await service.profile(employee.id)});
   if(path==='/api/challenges/start'){
    round=await service.start(employee.id,body.game,body.practice,true);
    return await route.fulfill({json:round});
   }
   const [,id,action]=/^\/api\/challenges\/([^/]+)\/(clock|finish)$/.exec(path)||[];
   if(action==='clock'){
    clockCalls.push({id,action:body.action});
    if(body.action==='pause'&&pauseStatus){
     const status=pauseStatus;pauseStatus=0;
     return await route.fulfill({status,json:{error:'暂停接口暂时繁忙，请稍后重试'}});
    }
    if(body.action==='pause'&&losePause){losePause=false;return await route.abort('internetdisconnected');}
    const reply=await service.challengeClock(employee.id,id,body.action);
    if(body.action==='begin'&&holdBegin)await holdBegin;
    return await route.fulfill({json:reply});
   }
   if(action==='finish'){
    const result=await service.finish(employee.id,id,body.actions);
    finishes.push({id,actions:body.actions,result});
    if(loseFinish){loseFinish=false;return await route.abort('failed');}
    return await route.fulfill({json:result});
   }
   throw new Error('Unknown test API '+path);
  }catch(error){
   if(!(error instanceof ServiceError))errors.push(error.message);
   await route.fulfill({status:error.status||500,json:{error:error.message}});
  }
 });
 await context.route(/\/apps\/web\/world\.ts(?:\?|$)/,async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:await response.text()+`
   WorldController.prototype.connect=async function(){
    this.selfId='1';this.room={connection:{isOpen:true},send:()=>{},leave:async()=>{}};
    this.game.events.on('poststep',()=>{
     const s=this.scene;
     if(s?.self)s.receiveMotion({online:1,self:{id:'1',x:Math.round(s.position.x),y:Math.round(s.position.y)},moves:[]});
    });this.ui.onStatus('已连接');
   };
  `});
 });
 await context.addInitScript(token=>{
  localStorage.setItem('jiudun-carnival-remake-session',token);
  localStorage.setItem('carnival-played:memory','1');
  sessionStorage.setItem('carnival-controls-seen','1');
  window.__recoveryCues=[];
  let hidden=false;
  Object.defineProperty(document,'hidden',{get:()=>hidden});
  window.__setRecoveryHidden=value=>{hidden=value;document.dispatchEvent(new Event('visibilitychange'));};
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
   if(this.buffer)window.__recoveryCues.push([this.buffer.length,this.buffer.getChannelData(0)[888]]);
   return start.apply(this,args);
  };
 },token);
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);
 const parkReady=()=>page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:30000});
 await parkReady();
 const audio=page.locator('[data-park-music]'),game=page.locator('.minigame'),playing=page.locator('.minigame[data-phase="playing"]'),paused=page.locator('.minigame[data-phase="paused"]');
 const resume=page.getByRole('button',{name:'准备好了，继续本局',exact:true});
 const setHidden=value=>page.evaluate(value=>window.__setRecoveryHidden(value),value);
 const clock=async()=>Number(await game.getAttribute('data-elapsed'));
 const cards=page.locator('.memory-card');
 const memory=GAMES.find(g=>g.id==='memory');
 const ensurePlaying=()=>playing.waitFor({timeout:6500});
 const shot=async name=>{
  if(!output)return;
  const cdp=await context.newCDPSession(page);
  const {data}=await cdp.send('Page.captureScreenshot',{format:'webp',quality:80});
  await cdp.detach();await writeFile(resolve(output,name+'.webp'),Buffer.from(data,'base64'));
 };
 const begin=async (practice=true)=>{
  await page.evaluate(g=>window.__carnivalWorld.ui.onNpc(g),memory);
  await page.getByRole('button',{name:practice?'先练习一下':'开始'+memory.title,exact:true}).tap();
  await page.getByRole('button',{name:'直接开始',exact:true}).tap();
 };
 const exit=async()=>{
  await page.getByRole('button',{name:'返回游园会',exact:true}).tap();
  await parkReady();
 };
 const card=index=>page.locator('[data-card="'+index+'"]');
 const phaseAt=phase=>page.locator('.minigame[data-phase="'+phase+'"]').waitFor({timeout:6000});

 if(run('retry')){
  await begin();await ensurePlaying();await card(0).tap();
  for(const mode of [408,429,'network']){
   if(typeof mode==='number')pauseStatus=mode;else losePause=true;
   await setHidden(true);
   await paused.waitFor({timeout:2000});
   const frozen=await clock();
   await resume.waitFor({timeout:2000});
   await delay(140);
   assert.equal(await clock(),frozen,'Hidden play time stays frozen');
   assert.equal(await audio.evaluate(a=>a.paused),true);
   await setHidden(false);
   await resume.tap();await ensurePlaying();
   assert.ok((await clock())-frozen<1500,'Resume countdown did not consume play time');
   assert.equal(await card(0).getAttribute('aria-pressed'),'true','The open card survives a recovered pause');
  }
  await setHidden(true);await paused.waitFor();await setHidden(false);await exit();
  console.log('PASS retry after HTTP 408/429 and network loss');
 }
 if(run('race')){
  let release;holdBegin=new Promise(resolve=>{release=resolve;});
  await begin();await phaseAt('starting');
  await setHidden(true);await paused.waitFor();
  await setHidden(false);release();holdBegin=null;
  await resume.waitFor({timeout:2500});await delay(150);
  const calls=()=>clockCalls.filter(call=>call.id===round.id).map(call=>call.action);
  assert.deepEqual(calls(),['begin','pause'],'A background event during begin only needs one server pause');
  await resume.tap();await phaseAt('resume-countdown');
  await setHidden(true);await paused.waitFor();await setHidden(false);
  await delay(150);
  assert.deepEqual(calls(),['begin','pause'],'Rehiding during the countdown keeps the confirmed server pause');
  await exit();
  console.log('PASS start/pause and restore countdown race');
 }
 if(run('pagehide')){
  await begin();await ensurePlaying();await card(0).tap();
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  await paused.waitFor({timeout:2300});
  const frozen=await clock(),sounds=await page.evaluate(()=>window.__recoveryCues.length);
  await delay(200);
  assert.equal(await clock(),frozen);
  assert.equal(await page.evaluate(()=>window.__recoveryCues.length),sounds);
  assert.equal(await audio.evaluate(a=>a.paused),true);
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await resume.tap();await ensurePlaying();
  assert.ok((await clock())-frozen<1500);
  assert.equal(await card(0).getAttribute('aria-pressed'),'true');
  assert.equal(await audio.evaluate(a=>a.paused),false);
  await setHidden(true);await paused.waitFor();await setHidden(false);await exit();
  console.log('PASS cached pagehide/pageshow leaves the round paused until confirmed resume');
 }
 if(run('settlement')){
  loseFinish=true;
  await begin(false);await ensurePlaying();
  const seed=round.seed,deck=memoryDeck(seed);
  const result=page.locator('.result-modal');
  for(let pair=0;pair<8;pair++){
   for(const [i,kind] of deck.entries())if(kind===pair)await card(i).tap();
   if(pair<7)await page.waitForFunction(count=>document.querySelectorAll('.memory-card.matched').length===count,(pair+1)*2);
  }
  assert.equal(await cards.count(),16);
  await phaseAt('error');await shot('settlement-retry');
  assert.equal((await service.profile(employee.id)).pieces.length,1,'First settlement already committed despite lost response');
  assert.equal(await result.count(),0);
  await page.getByRole('button',{name:'重试结算',exact:true}).evaluate(button=>{button.click();button.click();});
  await result.waitFor({timeout:6000});
  const requests=finishes.filter(f=>f.id===round.id);
  assert.equal(requests.length,2,'Only one retry is sent, even on two rapid clicks');
  assert.deepEqual(requests[0],requests[1],'Retry reuses the original round, score, fragment and action record');
  assert.equal((await service.dropRecords()).length,1);
  assert.equal((await service.profile(employee.id)).pieces.length,1);
  assert.equal(rolls,2,'Drop and piece randomness was sampled only once');
  const pcm=renderAudioCue('memory','success');
  assert.equal(await page.evaluate(([length,sample])=>window.__recoveryCues.filter(v=>v[0]===length&&v[1]===sample).length,[pcm.length,pcm[888]]),1);
  await shot('settlement-restored');
  console.log('PASS committed response lost, single successful retry and one award/cue');
 }
 assert.deepEqual(errors,[]);
}catch(error){
 console.error(error,errors,log.slice(-1500));process.exitCode=1;
}finally{
 await browser?.close();await db?.close();server.kill();
}
