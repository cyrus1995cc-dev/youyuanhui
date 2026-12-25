import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {LANDMARKS} from '../packages/park.ts';

// Watch the actual score run, without advancing scene or effect clocks.
const out='../evidence/effects-upgrade-v3';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const report:any={errors:[],cases:[]};
try{
 for(const mode of ['no-preference','reduce'] as const){
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:mode});
  await page.addInitScript(()=>{(window as any).__name=(fn:any)=>fn;});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  await page.goto('http://localhost:8092/');await page.getByLabel('实名登录哟~').fill('城堡完整演出验收');
  await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();
  await page.waitForFunction(()=>{const c=(window as any).__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:60000});
  const castle=LANDMARKS.find(l=>l.id==='castle')!;
  await page.evaluate(p=>(window as any).__carnivalWorld.visit(p),castle);
  await page.waitForFunction(p=>{const s=(window as any).__carnivalWorld.scene;return !s.path.length&&Math.hypot(s.position.x-p.x,s.position.y-p.y)<105;},castle,{timeout:60000});
  await page.waitForTimeout(1800);
  if(mode==='no-preference')await page.evaluate(()=>{
   const canvas=document.querySelector('canvas')!;
   const recorder=new MediaRecorder(canvas.captureStream(30),{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:3_000_000});
   const recording={recorder,chunks:[] as Blob[]};(window as any).__showRecording=recording;
   recorder.ondataavailable=e=>{if(e.data.size)recording.chunks.push(e.data);};recorder.start();
  });
  await page.evaluate(()=>{const c=(window as any).__carnivalWorld,n=performance.now();c.programClock.sync(120000,n,n);c.discover('castle');});
  const samples:any[]=[];
  for(let second=0;second<26;second++){
   await page.waitForTimeout(1000);
   const state=await page.evaluate(()=>{
    const c=(window as any).__carnivalWorld,s=c.scene,l=s.environment.lightShow,f=s.environment.fireworks;
    return{age:l.personalAge(),facade:l.facade.visible,ambience:l.ambience.visible,beams:l.beams.visible,motifs:l.motifs.visible,
     fireworkAge:f.programTime,sparks:f.shells.flatMap((p:any)=>p.sparks).filter((p:any)=>p.visible&&p.alpha>.08).length,
     active:s.secrets.effects.some((e:any)=>e.id==='castle'),children:s.children.length,fps:s.game.loop.actualFps};
   });samples.push(state);
   if(state.age!==null){assert.ok(state.facade&&state.beams&&state.ambience,'personal show remains visible');assert.ok(Math.abs(state.age-state.fireworkAge)<150,'fireworks follow the same clock in both motion modes');}
   if([2,8,18].includes(second))await page.screenshot({path:out+`/${mode}-realtime-${second+1}.jpg`,type:'jpeg',quality:86});
  }
  const last=samples.at(-1);assert.equal(last.age,null);assert.equal(last.active,false);
  for(const key of ['facade','beams','ambience','motifs'])assert.equal(last[key],false,key+' clears after the complete show');
  assert.ok(samples.some(s=>s.sparks>=100),'real-time score includes full salvos');
  if(mode==='no-preference'){
   const base64=await page.evaluate(async()=>{
    const r=(window as any).__showRecording;await new Promise<void>(resolve=>{r.recorder.onstop=()=>resolve();r.recorder.stop();});
    return new Promise<string>(resolve=>{const reader=new FileReader();reader.onload=()=>resolve((reader.result as string).split(',')[1]);reader.readAsDataURL(new Blob(r.chunks,{type:'video/webm'}));});
   });await writeFile(out+'/castle-light-show.webm',Buffer.from(base64,'base64'));
  }
  // Shared programme reuses the facade, then releases every layer at its end.
  const lifecycle=await page.evaluate(()=>{
   const c=(window as any).__carnivalWorld,s=c.scene,l=s.environment.lightShow,n=performance.now();
   c.programClock.sync(9000,n,n);s.programme.update(s.position,false,false,false);l.update(s.environment.reduced);
   const scheduled={facade:l.facade.visible,programAge:l.programAge};
   c.programClock.sync(120000,n,n);s.programme.update(s.position,false,false,false);l.update(s.environment.reduced);
   const cleared=!l.facade.visible&&!l.beams.visible&&!l.ambience.visible;
   const count=s.children.length;
   for(let i=0;i<5;i++){
    s.secrets.cooldowns.delete('castle');s.secrets.play('castle');
    l.personalAt=performance.now()-25000;
    s.secrets.effects.find((e:any)=>e.id==='castle').at=performance.now()-25000;
    s.secrets.update();l.update(s.environment.reduced);
   }
   return{scheduled,cleared,before:count,after:s.children.length,visible:l.facade.visible||l.beams.visible||l.ambience.visible};
  });
  assert.ok(lifecycle.scheduled.facade&&lifecycle.scheduled.programAge>=9000);assert.ok(lifecycle.cleared);
  assert.equal(lifecycle.before,lifecycle.after);assert.equal(lifecycle.visible,false);
  report.cases.push({mode,samples,lifecycle});console.log(mode+' complete; expiry, shared clock, scheduled reuse and fixed pools passed');
  await page.close();
 }
}catch(error){report.errors.push(String(error));}
finally{await browser.close();await writeFile(out+'/show-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({errors:report.errors}));if(report.errors.length)process.exitCode=1;}
