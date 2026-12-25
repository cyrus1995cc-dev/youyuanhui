import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {GAMES} from '../packages/protocol.ts';
const out='../evidence/desktop-refine-v3/npc';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
await page.addInitScript(()=>{(window as any).__name=(fn:any)=>fn;});
const report:any={errors:[],hosts:[]};
page.on('pageerror',e=>report.errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
try{
 await page.goto('http://localhost:8092/');await page.getByLabel('实名登录哟~').fill('入口站位验收');await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();
 await page.waitForFunction(()=>{const c=(window as any).__carnivalWorld;return c?.scene?.serverPosition&&!c.paused;},undefined,{timeout:60000});
 for(const game of GAMES){
  await page.evaluate(game=>(window as any).__carnivalWorld.navigate(game),game);
  await page.locator('.npc-modal').waitFor({state:'visible',timeout:45000});
  const title=await page.locator('.npc-modal h2').innerText();
  const state=await page.evaluate(id=>{
   const s=(window as any).__carnivalWorld.scene,h=s.activity.hosts.get(id),v=h.actor.view;
   const blockers:string[]=[],playerBlockers:string[]=[],self=s.self;
   for(const image of [...s.environment.objects.map((o:any)=>o.image),s.environment.rink.rear,s.environment.rink.front]){
    const source=image.texture.getSourceImage(),left=image.x-image.displayWidth*image.originX,top=image.y-image.displayHeight*image.originY;
    for(const actor of [{view:v,height:h.actor.body.displayHeight,result:blockers},{view:self,height:self.getData('actor').body.displayHeight,result:playerBlockers}]){
     if(image.depth<=actor.view.depth)continue;
     let covered=0;
     for(const fraction of [.16,.45,.75]){
      const px=(actor.view.x-left)/image.displayWidth*source.width,py=(actor.view.y-actor.height*fraction-top)/image.displayHeight*source.height;
      if(image.isCropped&&(px<image._crop.x||px>image._crop.x+image._crop.width||py<image._crop.y||py>image._crop.y+image._crop.height))continue;
      if(px>=0&&py>=0&&px<source.width&&py<source.height&&(s.textures.getPixelAlpha(Math.floor(px),Math.floor(py),image.texture.key)||0)>180)covered++;
     }
     if(covered>=2)actor.result.push(image.texture.key);
    }
   }
   return{player:{...s.position},host:{x:v.x,y:v.y},distance:Math.hypot(v.x-s.position.x,v.y-s.position.y),blockers,playerBlockers};
  },game.id);
  report.hosts.push({id:game.id,title,...state});
  if(title!==game.npc)report.errors.push('Wrong host at '+game.id);
  if(state.blockers.length)report.errors.push('Host hidden by '+state.blockers.join(',')+' at '+game.id);
  if(state.playerBlockers.length)report.errors.push('Player arrival hidden by '+state.playerBlockers.join(',')+' at '+game.id);
  await page.locator('.npc-modal').getByRole('button',{name:'关闭弹窗',exact:true}).click();
  await page.waitForTimeout(600);await page.screenshot({path:out+'/'+game.id+'.png'});
  console.log('HOST',game.id,title,Math.round(state.distance));
 }
}catch(e){report.failure=String(e);process.exitCode=1;await page.screenshot({path:out+'/failure.png'}).catch(()=>{});}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report,null,2));if(report.errors.length)process.exitCode=1;}
