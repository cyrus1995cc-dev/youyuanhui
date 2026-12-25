import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {LANDMARKS} from '../packages/park.ts';
const revision=process.argv[2]||'after';
const out='../evidence/desktop-refine-v3/'+revision;await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1366,height:768}});
await page.addInitScript(()=>{(window as any).__name=(fn:any)=>fn;});
const report:any={errors:[],views:[]};
page.on('pageerror',e=>report.errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
try{
 await page.goto('http://localhost:8092/');await page.getByLabel('实名登录哟~').fill('电脑视野检查');await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();
 await page.waitForFunction(()=>{const c=(window as any).__carnivalWorld;return c?.scene?.serverPosition&&!c.paused;},undefined,{timeout:60000});
 await page.evaluate(p=>(window as any).__carnivalWorld.visit(p),LANDMARKS.find(p=>p.id==='castle')!);
 await page.waitForFunction(()=>{const s=(window as any).__carnivalWorld.scene;return !s.path.length&&s.position.y<1700;},undefined,{timeout:40000});
 await page.evaluate(()=>{const f=(window as any).__carnivalWorld.scene.environment.fireworks;f.setProgramTime(4000);f.setProgramTime=()=>{};});
 for(const [width,height]of [[1366,768],[1920,1080],[1440,900],[390,844],[844,390]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(2800);
  const metrics=await page.evaluate(()=>{
   const s=(window as any).__carnivalWorld.scene,c=s.cameras.main,castle=s.environment.objects.find((o:any)=>o.image.texture.key==='castle');
   const f=s.environment.fireworks,sparks=f.shells.flatMap((s:any)=>s.sparks).filter((p:any)=>p.visible&&p.alpha>.08);
   const onScreen=(p:any)=>p.x>=c.worldView.x&&p.x<=c.worldView.right&&p.y>=c.worldView.y&&p.y<=c.worldView.bottom;
   const projection=(p:any)=>({x:Math.round((p.x-c.worldView.x)*c.zoom),y:Math.round((p.y-c.worldView.y)*c.zoom)});
   return{width:c.width,height:c.height,zoom:c.zoom,position:{...s.position},view:{x:c.worldView.x,y:c.worldView.y,width:c.worldView.width,height:c.worldView.height},castleTop:projection({x:castle.x,y:castle.top}),castleFoot:projection(castle),self:projection(s.position),activeSparks:sparks.length,onScreenSparks:sparks.filter(onScreen).length,castleWidth:castle.width*c.zoom};
  });report.views.push(metrics);await page.screenshot({path:out+'/castle-'+width+'.png'});console.log(JSON.stringify(metrics));
  if(metrics.activeSparks<80||metrics.onScreenSparks<metrics.activeSparks*.97)report.errors.push('Fireworks clipped at '+width+'x'+height);
  if(metrics.castleTop.y<55||metrics.castleFoot.y>height-70||metrics.self.y>height-70)report.errors.push('Castle or player outside viewing area at '+width+'x'+height);
  if(width>=900&&metrics.castleWidth>width*.55)report.errors.push('Castle overwhelms desktop view at '+width+'x'+height);
 }
}catch(e){report.failure=String(e);process.exitCode=1;await page.screenshot({path:out+'/failure.png'}).catch(()=>{});}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();if(report.errors.length)process.exitCode=1;}
