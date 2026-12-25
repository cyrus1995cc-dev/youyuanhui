import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {LANDMARKS} from '../packages/park.ts';

const revision=process.argv[2]||'after';
const out='../evidence/animation-repair-v3/'+revision;
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const report:any={errors:[],cases:[]};
try{
 for(const mode of ['no-preference','reduce'] as const){
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:mode});
  await page.addInitScript(()=>{(window as any).__name=(fn:any)=>fn;});
  page.on('pageerror',e=>report.errors.push(mode+': '+e.message));
  page.on('response',r=>{if(r.status()>=400)report.errors.push(mode+': '+r.status()+' '+r.url());});
  const result:any={mode};report.cases.push(result);
  const ready=()=>page.waitForFunction(()=>{const c=(window as any).__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:60000});
  const visit=async(id:string)=>{
   await page.evaluate(p=>(window as any).__carnivalWorld.visit(p),LANDMARKS.find(l=>l.id===id)!);
   await page.waitForFunction(p=>{const s=(window as any).__carnivalWorld.scene;return !s.path.length&&Math.hypot(s.position.x-p.x,s.position.y-p.y)<105&&Math.hypot(s.serverPosition.x-p.x,s.serverPosition.y-p.y)<140;},LANDMARKS.find(l=>l.id===id)!,{timeout:60000});
   await page.waitForTimeout(1500);
  };
  const sample=()=>page.evaluate(()=>{
   const s=(window as any).__carnivalWorld.scene,t=s.environment.rides.railway;
   return {sceneTime:s.time.now,paused:(window as any).__carnivalWorld.paused,reduced:s.scenery.reduced,
    train:{elapsed:t.elapsed,x:t.poses[0].x,y:t.poses[0].y,stopped:t.stopped},
    skaters:s.scenery.residents.filter((r:any)=>r.skating).map((r:any)=>({x:r.view.x,y:r.view.y,frame:Number(r.actor.body.frame.name),time:r.skateTime}))};
  });
  await page.goto('http://localhost:8092/');
  await page.getByLabel('实名登录哟~').fill('动画验收'+mode);
  await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();await ready();
  await visit('rink');await page.waitForTimeout(6000);
  const before=await sample();await page.screenshot({path:out+'/'+mode+'-rink-a.jpg',type:'jpeg',quality:85});
  await page.waitForTimeout(3500);const after=await sample();
  await page.screenshot({path:out+'/'+mode+'-rink-b.jpg',type:'jpeg',quality:85});
  result.motion={before,after,trainDistance:Math.hypot(after.train.x-before.train.x,after.train.y-before.train.y),skaterDistances:after.skaters.map((r:any,i:number)=>Math.hypot(r.x-before.skaters[i].x,r.y-before.skaters[i].y))};
  if(result.motion.trainDistance<10)report.errors.push(mode+': train did not move');
  if(result.motion.skaterDistances.some((d:number)=>d<15))report.errors.push(mode+': a skater did not move');
  console.log('MOTION',mode,JSON.stringify(result.motion));
  await visit('tree');
  await page.evaluate(()=>(window as any).__carnivalWorld.discover('wish'));
  await page.locator('.wish-sheet').waitFor({state:'visible',timeout:15000});
  await page.locator('.wish-options button').filter({hasText:'健康'}).click();
  // The winding-light ascent now precedes the blessing reveal.
  await page.waitForTimeout(4000);
  result.wish=await page.evaluate(()=>{
   const s=(window as any).__carnivalWorld.scene,g=s.secrets.wishGreeting,c=s.cameras.main,t=s.environment.objects.find((o:any)=>o.image.texture.key==='tree');
   const b=g.getBounds();return {visible:g.visible,alpha:g.alpha,depth:g.depth,treeDepth:t.image.depth,
    screen:{left:(b.left-c.worldView.x)*c.zoom,right:(b.right-c.worldView.x)*c.zoom,top:(b.top-c.worldView.y)*c.zoom,bottom:(b.bottom-c.worldView.y)*c.zoom},width:c.width,height:c.height,
    active:s.secrets.effects.map((e:any)=>({id:e.id,visible:e.view.visible,commands:e.view.commandBuffer.length}))};
  });
  await page.screenshot({path:out+'/'+mode+'-wish-desktop.jpg',type:'jpeg',quality:85});
  if(!result.wish.visible||result.wish.alpha<.5||result.wish.depth<=result.wish.treeDepth)report.errors.push(mode+': wish greeting hidden');
  if(result.wish.screen.top<120||result.wish.screen.bottom>result.wish.height-130)report.errors.push(mode+': wish greeting outside safe viewport');
  console.log('WISH',mode,JSON.stringify(result.wish));
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(650);
  result.mobileWish=await page.evaluate(()=>{
   const s=(window as any).__carnivalWorld.scene,g=s.secrets.wishGreeting,c=s.cameras.main,b=g.getBounds();
   return{visible:g.visible,alpha:g.alpha,left:(b.left-c.worldView.x)*c.zoom,right:(b.right-c.worldView.x)*c.zoom,top:(b.top-c.worldView.y)*c.zoom,bottom:(b.bottom-c.worldView.y)*c.zoom};
  });
  await page.screenshot({path:out+'/'+mode+'-wish-mobile.jpg',type:'jpeg',quality:85});
  if(!result.mobileWish.visible||result.mobileWish.left<0||result.mobileWish.right>391||result.mobileWish.top<140||result.mobileWish.bottom>680)report.errors.push(mode+': mobile wish hidden or clipped');
  await page.setViewportSize({width:1440,height:900});
  await visit('castle');
  await page.evaluate(()=>(window as any).__carnivalWorld.discover('castle'));
  result.fireworks=[];
  for(let i=0;i<14;i++){
   await page.waitForTimeout(500);
   const state=await page.evaluate(()=>{
    const s=(window as any).__carnivalWorld.scene,f=s.environment.fireworks;
    return{sparks:f.shells.flatMap((p:any)=>p.sparks).filter((p:any)=>p.visible&&p.alpha>.08).length,heads:f.shells.filter((p:any)=>p.head.visible).length,reduced:f.reduced,phase:s.programme.state?.phase,programTime:f.programTime};
   });
   result.fireworks.push(state);
   if(i===6)await page.screenshot({path:out+'/'+mode+'-castle.jpg',type:'jpeg',quality:85});
  }
  if(!result.fireworks.some((f:any)=>f.sparks>=20))report.errors.push(mode+': fireworks never appeared');
  console.log('FIREWORKS',mode,JSON.stringify(result.fireworks));
  // Public-show opening used to mute the explicit personal firework cue.
  result.personalDuringShow=await page.evaluate(()=>{
   const c=(window as any).__carnivalWorld,s=c.scene,n=performance.now();c.programClock.sync(1000,n,n);
   s.programme.update(s.position,false,false,true);
   return{programTime:s.environment.fireworks.programTime};
  });
  if(!(result.personalDuringShow.programTime>=0))report.errors.push(mode+': public quiet cue overrides personal fireworks');
  // A deterministic show time is only for this separate schedule assertion.
  result.scheduled=await page.evaluate(()=>{
   const c=(window as any).__carnivalWorld,s=c.scene,n=performance.now();c.programClock.sync(9000,n,n);
   s.programme.update(s.position,false,false,false);s.environment.fireworks.update(s.time.now);
   return{sparks:s.environment.fireworks.shells.flatMap((p:any)=>p.sparks).filter((p:any)=>p.visible&&p.alpha>.08).length};
  });
  if(result.scheduled.sparks<20)report.errors.push(mode+': scheduled fireworks missing');
  await page.close();
 }
}catch(e){report.failure=String(e);report.errors.push(String(e));}
finally{await browser.close();await writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({errors:report.errors},null,2));if(report.errors.length)process.exitCode=1;}
