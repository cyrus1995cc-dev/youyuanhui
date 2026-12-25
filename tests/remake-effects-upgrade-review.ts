import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {LANDMARKS} from '../packages/park.ts';

const out='../evidence/effects-upgrade-v3';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const report:any={errors:[],cases:[]};
try{
 for(const mode of ['no-preference','reduce'] as const){
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:mode});
  await page.addInitScript(()=>{(window as any).__name=(fn:any)=>fn;});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  await page.goto('http://localhost:8092/');await page.getByLabel('实名登录哟~').fill('星光演出验收');
  await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();
  const ready=()=>page.waitForFunction(()=>{const c=(window as any).__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:60000});
  await ready();
  const visit=async(id:string)=>{
   const target=LANDMARKS.find(p=>p.id===id)!;
   await page.evaluate(p=>(window as any).__carnivalWorld.visit(p),target);
   await page.waitForFunction(p=>{const s=(window as any).__carnivalWorld.scene;return !s.path.length&&Math.hypot(s.position.x-p.x,s.position.y-p.y)<105;},target,{timeout:60000});
   await page.waitForTimeout(1800);
  };
  await visit('castle');
  await page.evaluate(()=>{const c=(window as any).__carnivalWorld,n=performance.now();c.programClock.sync(120000,n,n);c.discover('castle');});
  for(const [width,height]of [[1440,900],[390,844],[320,568],[844,390]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(1600);
   await page.evaluate(()=>{const s=(window as any).__carnivalWorld.scene,f=s.environment.fireworks;f.elapsed=3450;f.normalShown=true;s.environment.lightShow.personalAt=performance.now()-3450;for(const e of s.secrets.effects)if(e.id==='castle')e.at=performance.now()-3450;});
   await page.waitForTimeout(80);
   const metrics=await page.evaluate(()=>{
    const s=(window as any).__carnivalWorld.scene,f=s.environment.fireworks,c=s.cameras.main;
    const visible=f.shells.flatMap((p:any)=>p.sparks).filter((p:any)=>p.visible&&p.alpha>.15),xs=visible.map((p:any)=>p.x),ys=visible.map((p:any)=>p.y);
    const world={left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
    return{zoom:c.zoom,view:{x:c.worldView.x,y:c.worldView.y,width:c.worldView.width,height:c.worldView.height},sparks:visible.length,
     bounds:{left:(world.left-c.worldView.x)*c.zoom,right:(world.right-c.worldView.x)*c.zoom,top:(world.top-c.worldView.y)*c.zoom,bottom:(world.bottom-c.worldView.y)*c.zoom},
     castleWidth:s.environment.objects.find((o:any)=>o.image.texture.key==='castle').width*c.zoom,children:s.children.length,pool:f.shells.length};
   });
   report.cases.push({kind:'castle',mode,width,height,...metrics});
   assert.ok(metrics.sparks>=100,'substantial fireworks visible');
   assert.ok(metrics.bounds.right-metrics.bounds.left>metrics.castleWidth*(width<900?.75:.9),'large fireworks span the facade viewing area');
   assert.ok(metrics.bounds.top>=-10,'fireworks fit the top of the real camera');
   assert.ok(metrics.bounds.left>=-20&&metrics.bounds.right<=width+20,'fireworks fit horizontal frame');
   await page.screenshot({path:out+`/${mode}-castle-${width}.jpg`,type:'jpeg',quality:86});
  }
  await page.setViewportSize({width:1440,height:900});await page.waitForTimeout(1600);
  for(const age of [2200,9000,19000]){
   await page.evaluate(age=>{
    const s=(window as any).__carnivalWorld.scene;for(const e of s.secrets.effects)if(e.id==='castle')e.at=performance.now()-age;
    s.environment.lightShow.personalAt=performance.now()-age;s.environment.fireworks.elapsed=age;s.environment.fireworks.normalShown=true;
   },age);await page.waitForTimeout(80);
   const light=await page.evaluate(()=>{
    const s=(window as any).__carnivalWorld.scene,p=s.environment.lightShow;
    return{facade:p.facade.visible,motifs:p.motifs.visible,beams:p.beams.commandBuffer.length,tracers:p.tracers.commandBuffer.length,tint:p.facade.tintTopLeft,alpha:p.facade.alpha,glass:s.secrets.illumination.glass.visible};
   });
   assert.ok(light.facade&&light.motifs&&light.glass&&light.beams>100,'facade projection, windows and sky beams share the show');
   report.cases.push({kind:'light-show',mode,age,...light});
   await page.screenshot({path:out+`/${mode}-show-${age}.jpg`,type:'jpeg',quality:86});
  }
  await page.setViewportSize({width:1440,height:900});await visit('tree');
  await page.evaluate(()=>(window as any).__carnivalWorld.discover('wish'));
  await page.locator('.wish-sheet').waitFor();await page.locator('.wish-options button').filter({hasText:'健康'}).click();
  for(const [width,height]of [[1440,900],[390,844],[320,568],[844,390]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(1400);
   for(const age of width===1440?[1700,3600,5800]:[5800]){
    await page.evaluate(age=>{const s=(window as any).__carnivalWorld.scene;let e=s.secrets.effects.find((e:any)=>e.id==='wish');if(!e){s.secrets.cooldowns.delete('wish');s.secrets.play('wish','健康');e=s.secrets.effects.find((e:any)=>e.id==='wish');}e.at=performance.now()-age;},age);
    await page.waitForTimeout(50);
    const metrics=await page.evaluate(()=>{
     const s=(window as any).__carnivalWorld.scene,w=s.secrets.wishCeremony,c=s.cameras.main,b=w.greeting.getBounds();
     return{greeting:w.greeting.visible,subtitle:w.subtitle.text,dust:w.dust.filter((p:any)=>p.visible&&p.alpha>.05).length,ribbonMotes:w.ribbonMotes.filter((p:any)=>p.visible).length,backCommands:w.back.commandBuffer.length,
      frontCommands:s.secrets.effects.find((e:any)=>e.id==='wish')?.view.commandBuffer.length,
      bounds:{left:(b.left-c.worldView.x)*c.zoom,right:(b.right-c.worldView.x)*c.zoom,top:(b.top-c.worldView.y)*c.zoom,bottom:(b.bottom-c.worldView.y)*c.zoom},children:s.children.length};
    });report.cases.push({kind:'tree',mode,width,height,age,...metrics});
    if(age>=3600){
     assert.ok(metrics.greeting,'blessing appears after star-light ascent');assert.equal(metrics.subtitle,'愿你岁岁安康');
     assert.ok(metrics.bounds.left>=0&&metrics.bounds.right<=width+1,'title within phone frame');
     assert.ok(metrics.bounds.top>=70&&metrics.bounds.bottom<height-80,'title clear of controls');
     assert.ok(metrics.dust>10,'finite stardust shower visible');
    }
    await page.screenshot({path:out+`/${mode}-tree-${width}-${age}.jpg`,type:'jpeg',quality:86});
   }
  }
  const lifecycle=await page.evaluate(async()=>{
   const c=(window as any).__carnivalWorld,s=c.scene,w=s.secrets.wishCeremony;
   for(const e of s.secrets.effects)e.at=performance.now()-e.duration-1;
   s.secrets.update();const count=s.children.length;
   for(let i=0;i<5;i++){s.secrets.cooldowns.delete('wish');s.secrets.play('wish','快乐');s.secrets.effects.find((e:any)=>e.id==='wish').at=performance.now()-9500;s.secrets.update();}
   return{before:count,after:s.children.length,visible:w.dust.filter((p:any)=>p.visible).length,greeting:w.greeting.visible,back:w.back.visible};
  });
  assert.equal(lifecycle.before,lifecycle.after,'repeated ceremonies retain bounded object pool');
  assert.equal(lifecycle.visible,0);assert.equal(lifecycle.greeting,false);assert.equal(lifecycle.back,false);
  report.cases.push({kind:'lifecycle',mode,...lifecycle});
  await page.close();
 }
}catch(error){report.errors.push(String(error));}
finally{await browser.close();await writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.errors.length)process.exitCode=1;}
