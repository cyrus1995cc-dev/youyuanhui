import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {GAMES} from '../packages/protocol.ts';
import {memoryDeck} from '../packages/rules.ts';

const out='../evidence/animation-repair-v3/experience';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
const page=await context.newPage();
await page.addInitScript(()=>{(window as any).__name=(fn:any)=>fn;});
const report:any={errors:[],checks:[]};
page.on('pageerror',e=>report.errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
const ready=()=>page.waitForFunction(()=>{const c=(window as any).__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:60000});
const shot=(name:string)=>page.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:85});
const guide=async()=>{await page.getByRole('button',{name:'游园地图',exact:true}).click();await page.locator('.tour-guide').waitFor();};
try{
 await page.goto('http://localhost:8092/');await page.getByLabel('实名登录哟~').fill('完整流程巡检');
 await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();await ready();
 await guide();await page.getByRole('button',{name:/我的游园护照/}).click();
 await page.locator('.passport-sheet').waitFor();
 assert.equal(await page.locator('.passport-stamps>button').count(),6);
 await page.getByRole('button',{name:/展开全部.*位朋友/}).click();
 assert.equal(await page.locator('.passport-residents>button').count(),16);
 for(const [width,height] of [[320,568],[844,390],[1440,900],[390,844]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const box=await page.locator('.passport-sheet').boundingBox();
  assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1);
 }
 await page.getByLabel('关闭面板',{exact:true}).click();await ready();
 report.checks.push('Passport: all 16 active residents and six stamps, four viewport sizes');
 await guide();await page.getByRole('button',{name:/合影留念/}).click();
 await page.getByRole('button',{name:'在迎宾大门拍照',exact:true}).click();
 await page.waitForFunction(()=>{const im=document.querySelector('.keepsake-preview') as HTMLImageElement;return im?.naturalWidth>100;},undefined,{timeout:20000});
 report.photo=await page.locator('.keepsake-preview').evaluate(async(im:any)=>({width:im.naturalWidth,height:im.naturalHeight,bytes:(await (await fetch(im.src)).arrayBuffer()).byteLength}));
 assert.ok(report.photo.bytes>10000);await shot('photo');
 await page.getByLabel('关闭面板',{exact:true}).click();await ready();
 const motionBefore=await page.evaluate(()=>({...((window as any).__carnivalWorld.scene.position)}));
 await page.keyboard.down('ArrowUp');await page.waitForTimeout(600);await page.keyboard.up('ArrowUp');
 assert.ok(await page.evaluate(p=>(window as any).__carnivalWorld.scene.position.y<p.y-20,motionBefore));
 report.checks.push('Real scene photo with overlays open; movement resumes after closing');
 const friend=await page.evaluate(()=>{const s=(window as any).__carnivalWorld.scene;return s.scenery.residents.filter((r:any)=>r.person).sort((a:any,b:any)=>Math.hypot(a.view.x-s.position.x,a.view.y-s.position.y)-Math.hypot(b.view.x-s.position.x,b.view.y-s.position.y))[0].person;});
 await page.evaluate(id=>(window as any).__carnivalWorld.talk(id),friend.id);
 await page.locator('.resident-conversation').waitFor({timeout:35000});
 await page.locator('[data-topic="story"]').click();await shot('resident');
 await page.getByLabel('结束聊天',{exact:true}).click();await ready();
 await guide();await page.getByRole('button',{name:/我的游园护照/}).click();
 assert.equal(await page.locator('.passport-residents .is-known').filter({hasText:friend.name}).count(),1);
 await page.getByLabel('关闭面板',{exact:true}).click();await ready();
 report.checks.push('Approach actual resident, converse, and persist passport meeting');
 const memory=GAMES.find(g=>g.id==='memory')!;
 await page.evaluate(g=>(window as any).__carnivalWorld.navigate(g),memory);
 await page.locator('.npc-modal').waitFor({timeout:60000});
 for(const practice of [true,false]){
  const challengeResponse=page.waitForResponse(r=>r.url().endsWith('/api/challenges/start')&&r.ok());
  if(practice)await page.getByRole('button',{name:'先练习一下',exact:true}).click();
  else await page.locator('.npc-modal .primary-button').click();
  const challenge=await (await challengeResponse).json();
  await page.locator('.minigame[data-phase="playing"]').waitFor({timeout:20000});
  if(practice){
   const before=Number(await page.locator('.minigame').getAttribute('data-elapsed'));
   await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
   await page.locator('.minigame[data-phase="paused"]').waitFor();await page.waitForTimeout(2200);
   const after=Number(await page.locator('.minigame').getAttribute('data-elapsed'));
   assert.ok(after-before<500);
   await page.evaluate(()=>{delete (document as any).hidden;document.dispatchEvent(new Event('visibilitychange'));});
   await page.getByRole('button',{name:'准备好了，继续本局',exact:true}).click();
   await page.locator('.minigame[data-phase="playing"]').waitFor({timeout:15000});
   report.checks.push('Background interruption pauses the real server clock and resumes the same round');
  }
  const deck=memoryDeck(challenge.seed);
  for(let value=0;value<8;value++){
   for(const i of deck.map((v,i)=>v===value?i:-1).filter(i=>i>=0))await page.locator('[data-card="'+i+'"]').click();
   await page.waitForTimeout(400);
  }
  await page.locator('.result-modal').waitFor({timeout:15000});await shot(practice?'practice-result':'official-result');
  assert.equal(await page.locator('.personal-best').count(),practice?0:1);
  await page.locator('.result-modal').getByLabel('关闭弹窗',{exact:true}).click();await ready();
  await guide();await page.getByRole('button',{name:/我的游园护照/}).click();
  assert.equal(await page.locator('.passport-stamps .is-stamped').count(),practice?0:1);
  await page.getByLabel('关闭面板',{exact:true}).click();await ready();
  if(practice){await page.evaluate(g=>(window as any).__carnivalWorld.navigate(g),memory);await page.locator('.npc-modal').waitFor({timeout:20000});}
 }
 report.checks.push('Practice and official rounds settle: only the official win stamps and records');
 await page.reload();await ready();
 await guide();await page.getByRole('button',{name:/我的游园护照/}).click();
 assert.equal(await page.locator('.passport-stamps .is-stamped').count(),1);
 await page.getByLabel('关闭面板',{exact:true}).click();await ready();
 await context.setOffline(true);await page.waitForTimeout(2500);await context.setOffline(false);
 await page.waitForFunction(()=>(window as any).__carnivalWorld.room?.connection.isOpen,undefined,{timeout:30000});
 await page.waitForTimeout(500);assert.equal(await page.locator('.world-recovery').count(),0);
 report.checks.push('Reload retains earned progress; short offline interval reconnects');
 assert.deepEqual(report.errors,[]);
}catch(e){report.failure=String(e);process.exitCode=1;await shot('failure').catch(()=>{});}
finally{await context.setOffline(false).catch(()=>{});await browser.close();await writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
