import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {GAMES} from '../packages/protocol.ts';
import {evaluate,memoryDeck,spotRounds} from '../packages/rules.ts';
import {SPOT_SCENES} from '../packages/spot-scenes.ts';
import {challengeClockReply,changeChallengeClock,newChallengeClock} from '../packages/challenge-clock.ts';

// In game/: node --import tsx tests/remake-minigame-lifecycle.mjs [game IDs]
// Use a loopback Vite source server and browser-only API/room stand-ins.
const port=Number(process.env.MINIGAME_QA_PORT||43127),base='http://127.0.0.1:'+port;
const output=process.env.MINIGAME_QA_WEBP;
if(output)await mkdir(output,{recursive:true});
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],
 {windowsHide:true,stdio:['ignore','pipe','pipe']});
let serverLog='';
server.stdout.on('data',data=>{serverLog+=data;});
server.stderr.on('data',data=>{serverLog+=data;});

let browser;
const errors=[];
try{
 let healthy=false;
 for(let i=0;i<100&&!healthy&&server.exitCode===null;i++){
  healthy=await fetch(base,{signal:AbortSignal.timeout(500)}).then(r=>r.ok).catch(()=>false);
  if(!healthy)await delay(100);
 }
 assert.ok(healthy,serverLog);
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
 const records=new Map(),finishes=[];
 let latest,serial=0;
 await context.route(base+'/api/**',async route=>{
  const path=new URL(route.request().url()).pathname,body=route.request().postDataJSON();
  if(path==='/api/event')return route.fulfill({json:{demo:true,gifts:[],available:40}});
  if(path==='/api/me')return route.fulfill({json:{id:'minigame-qa',name:'摊位验收',pieces:[],completed:[],allocation:null,gift:null,redemption:null}});
  if(path==='/api/challenges/start'){
   const game=GAMES.find(g=>g.id===body.game);
   const round={id:'qa-'+(++serial),game:game.id,seed:71,duration:game.duration,practice:true,eligible:false,resumable:true,rulesVersion:body.rulesVersion};
   records.set(round.id,{round,clock:newChallengeClock()});latest=round;
   return route.fulfill({json:round});
  }
  const [,id,action]=/^\/api\/challenges\/([^/]+)\/(clock|finish)$/.exec(path)||[];
  const record=records.get(id);
  if(record&&action==='clock'){
   const now=Date.now();
   record.clock=changeChallengeClock(record.clock,body.action,now);
   return route.fulfill({json:challengeClockReply(record.clock,now)});
  }
  if(record&&action==='finish'){
   const {round}=record;
   const {score,passed}=evaluate(round.game,round.seed,body.actions,challengeClockReply(record.clock,Date.now()).elapsed);
   finishes.push({id,game:round.game,score,passed,actions:body.actions});
   return route.fulfill({json:{passed,score,target:GAMES.find(g=>g.id===round.game).target,piece:null,demo:true,message:'验收结算'}});
  }
  await route.fulfill({status:404});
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
 await context.addInitScript(()=>{
  localStorage.setItem('jiudun-carnival-remake-session','minigame-qa');
  sessionStorage.setItem('carnival-controls-seen','1');
  window.__minigameProbe={basketX:180,jumpFeet:390,runX:0,audio:[],sounds:0};
  let feet=390;
  const translate=CanvasRenderingContext2D.prototype.translate;
  CanvasRenderingContext2D.prototype.translate=function(x,y){
   const label=this.canvas.getAttribute('aria-label');
   if(label==='拖动吨总和篮子接住礼物'&&y===409)window.__minigameProbe.basketX=x;
   if(label==='按住控制吨总跳跃高度的雪地赛道')feet=y;
   return translate.call(this,x,y);
  };
  const draw=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
   if(args.length===8&&image.src&&this.canvas.closest?.('.jumper-stage')&&args[2]===256&&args[3]===256){
    window.__minigameProbe.jumpFeet=feet;
    window.__minigameProbe.runX=this.getTransform().e*640/this.canvas.width;
   }
   return draw.call(this,image,...args);
  };
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){
   if(this.hasAttribute('data-park-music'))window.__minigameProbe.audio.push({src:this.getAttribute('src'),at:performance.now()});
   return play.call(this);
  };
  const startVoice=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
   window.__minigameProbe.sounds++;
   return startVoice.apply(this,args);
  };
 });
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
 page.on('dialog',dialog=>dialog.accept());
 await page.goto(base);
 const playing=page.locator('.minigame[data-phase="playing"]'),audio=page.locator('[data-park-music]');
 const parkReady=()=>page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:30000});
 await parkReady();
 const cdp=await context.newCDPSession(page);
 const shot=async name=>{
  if(!output)return;
  const {data}=await cdp.send('Page.captureScreenshot',{format:'webp',quality:80});
  await writeFile(resolve(output,name+'.webp'),Buffer.from(data,'base64'));
 };
 const track=game=>page.waitForFunction(game=>{
  const a=document.querySelector('[data-park-music]');
  return a?.src.endsWith('/'+game+'.mp3')&&!a.paused;
 },game,{timeout:6000});
 const start=async (game,checkEarlyToggle=false)=>{
  await page.evaluate(game=>window.__carnivalWorld.ui.onNpc(game),game);
  await page.getByRole('button',{name:'先练习一下',exact:true}).tap();
  if(checkEarlyToggle){
   await page.waitForFunction(id=>document.querySelector('[data-park-music]')?.dataset.level===id,game.id);
   await page.evaluate(()=>{
    const toggle=document.querySelector('.minigame [data-music-toggle]');
    window.__minigameProbe.audio.length=0;
    toggle.click();
    toggle.click();
   });
  }
  const skip=page.getByRole('button',{name:'直接开始',exact:true});
  await skip.click({timeout:1800}).catch(()=>{});
  await playing.waitFor({timeout:15000});
  await track(game.id);
  return latest;
 };
 const close=async (keyboard=false)=>{
  const exit=page.getByRole('button',{name:'退出挑战',exact:true});
  if(keyboard)await exit.press('Enter');
  else await exit.tap();
  await page.locator('.minigame').waitFor({state:'detached',timeout:5000});
  await parkReady();
  await track('park');
 };
 const ids=process.argv.slice(2);
 for(const game of GAMES.filter(game=>!ids.length||ids.includes(game.id))){
  const round=await start(game);
  if(game.id==='catch'){
   const canvas=page.getByLabel('拖动吨总和篮子接住礼物',{exact:true}),box=await canvas.boundingBox();
   await page.touchscreen.tap(box.x+box.width*.8,box.y+box.height*.65);
   await page.waitForFunction(()=>window.__minigameProbe.basketX>250);
   await page.getByLabel('向左移动',{exact:true}).tap();
   await page.waitForFunction(()=>window.__minigameProbe.basketX<250);
  }else if(game.id==='memory'){
   const deck=memoryDeck(round.seed);
   const [first,second]=deck.map((kind,i)=>kind===deck[0]?i:-1).filter(i=>i>=0);
   const flip=card=>page.locator('[data-card="'+card+'"]').tap();
   await page.getByRole('button',{name:'关闭游戏音效',exact:true}).tap();
   const sounds=await page.evaluate(()=>window.__minigameProbe.sounds);
   await flip(first);
   assert.equal(await page.evaluate(()=>window.__minigameProbe.sounds),sounds,'Muted cards play no cue');
   await page.getByRole('button',{name:'开启游戏音效',exact:true}).tap();
   await flip(second);
   await page.waitForFunction(sounds=>window.__minigameProbe.sounds>sounds,sounds,{timeout:1500});
   await page.waitForFunction(()=>document.querySelectorAll('.memory-card.matched').length===2);
  }else if(game.id==='spot'){
   const field=page.locator('.spot-click'),box=await field.boundingBox();
   const [x,y,w,h]=SPOT_SCENES[spotRounds(round.seed)[0]].differences[0].region;
   await field.tap({position:{x:(x+w/2)/1200*box.width,y:(y+h/2)/700*box.height}});
   await page.locator('.spot-click .spot-found-mark').waitFor({state:'attached'});
  }else if(game.id==='runner'){
   const player=page.locator('.runner-surface canvas');
   await page.getByLabel('向右移动',{exact:true}).tap();
   await page.waitForFunction(()=>document.querySelector('.runner-surface canvas')?.dataset.lane==='2');
   assert.equal(await player.getAttribute('data-renderer'),'three');
   await page.getByLabel('跳跃',{exact:true}).tap();
   await page.waitForFunction(()=>Number(document.querySelector('.runner-surface canvas')?.dataset.height)>15);
  }else if(game.id==='pack'){
   const startX=await page.evaluate(()=>window.__minigameProbe.runX);
   await page.getByLabel('按住跳高，松开落地',{exact:true}).tap();
   await page.waitForFunction(()=>window.__minigameProbe.jumpFeet<385,undefined,{timeout:1500});
   await page.waitForFunction(x=>window.__minigameProbe.runX>x+32,startX,{timeout:1500});
  }else if(game.id==='snow'){
   const target=page.locator('.gallery-target:not(.was-hit):not(.is-retiring):not(.kind-gift)').first();
   await target.tap({force:true,timeout:5000});
   await page.locator('.gallery-target.was-hit').waitFor({state:'attached',timeout:3000});
  }
  await shot(game.id+'-mobile');
  await close();
  assert.ok(!finishes.some(result=>result.id===round.id),'Exiting an unfinished game does not submit it');
  const replay=await start(game);
  assert.notEqual(replay.id,round.id);
  assert.equal(await playing.locator('h1').innerText(),game.title);
  if(game.id==='memory')assert.equal(await page.locator('.memory-card.flipped').count(),0);
  if(game.id==='spot')assert.equal(await page.locator('.spot-click .spot-found-mark').count(),0);
  if(game.id==='runner'){
   assert.equal(await page.locator('.runner-surface canvas').getAttribute('data-lane'),'1');
   const surface=page.locator('.runner-surface'),box=await surface.boundingBox(),x=box.x+box.width*.4,y=box.y+box.height*.5;
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});
   try{
    await surface.evaluate(node=>node.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:99,pointerType:'touch',isPrimary:false})));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:x+65,y}]});
    await page.waitForFunction(()=>document.querySelector('.runner-surface canvas')?.dataset.lane==='2',undefined,{timeout:1600});
   }finally{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }
  }
  if(game.id==='catch')assert.equal(await page.evaluate(()=>window.__minigameProbe.basketX),180);
  if(game.id==='pack'){
   const control=page.getByLabel('按住跳高，松开落地',{exact:true}),box=await control.boundingBox();
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:box.x+box.width/2,y:box.y+box.height/2}]});
   try{
    await control.evaluate(node=>node.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:99,pointerType:'touch',isPrimary:false})));
    await page.waitForFunction(()=>window.__minigameProbe.jumpFeet<320,undefined,{timeout:1600});
   }finally{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }
  }
  await close(true);
  console.log('PASS',game.id,'mobile input, exit, new round and music');
 }
 await page.getByRole('button',{name:'关闭背景音乐',exact:true}).tap();
 assert.equal(await audio.evaluate(a=>a.paused),true);
 await page.getByRole('button',{name:'开启背景音乐',exact:true}).tap();
 await track('park');
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
 assert.equal(await audio.evaluate(a=>a.paused),true);
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')));
 await track('park');
 const first=GAMES.find(g=>!ids.length||ids.includes(g.id));
 await start(first,true);
 const played=await page.evaluate(()=>window.__minigameProbe.audio.map(play=>play.src));
 assert.ok(played.length&&played.every(src=>src.endsWith('/'+first.id+'.mp3')),
  'A quick mute/unmute during the transition must play the new track only: '+played.join(', '));
 await close();
 assert.deepEqual(errors,[]);
 console.log('PASS audio mute, restoration and page suspension');
}catch(error){
 console.error(error,errors,serverLog.slice(-1500));process.exitCode=1;
}finally{
 await browser?.close();server.kill();
}
