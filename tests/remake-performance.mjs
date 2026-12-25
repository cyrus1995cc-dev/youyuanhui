import {chromium} from '@playwright/test';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {LANDMARKS} from '../packages/park.ts';

const tag=process.env.PERF_TAG||'before',base=process.env.PERF_URL||'http://127.0.0.1:8092/',out=resolve(import.meta.dirname,'../../../outputs/remake-performance-20261117',tag);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const profiling=process.env.PERF_PROFILE!=='0';
const report={tag,base,cases:[],errors:[]};
try{
 for(const mobile of [false,true]){
  const item={mobile,viewport:mobile?{width:390,height:844}:{width:1440,height:900},cpuRate:mobile?4:1,scenarios:[],errors:[]};report.cases.push(item);
  const page=await browser.newPage({viewport:item.viewport,deviceScaleFactor:mobile?2:1});
  const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
  if(mobile)await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  page.on('pageerror',e=>item.errors.push(e.message));page.on('response',r=>{if(r.status()>=400)item.errors.push(r.status()+' '+r.url());});
  await page.addInitScript(()=>{window.__name=f=>f;window.__longTasks=[];new PerformanceObserver(list=>{for(const e of list.getEntries())window.__longTasks.push({at:e.startTime,duration:e.duration});}).observe({type:'longtask',buffered:true});});
  const loaded=Date.now();await page.goto(base);await page.getByLabel('实名登录哟~').fill('新版性能实测');await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();
  await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:90000});
  item.readyMs=Date.now()-loaded;await page.waitForTimeout(1800);
  await page.evaluate(()=>{
   const c=window.__carnivalWorld,s=c.scene;window.__perf={systems:{},frames:[],last:0,record:false};
   const wrap=(owner,key,name)=>{if(!owner?.[key])return;const f=owner[key];owner[key]=function(...args){const at=performance.now();try{return f.apply(this,args);}finally{const p=window.__perf;if(p.record)(p.systems[name]??=[]).push(performance.now()-at);}};};
   wrap(s.sys,'sceneUpdate','scene');for(const key of ['scenery','secrets','storyWorld','activity','ambience','programme'])wrap(s[key],'update',key);
   wrap(s.environment,'update','environment');for(const key of ['ground','rides','fireworks','lightShow','festive','rink','details','gate'])wrap(s.environment[key],'update',key);
   const tick=now=>{const p=window.__perf;if(p.record&&p.last)p.frames.push(now-p.last);p.last=p.record?now:0;requestAnimationFrame(tick);};requestAnimationFrame(tick);
  });
  async function sample(name,ms=8000){
   if(profiling){await cdp.send('Profiler.enable');await cdp.send('Profiler.start');}
   await page.evaluate(()=>{const p=window.__perf;p.frames=[];p.systems={};p.last=0;p.record=true;p.started=performance.now();});
   await page.waitForTimeout(ms);
   const data=await page.evaluate(()=>{
    const p=window.__perf;p.record=false;const stats=values=>{const a=values.toSorted((x,y)=>x-y),n=a.length;return{count:n,mean:n?a.reduce((s,v)=>s+v,0)/n:0,p50:a[Math.floor(n*.50)]||0,p95:a[Math.floor(n*.95)]||0,p99:a[Math.floor(n*.99)]||0,max:a.at(-1)||0};};
    const c=window.__carnivalWorld,s=c.scene;
    return{frames:{...stats(p.frames),over33:p.frames.filter(x=>x>33.4).length,over50:p.frames.filter(x=>x>50).length},systems:Object.fromEntries(Object.entries(p.systems).map(([key,v])=>[key,stats(v)])),longTasks:window.__longTasks.filter(t=>t.at>=p.started),objects:s.children.length,ground:{cached:s.environment.ground.chunks.size,pending:s.environment.ground.pending.size},position:{...s.position},canvas:{width:c.game.canvas.width,height:c.game.canvas.height},renderer:c.game.renderer.type};
   });
   const profile=profiling?await cdp.send('Profiler.stop'):{profile:{nodes:[],samples:[]}};if(profiling)await cdp.send('Profiler.disable');
   const counts=new Map();for(const id of profile.profile.samples||[])counts.set(id,(counts.get(id)||0)+1);
   data.profile=profile.profile.nodes.map(n=>({name:n.callFrame.functionName,url:n.callFrame.url,line:n.callFrame.lineNumber,samples:counts.get(n.id)||0})).filter(n=>n.samples).sort((a,b)=>b.samples-a.samples).slice(0,25);
   if(profiling)await writeFile(resolve(out,`${mobile?'mobile':'desktop'}-${name}.cpuprofile`),JSON.stringify(profile.profile));
   item.scenarios.push({name,...data});console.log(JSON.stringify({tag,mobile,name,frames:data.frames,scene:data.systems.scene,hot:data.profile.slice(0,5)}));
  }
  await sample('entrance');
  await page.evaluate(p=>window.__carnivalWorld.visit(p),LANDMARKS.find(p=>p.id==='stage'));
  await sample('walking');
  await page.waitForFunction(()=>!window.__carnivalWorld.scene.path.length,undefined,{timeout:60000});await page.waitForTimeout(1000);
  await page.evaluate(()=>window.__carnivalWorld.discover('stage'));await page.waitForFunction(()=>window.__carnivalWorld.scene.secrets.stageAge>=0);await sample('stage');
  await page.evaluate(p=>window.__carnivalWorld.visit(p),LANDMARKS.find(p=>p.id==='castle'));
  await page.waitForFunction(()=>!window.__carnivalWorld.scene.path.length,undefined,{timeout:90000});await page.waitForTimeout(1200);
  await page.evaluate(()=>window.__carnivalWorld.discover('castle'));await sample('castle',10000);
  await page.screenshot({path:resolve(out,(mobile?'mobile':'desktop')+'-castle.png')});
  const metrics=await cdp.send('Performance.getMetrics');item.metrics=Object.fromEntries(metrics.metrics.filter(m=>['JSHeapUsedSize','JSHeapTotalSize','TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration'].includes(m.name)).map(m=>[m.name,m.value]));
  await page.close();
 }
}catch(e){report.errors.push(e.stack||String(e));process.exitCode=1;}
finally{await browser.close();await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({tag,errors:report.errors}));}
