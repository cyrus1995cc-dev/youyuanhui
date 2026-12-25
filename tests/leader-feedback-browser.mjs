import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {secretSpot} from '../apps/web/park-secrets.ts';
import {trainSchedule,trainConsist} from '../apps/web/park-train-layout.ts';
import {CUE_RATE,renderAudioCue} from '../packages/audio-cues.ts';
const out=process.env.QA_OUT||'../../outputs/leader-playtest-20261118';
const url=process.env.QA_URL||'http://127.0.0.1:8094/';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
const errors=[],report={};
page.on('pageerror',error=>errors.push(error.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
await page.addInitScript(()=>{
 window.__voices=[];
 const start=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){
  if(this.buffer){const data=this.buffer.getChannelData(0);window.__voices.push({at:performance.now(),length:data.length,sig:data[888]});}
  return start.apply(this,args);
 };
});
await mkdir(out,{recursive:true});
async function shot(id){await page.screenshot({path:out+'/'+id+'.png'});}
async function gotoSecret(id){
 await page.getByRole('button',{name:'游园地图',exact:true}).tap();
 await page.locator('.secret-guide summary').tap();
 await page.locator('[data-secret-guide="'+id+'"]').tap();
}
async function effect(id){await page.waitForFunction(id=>window.__carnivalWorld.scene.secrets.effects.some(e=>e.id===id),id,{timeout:60000});}
async function audio(id,since){
 const pcm=renderAudioCue('park',id);
 await page.waitForFunction(({since,length,sig,rate})=>window.__voices.some(v=>v.at>=since&&v.length===length&&Math.abs(v.sig-sig)<1e-5),{since,length:pcm.length,sig:pcm[888],rate:CUE_RATE},{timeout:id==='firework-burst'?12000:4000});
}
try{
 await page.goto(url);await page.getByLabel('实名登录哟~').fill('冬日互动验收');await page.getByRole('button',{name:'带上好运，出发'}).tap();
 await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},{},{timeout:60000});
 report.cast=await page.evaluate(()=>window.__carnivalWorld.scene.scenery.residents.filter(r=>r.person).map(r=>r.person.id));
 assert.equal(report.cast.length,16);
 const stamp=()=>page.evaluate(()=>performance.now());
 const gift=page.locator('[data-secret="gift"]'),dialog=page.locator('.blessing-card');
 await gotoSecret('gift');await gift.waitFor({timeout:60000});
 assert.equal(await dialog.count(),0);
 let t=await stamp();await gift.tap();await effect('gift');await audio('gift-open',t);
 await page.waitForFunction(()=>{const s=window.__carnivalWorld.scene.secrets;return s.lid.rotation<-.3&&s.effects.find(e=>e.id==='gift')?.view.visible;});
 await dialog.waitFor();const first=await dialog.locator('h2').textContent();await dialog.evaluate(e=>Promise.all(e.getAnimations().map(a=>a.finished.catch(()=>{}))));await shot('blessing');
 await page.getByRole('button',{name:'收下祝福'}).tap();
 await page.waitForFunction(()=>{const g=document.querySelector('[data-secret="gift"]');return g&&!g.disabled;});
 const surfaces=()=>page.evaluate(()=>{const s=window.__carnivalWorld.scene.secrets;return s.effects.length+s.pool.length;});
 const before=await surfaces();await gift.tap();await effect('gift');assert.equal(await surfaces(),before);
 await dialog.waitFor();assert.notEqual(await dialog.locator('h2').textContent(),first);await page.getByRole('button',{name:'收下祝福'}).tap();
 report.gift='clear opening, cue, randomized replay and reused graphics';
 console.log('PASS gift replay and sound');
 t=await stamp();await gotoSecret('cocoa');
 await page.waitForFunction(()=>window.__carnivalWorld.scene.secrets.sitting,undefined,{timeout:60000});await audio('cocoa',t);await shot('cocoa');
 await page.locator('[data-secret="cocoa"]').tap();
 await page.getByRole('button',{name:'关闭游戏音效',exact:true}).tap();t=await stamp();
 await page.locator('[data-secret="cocoa"]').tap();
 await page.waitForFunction(()=>window.__carnivalWorld.scene.secrets.sitting);
 const c=renderAudioCue('park','cocoa');
 assert.ok(!(await page.evaluate(({t,l,sig})=>window.__voices.some(v=>v.at>=t&&v.length===l&&Math.abs(v.sig-sig)<1e-5),{t,l:c.length,sig:c[888]})));
 await page.getByRole('button',{name:'开启游戏音效',exact:true}).tap();report.cocoa='played and obeyed mute';
 console.log('PASS cocoa sound and mute');
 await gotoSecret('skate');
 const exit=page.locator('[data-skating]');await exit.waitFor({timeout:60000});
 const sample=()=>page.evaluate(()=>{const s=window.__carnivalWorld.scene;return {body:s.self.getData('actor').body.texture.key,angle:s.skating?.angle,position:s.position,server:s.serverPosition,actor:{x:s.self.x,y:s.self.y}};});
 const bank=await sample();await shot('rink-play');
 await page.keyboard.down('ArrowLeft');await page.waitForTimeout(600);await page.keyboard.up('ArrowLeft');
 const left=await sample();assert.ok(left.angle<bank.angle);assert.equal(left.body,'ice-skating-skater');assert.deepEqual(left.position,bank.position);
 await page.keyboard.down('ArrowRight');await page.waitForTimeout(600);await page.keyboard.up('ArrowRight');
 assert.ok((await sample()).angle>left.angle);await exit.tap();await exit.waitFor({state:'hidden'});const after=await sample();
 assert.deepEqual(after.position,after.actor);assert.match(after.body,/costume/);report.skating={bank,left,after};
 console.log('PASS skating control, stationary server and return');
 await gotoSecret('train');
 const station=secretSpot('train');
 await page.waitForFunction(station=>{const s=window.__carnivalWorld.scene;return !s.path.length&&Math.hypot(s.position.x-station.x,s.position.y-station.y)<130;},station,{timeout:60000});
 await page.waitForFunction(()=>Boolean(document.querySelector('[data-secret="train"]')));
 // Set only the timetable clock back to the approach; let the regular update
 // advance the moving train across the whistle threshold without a pointer.
 const frames=[];for(let at=0;at<200000;at+=100){
  const p=trainConsist(trainSchedule(at).distance)[0];frames.push({at,d:Math.hypot(p.x-station.x,p.y-station.y)});
 }
 const far=frames.findIndex(f=>f.d>605);assert.ok(far>=0);
 const next=frames.findIndex((f,i)=>i>far&&f.d<320);assert.ok(next>far);
 const start=frames.slice(far,next).findLast(f=>f.d>605);assert.ok(start);
 t=await stamp();await page.evaluate(at=>{const s=window.__carnivalWorld.scene;s.environment.rides.railway.elapsed=at;s.secrets.cooldowns.delete('train');},start.at);
 await page.waitForFunction(()=>{const r=window.__carnivalWorld.scene.environment.rides.railway;return r.whistleUntil>r.elapsed&&r.steam.visible&&r.steam.commandBuffer.length>0;},{},{timeout:22000});
 await audio('train',t);await shot('train-whistle');
 const head=await page.evaluate(()=>{
  const s=window.__carnivalWorld.scene,car=s.environment.rides.train[0],camera=s.cameras.main,canvas=s.game.canvas.getBoundingClientRect();
  return {x:canvas.x+(car.x-camera.worldView.x)*camera.zoom,y:canvas.y+(car.y-45-camera.worldView.y)*camera.zoom};
 });
 t=await stamp();await page.touchscreen.tap(head.x,head.y);await audio('train',t);
 report.train='automatic whistle and locomotive steam; tapping the passing head independently plays the whistle';
 console.log('PASS automatic train whistle and steam');
 await gotoSecret('stage');
 const wand=page.getByRole('button',{name:/挥动荧光棒/});
 await wand.waitFor({timeout:60000});
 await page.waitForFunction(()=>{const a=document.querySelector('[data-park-music]');return a.currentSrc.endsWith('/stage-winter-dance.mp3')&&!a.paused&&a.currentTime>.3;});
 await wand.tap();
 await page.waitForFunction(()=>{
   const actor=window.__carnivalWorld.scene.self.getData('actor');
   return actor.gesture?.action==='wand'&&actor.body.texture.key.endsWith('-gestures')&&Number(actor.body.frame.name)<8;
 });
 await shot('stage-wand');
 await page.waitForFunction(()=>{const a=document.querySelector('[data-park-music]');return a.currentSrc.endsWith('/park.mp3')&&!a.paused;},undefined,{timeout:17000});
 report.stage='plays updated music, draws glowstick, switches back to park music';
 console.log('PASS stage and glowstick');
 await gotoSecret('wish');const wish=page.locator('.wish-options button').filter({hasText:'快乐'});
 await wish.waitFor({timeout:60000});t=await stamp();await wish.tap();await effect('wish');await audio('wish-sparkler',t);
 report.wish='wish plays sparkler chimes';
 console.log('PASS wish sparkler');
 t=await stamp();await gotoSecret('castle');await effect('castle');await audio('firework-burst',t);
 report.castle='visible burst plays synchronized effect';
 console.log('PASS castle firework cue');
 assert.deepEqual(errors,[]);
}catch(error){report.failure=String(error.stack||error);await shot('interactive-failure').catch(()=>{});process.exitCode=1;}
finally{report.errors=errors;await writeFile(out+'/interactive-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await browser.close();}
