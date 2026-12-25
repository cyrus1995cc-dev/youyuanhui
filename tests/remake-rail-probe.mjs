import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{const page=await browser.newPage({viewport:{width:390,height:844}});const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 await page.addInitScript(()=>{window.__name=f=>f;});await page.goto('http://127.0.0.1:8092/');await page.getByLabel('实名登录哟~').fill('铁轨性能核对');await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();await page.waitForFunction(()=>window.__carnivalWorld?.scene?.environment.ground.ready&&!window.__carnivalWorld.paused);await page.waitForTimeout(1000);
 for(const visible of [true,false,true]){
  const result=await page.evaluate(async visible=>{const s=window.__carnivalWorld.scene,rails=s.children.list.filter(o=>o.type==='Graphics'&&o.depth===-990);rails.forEach(g=>g.setVisible(visible));const a=[],end=performance.now()+5000;let last=0;await new Promise(resolve=>{const tick=t=>{if(last)a.push(t-last);last=t;if(t<end)requestAnimationFrame(tick);else resolve();};requestAnimationFrame(tick);});a.sort((x,y)=>x-y);return{rails:rails.length,visible,frames:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],long:a.filter(n=>n>50).length};},visible);console.log(JSON.stringify(result));
 }
}finally{await browser.close();}
