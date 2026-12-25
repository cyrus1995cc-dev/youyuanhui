import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {GAMES} from '../packages/protocol.ts';
import {walkable} from '../packages/navigation.ts';
import {residentGround} from '../apps/web/residents.ts';
const out='../evidence/playable-v3';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1366,height:980},deviceScaleFactor:1});
await page.addInitScript(()=>{(window as any).__name=(fn:any)=>fn;});
const report:any={errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
async function ready(){await page.waitForFunction(()=>{const c=(window as any).__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment?.ground.ready&&!c.paused;},undefined,{timeout:60000});}
async function render(name:string,region:{x:number;y:number;width:number;height:number},width:number,hidePeople:boolean){
 const data=await page.evaluate(async({region,width,hidePeople})=>{
  const c=(window as any).__carnivalWorld,s=c.scene,cam=s.cameras.main,height=Math.round(width*region.height/region.width),zoom=width/region.width;
  s.mapExport=true;cam.stopFollow().removeBounds().setSize(width,height).setZoom(zoom).centerOn(region.x+region.width/2,region.y+region.height/2);cam.preRender();
  s.environment.lastCull=s.environment.ground.lastCull=s.scenery.lastCull=-Infinity;
  s.environment.update(s.time.now,{x:-10000,y:-10000});s.scenery.update(s.time.now,[],true);
  const release=await s.environment.ground.prepareRegion(region);
  // Export actual game layers, without the DOM HUD or screen-space effects.
  const hidden=[s.scenery.badge,s.scenery.groundFocus,s.activity.greeting,s.trail,...s.children.list.filter((o:any)=>o.scrollFactorX===0)];
  if(hidePeople)hidden.push(s.self,...s.scenery.residents.map((r:any)=>r.view),...[...s.activity.hosts.values()].map((h:any)=>h.actor.view),...[...s.avatars.values()].map((a:any)=>a.view));
  const before=hidden.map(o=>o?.visible);hidden.forEach(o=>o?.setVisible(false));
  const texture=s.textures.addDynamicTexture('survey-export-'+Date.now(),width,height);texture.camera.setZoom(zoom).centerOn(region.x+region.width/2,region.y+region.height/2);
  s.children.depthSort();texture.draw(s.children);texture.render();
  const data=await new Promise<string>((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Snapshot timed out')),8000);texture.snapshot((image:HTMLImageElement)=>{clearTimeout(t);resolve(image.src);});});
  texture.destroy();hidden.forEach((o,i)=>{if(o?.scene)o.setVisible(before[i]);});release();return data;
 },{region,width,hidePeople});
 await writeFile(out+'/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));console.log('EXPORTED',name);
}
try{
 await page.goto('http://localhost:8092/');await page.getByLabel('实名登录哟~').fill('新地图验收');await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();await ready();
 const samples=await page.evaluate(async()=>{
  const frames:any[]=[];for(let i=0;i<101;i++){
   const s=(window as any).__carnivalWorld.scene;frames.push(s.scenery.residents.filter((r:any)=>r.person).map((r:any)=>({id:r.person.id,x:r.view.x,y:r.view.y,distance:r.distance,stop:r.stops?.at(-1)||r.target||null})));
   await new Promise(r=>setTimeout(r,200));
  }return frames;
 });
 const invalid=samples.flat().filter((p:any)=>!walkable(p.x,p.y));
 const blockedStops=samples.flat().filter((p:any)=>p.stop&&!residentGround(p.stop));
 report.residents={durationSeconds:20,count:samples[0].length,samples:samples.length,offPaving:invalid.length,blockedStops:blockedStops.length,moving:samples.at(-1)!.filter((p:any,i:number)=>p.distance-samples[0][i].distance>30).length};
 if(invalid.length)report.errors.push('Resident feet left paving: '+JSON.stringify(invalid.slice(0,5)));
 if(blockedStops.length)report.errors.push('Resident stopped in a reserved entrance: '+JSON.stringify(blockedStops.slice(0,5)));
 if(report.residents.moving<30)report.errors.push('Too few residents moved during the observation');
 console.log('RESIDENTS',JSON.stringify(report.residents));
 await page.evaluate(game=>(window as any).__carnivalWorld.navigate(game),GAMES[0]);
 await page.locator('.npc-modal').waitFor({state:'visible',timeout:25000});
 report.dialogue=await page.locator('.npc-modal').innerText();await page.screenshot({path:out+'/gift-dialogue.png'});
 await page.getByRole('button',{name:'先练习一下',exact:true}).click();await page.waitForTimeout(4800);
 await page.screenshot({path:out+'/gift-practice.png'});report.practiceStarted=await page.locator('.npc-modal').count()===0;
 if(!report.practiceStarted)report.errors.push('Practice did not start');
 // Reload returns through the real restoration flow, without editing game state.
 await page.reload();await ready();
 await render('full-park',{x:0,y:0,width:5600,height:5600},1600,false);
 await render('navigation-map',{x:0,y:0,width:5600,height:5600},1254,true);
 await render('entrance-hero',{x:2050,y:4050,width:1460,height:1100},1280,true);
}catch(e){report.failure=String(e);process.exitCode=1;await page.screenshot({path:out+'/deep-qa-failure.png'}).catch(()=>{});}
finally{await writeFile(out+'/deep-report.json',JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report,null,2));if(report.errors.length)process.exitCode=1;}
