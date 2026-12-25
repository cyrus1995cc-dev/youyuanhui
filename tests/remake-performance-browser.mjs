import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {LANDMARKS} from '../packages/park.ts';
import {walkable} from '../packages/navigation.ts';
import {residentGround} from '../apps/web/residents.ts';

const base=process.env.PERF_URL||'http://127.0.0.1:8094/';
const out=resolve(import.meta.dirname,'../../../outputs/remake-performance-20261117/browser');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const report={base,checks:[],errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));
await page.addInitScript(()=>{
 window.__name=f=>f;window.__readbacks=0;window.__workers={created:0,terminated:0,replies:0};
 const read=CanvasRenderingContext2D.prototype.getImageData;
 CanvasRenderingContext2D.prototype.getImageData=function(...args){window.__readbacks++;return read.apply(this,args);};
 const NativeWorker=window.Worker;
 window.Worker=class extends NativeWorker{constructor(...args){super(...args);window.__workers.created++;this.addEventListener('message',()=>window.__workers.replies++);}terminate(){window.__workers.terminated++;super.terminate();}};
});
const ready=()=>page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:60000});
async function visit(id){const p=LANDMARKS.find(p=>p.id===id);await page.evaluate(p=>window.__carnivalWorld.visit(p),p);await page.waitForFunction(p=>{const s=window.__carnivalWorld.scene;return !s.path.length&&Math.hypot(s.position.x-p.x,s.position.y-p.y)<105;},p,{timeout:90000});}
try{
 await page.goto(base);await page.getByLabel('实名登录哟~').fill('新版资源与性能验收');await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();await ready();
 const readbacks=await page.evaluate(()=>window.__readbacks);
 const samples=await page.evaluate(async()=>{
  const frames=[];for(let i=0;i<161;i++){const s=window.__carnivalWorld.scene;frames.push(s.scenery.residents.filter(r=>r.person).map(r=>({id:r.person.id,x:r.view.x,y:r.view.y,distance:r.distance,stop:r.stops?.at(-1)||r.target||null})));await new Promise(r=>setTimeout(r,200));}return frames;
 });
 report.residents={count:samples[0].length,samples:samples.length,moved:samples.at(-1).filter((p,i)=>p.distance-samples[0][i].distance>30).length,offPaving:samples.flat().filter(p=>!walkable(p.x,p.y)).length,blockedStops:samples.flat().filter(p=>p.stop&&!residentGround(p.stop)).length};
 assert.equal(report.residents.count,35);assert.equal(report.residents.moved,35);assert.equal(report.residents.offPaving,0);assert.equal(report.residents.blockedStops,0);
 report.workers=await page.evaluate(()=>({...window.__workers}));assert.equal(report.workers.created,1);assert.ok(report.workers.replies>=35);report.checks.push('35 residents move on paving with actual worker replies');
 const held=await page.evaluate(()=>{const s=window.__carnivalWorld.scene,r=s.scenery.residents.find(r=>r.person);s.scenery.hold(r.person.id);return{id:r.person.id,x:r.view.x,y:r.view.y};});
 await page.waitForTimeout(1500);assert.ok(await page.evaluate(p=>{const r=window.__carnivalWorld.scene.scenery.get(p.id);return r.held&&r.view.x===p.x&&r.view.y===p.y;},held));await page.evaluate(()=>window.__carnivalWorld.scene.scenery.release());report.checks.push('Held resident stays still while asynchronous planning continues');
 for(const id of ['stage','castle','tree','rink','market']){await visit(id);console.log('VISIT',id);}
 report.runtimeReadbacks=await page.evaluate(n=>window.__readbacks-n,readbacks);assert.equal(report.runtimeReadbacks,0);report.checks.push('Real landmark tour triggers zero lazy canvas alpha readbacks');
 report.cache=await page.evaluate(async()=>{const g=window.__carnivalWorld.scene.environment.ground,counts=[];for(const [x,y] of [[0,0],[4200,0],[4200,4200],[0,4200],[2000,2000]]){const release=await g.prepareRegion({x,y,width:700,height:700});release();counts.push(g.chunks.size);}return{counts,limit:Math.max(g.cacheLimit,g.wanted.size+g.photo.size),pending:g.pending.size};});assert.ok(report.cache.counts.every(n=>n<=report.cache.limit));assert.equal(report.cache.pending,0);report.checks.push('Ground cache stays within its viewport-aware budget across distant photo regions');
 report.effects=await page.evaluate(async()=>{const s=window.__carnivalWorld.scene,n=s.children.length;for(let i=0;i<12;i++){s.secrets.cooldowns.clear();s.secrets.play('wish','健康');s.secrets.play('castle');s.secrets.play('stage');s.secrets.stopStage();for(const e of s.secrets.effects)e.at=performance.now()-e.duration-1;s.secrets.update(s.position,false);}return{before:n,after:s.children.length,pool:s.secrets.pool.length,active:s.secrets.effects.length};});assert.ok(report.effects.after<=report.effects.before+2);assert.equal(report.effects.active,0);assert.ok(report.effects.pool<=2);report.checks.push('12 repeated wish/castle/stage cycles retain at most two pooled graphics');
 await visit('stage');await page.screenshot({path:resolve(out,'rail-and-stage.png')});
 // Force a real upload exception rather than merely failing a download.
 report.upload=await page.evaluate(async()=>{const s=window.__carnivalWorld.scene,g=s.environment.ground,add=s.textures.addImage;let emitted=0;s.events.on('ground-error',()=>emitted++);s.textures.addImage=function(key,...args){if(key==='remake-ground-10-0')throw new Error('Injected texture upload failure');return add.call(this,key,...args);};let rejected=false;try{await g.prepareRegion({x:5500,y:0,width:1,height:1});}catch{rejected=true;}finally{s.textures.addImage=add;}await new Promise(r=>setTimeout(r,100));return{rejected,emitted,pending:g.pending.size};});assert.ok(report.upload.rejected);assert.ok(report.upload.emitted>=1);await page.locator('.world-recovery').waitFor();report.checks.push('Texture upload exception reaches the recovery screen and rejects its request');
 await page.getByRole('button',{name:'重新载入园区',exact:true}).click();await ready();
 // Destroy the full game with four delayed decodes and more queued loads.
 await page.route('**/assets/remake-v3/ground-hd/*.webp',async route=>{await new Promise(r=>setTimeout(r,1800));await route.continue().catch(()=>{});});
 await page.evaluate(()=>{const c=window.__carnivalWorld;window.__oldGround=c.scene.environment.ground;window.__oldPlanner=c.scene.scenery.planner;window.__oldStory=c.scene.storyWorld;window.__disposeLoad=window.__oldGround.prepareRegion({x:0,y:0,width:1800,height:1800}).catch(()=>{});});
 await page.waitForFunction(()=>window.__oldGround.active>0&&window.__oldGround.pending.size>4);await page.evaluate(()=>window.__carnivalWorld.destroy());
 await page.waitForFunction(()=>window.__oldGround.disposed&&window.__oldGround.pending.size===0&&window.__oldGround.active===0,undefined,{timeout:10000});
 report.dispose=await page.evaluate(async()=>{await window.__disposeLoad;const g=window.__oldGround,p=window.__oldPlanner,s=window.__oldStory;return{chunks:g.chunks.size,pending:g.pending.size,active:g.active,loaders:g.loaders.length,uploads:g.uploads.length,raf:g.uploadFrame,aborted:g.abort.signal.aborted,workerDisposed:p.disposed,workerBusy:p.busy,workers:window.__workers,storyReleased:!s.photo.scene&&!s.cookies.scene&&!s.music.scene};});
 for(const k of ['chunks','pending','active','loaders','uploads','raf'])assert.equal(report.dispose[k],0,k);assert.ok(report.dispose.aborted);assert.ok(report.dispose.workerDisposed);assert.equal(report.dispose.workerBusy,false);assert.equal(report.dispose.workers.created,report.dispose.workers.terminated);assert.ok(report.dispose.storyReleased);report.checks.push('Full game destruction aborts decodes, drains queues, terminates workers and releases story views');
 assert.deepEqual(report.errors,[]);
}catch(e){report.errors.push(e.stack||String(e));await page.screenshot({path:resolve(out,'failure.png')}).catch(()=>{});process.exitCode=1;}
finally{await browser.close();await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
