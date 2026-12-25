import {chromium} from '@playwright/test';
import {writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {LANDMARKS} from '../packages/park.ts';

const base=process.env.PERF_URL||'http://127.0.0.1:8094/',out=resolve(import.meta.dirname,'../../../outputs/remake-performance-20261117/render-study');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
await page.addInitScript(()=>{window.__name=f=>f;window.__tasks=[];new PerformanceObserver(list=>window.__tasks.push(...list.getEntries().map(e=>({at:e.startTime,duration:e.duration})))).observe({type:'longtask',buffered:true});});
const report={base,cases:[],errors:[]};page.on('pageerror',e=>report.errors.push(e.message));
try{
 await page.goto(base);await page.getByLabel('实名登录哟~').fill('渲染耗时复核');await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:60000});
 await page.evaluate(p=>window.__carnivalWorld.visit(p),LANDMARKS.find(p=>p.id==='stage'));await page.waitForFunction(()=>!window.__carnivalWorld.scene.path.length,undefined,{timeout:60000});await page.waitForTimeout(2000);
 report.graphics=await page.evaluate(()=>{const c=window.__carnivalWorld,gl=c.game.renderer.gl,e=gl.getExtension('WEBGL_debug_renderer_info');return{vendor:e?gl.getParameter(e.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),renderer:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)};});
 await page.evaluate(()=>{
  const c=window.__carnivalWorld;window.__measure={record:false,frames:[],render:[],last:0};
  const owner=c.game.renderer,f=owner.render;owner.render=function(...args){const at=performance.now();try{return f.apply(this,args);}finally{if(window.__measure.record)window.__measure.render.push(performance.now()-at);}};
  const tick=t=>{const m=window.__measure;if(m.record&&m.last)m.frames.push(t-m.last);m.last=m.record?t:0;requestAnimationFrame(tick);};requestAnimationFrame(tick);
 });
 const cdp=await page.context().newCDPSession(page);
 for(const rate of [1,4]){
  await cdp.send('Emulation.setCPUThrottlingRate',{rate});
  for(const active of [false,true]){
   await page.evaluate(active=>{const s=window.__carnivalWorld.scene;if(active){s.secrets.cooldowns.delete('stage');s.playSecret('stage');}else s.secrets.stopStage();},active);
   await page.evaluate(()=>{const m=window.__measure;m.frames=[];m.render=[];m.last=0;m.started=performance.now();m.record=true;});await page.waitForTimeout(9000);
   const data=await page.evaluate(()=>{const m=window.__measure;m.record=false;const stats=a=>{a.sort((a,b)=>a-b);return{count:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],max:a.at(-1),over50:a.filter(n=>n>50).length};};return{frames:stats(m.frames),render:stats(m.render),longTasks:window.__tasks.filter(t=>t.at>=m.started),hidden:document.hidden,active:window.__carnivalWorld.scene.secrets.stageAge>=0};});report.cases.push({rate,active,...data});console.log(JSON.stringify(report.cases.at(-1)));
  }
 }
 await page.screenshot({path:resolve(out,'stage-mobile.png')});
 // A close actual-renderer view of rail segment joints.
 await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>{const s=window.__carnivalWorld.scene,c=s.cameras.main;s.mapExport=true;s.secrets.stopStage();c.stopFollow().removeBounds().setZoom(1).centerOn(2800,650);c.preRender();s.environment.lastCull=-Infinity;s.environment.update(s.time.now,s.position);});await page.waitForTimeout(1500);await page.screenshot({path:resolve(out,'rail-joints.png')});
}catch(e){report.errors.push(String(e));process.exitCode=1;}
finally{await browser.close();await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({graphics:report.graphics,errors:report.errors}));}
