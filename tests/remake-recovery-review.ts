import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';

const out=process.env.REVIEW_OUT||'../evidence/animation-repair-v3/recovery';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:390,height:844}});
await page.addInitScript(()=>{(window as any).__name=(fn:any)=>fn;});
const report:any={errors:[],checks:[]};
page.on('pageerror',e=>report.errors.push(e.message));
const ready=()=>page.waitForFunction(()=>{
 const c=(window as any).__carnivalWorld;
 return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;
},undefined,{timeout:60000});
try{
 // Fail actual streamed ground requests; let the real decode/error UI handle it.
 const ground='**/assets/remake-v3/ground-hd/*.webp';
 await page.route(ground,route=>route.fulfill({status:503,body:'Temporary test failure'}));
 await page.goto(process.env.REVIEW_URL||'http://localhost:8092/');
 await page.getByLabel('实名登录哟~').fill('故障恢复验收');
 await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();
 await page.locator('.world-recovery').waitFor({timeout:25000});
 report.groundMessage=await page.locator('.world-recovery').innerText();
 const identity=await page.evaluate(()=>(window as any).__carnivalWorld.employee);
 await page.screenshot({path:out+'/ground-unavailable.jpg',type:'jpeg',quality:85});
 await page.unroute(ground);
 await page.getByRole('button',{name:'重新载入园区',exact:true}).click();
 await ready();
 assert.equal(await page.locator('.world-recovery').count(),0);
 assert.equal(await page.evaluate(()=>(window as any).__carnivalWorld.employee),identity);
 report.checks.push('Failed ground request presents reload; restoring resource returns the same visitor to a playable park');

 // Exercise actual WebGL loss/restoration, including the paused recovery overlay.
 const supported=await page.evaluate(()=>{
  const gl=(window as any).__carnivalWorld.game.renderer.gl;
  const extension=gl?.getExtension('WEBGL_lose_context');
  if(!extension)return false;
  (window as any).__reviewContextExtension=extension;extension.loseContext();return true;
 });
 assert.equal(supported,true,'WebGL loss simulation unavailable');
 await page.locator('.world-recovery').waitFor({timeout:10000});
 await page.waitForTimeout(500);
 await page.evaluate(()=>(window as any).__reviewContextExtension.restoreContext());
 await ready();
 assert.equal(await page.locator('.world-recovery').count(),0);
 const before=await page.evaluate(()=>(window as any).__carnivalWorld.scene.position.y);
 await page.keyboard.down('ArrowUp');await page.waitForTimeout(600);await page.keyboard.up('ArrowUp');
 assert.ok(await page.evaluate(y=>(window as any).__carnivalWorld.scene.position.y<y-20,before));
 await page.screenshot({path:out+'/context-restored.jpg',type:'jpeg',quality:85});
 report.checks.push('Actual WebGL loss displays recovery; restoration resumes scene rendering and walking');
 const tree='**/assets/remake-v2/tree.webp';
 await page.route(tree,route=>route.fulfill({status:503,body:'Temporary test failure'}));
 await page.reload();
 await page.locator('.world-recovery').waitFor({timeout:10000});
 report.assetMessage=await page.locator('.world-recovery').innerText();
 await page.screenshot({path:out+'/asset-unavailable.jpg',type:'jpeg',quality:85});
 await page.unroute(tree);
 await page.getByRole('button',{name:'重新载入园区',exact:true}).click();await ready();
 assert.equal(await page.evaluate(()=>(window as any).__carnivalWorld.scene.textures.exists('tree')),true);
 report.checks.push('Failed landmark texture promptly presents recovery; reload restores the real texture');
 assert.deepEqual(report.errors,[]);
}catch(error){report.failure=String(error);report.errors.push(String(error));await page.screenshot({path:out+'/failure.jpg',type:'jpeg',quality:85}).catch(()=>{});}
finally{
 await browser.close();await writeFile(out+'/report.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));if(report.errors.length)process.exitCode=1;
}
