import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {base,installPark} from './isolated-park.mjs';
import {LANDMARKS} from '../packages/park.ts';
import {secretSpot} from '../apps/web/park-secrets.ts';

// node --import tsx tests/remake-hud-browser.mjs
// Serve the built client through Playwright's in-memory loopback route.
const origin='http://127.0.0.1:'+Number(process.env.HUD_QA_PORT||43871);
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
const errors=[],puzzle=[],scenes=[];
try{
 const context=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'});
 await installPark({
  route:(pattern,handle)=>context.route(pattern.replace(base,origin),handle),
  addInitScript:script=>context.addInitScript(script),
 },{pieces:['A','B','C','D']});
 const page=await context.newPage();
 page.setDefaultTimeout(5500);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
 await page.goto(origin);
 await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:40000});
 const button=name=>page.getByRole('button',{name,exact:true});
 const resize=async(width,height)=>{
  await page.setViewportSize({width,height});
  await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height]);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 };
 const reachable=async locator=>{
  await locator.waitFor();
  const box=await locator.evaluate(node=>{
   const {left,top,right,bottom,width,height}=node.getBoundingClientRect();
   return {label:node.getAttribute('aria-label')||node.textContent,left,top,right,bottom,
    inside:left>=-1&&top>=-1&&right<=innerWidth+1&&bottom<=innerHeight+1,
    hit:node.contains(document.elementFromPoint(left+width/2,top+height/2))};
  });
  assert.ok(box.inside&&box.hit,JSON.stringify({viewport:page.viewportSize(),box}));
  return box;
 };
 const separate=(a,b)=>assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,JSON.stringify({a,b}));
 const viewer=page.locator('.puzzle-viewer');
 const fullPicture=async()=>{
  const result=await viewer.locator('svg.puzzle-illustration').evaluate(svg=>{
   const matrix=svg.getScreenCTM(),a=new DOMPoint(0,0).matrixTransform(matrix),b=new DOMPoint(1600,1200).matrixTransform(matrix);
   const frame=svg.closest('.puzzle-zoom-scroll').getBoundingClientRect();
   const view=svg.closest('.puzzle-viewer').getBoundingClientRect();
   return {width:b.x-a.x,height:b.y-a.y,viewerHeight:view.height,inside:a.x>=frame.left-1&&a.y>=frame.top-1&&b.x<=frame.right+1&&b.y<=frame.bottom+1};
  });
  // The compact two-column footer must not squeeze the picture into a
  // thumbnail at the breakpoint where the game switches to a narrow shell.
  assert.ok(result.inside&&result.height>=result.viewerHeight/2&&Math.abs(result.width/result.height-4/3)<.01,
   JSON.stringify({viewport:page.viewportSize(),result}));
 };
 for(const [width,height] of [[568,320],[667,375],[844,390],[920,430],[850,500],[850,510]]){
  await resize(width,height);
  await button('我的拼图').tap();
  await button('放大欣赏').tap();
  await viewer.waitFor();
  await fullPicture();
  const close=button('关闭拼图大图'),download=button('下载拼图'),zoom=button('放大画面细节');
  separate(await reachable(zoom),await reachable(download));
  await reachable(close);
  await zoom.tap();
  await reachable(button('查看完整构图'));
  assert.ok(await viewer.locator('.puzzle-zoom-scroll').evaluate(s=>s.scrollWidth>s.clientWidth));
  await button('查看完整构图').tap();
  await fullPicture();
  if(width===568){
   const [file]=await Promise.all([page.waitForEvent('download'),download.tap()]);
   assert.equal(file.suggestedFilename(),'九吨双旦拼图.png');
   assert.equal(await file.failure(),null);
   await viewer.getByText('拼图已下载').waitFor();
   await reachable(download);
   await fullPicture();
  }
  await close.tap();
  await viewer.waitFor({state:'hidden'});
  await button('关闭面板').tap();
  puzzle.push(width);
 }
 for(const [id,action,width,height] of [['tree','wish',568,320],['castle','castle',844,390],['ferris','ferris',390,844],['gate','snow-entry',320,568]]){
  await resize(width,height);
  const spot=LANDMARKS.find(s=>s.id===id),target=secretSpot(action)||spot;
  await page.evaluate(({x,y})=>{
   const s=window.__carnivalWorld.scene;s.cancelRoute();s.position={x,y};s.serverPosition={x,y};
  },target);
  const photo=page.locator('[data-photo-spot="'+id+'"]');
  const interact=page.locator(id==='ferris'?'[data-attraction="ferris"]':'[data-secret="'+action+'"]');
  await interact.waitFor();
  separate(await reachable(photo),await reachable(interact));
  await photo.tap();
  const sheet=page.locator('.photo-sheet');
  assert.equal(await sheet.locator('.photo-spots .is-here strong').textContent(),spot.title);
  const shutter=button('在'+spot.title+'拍照');
  assert.ok(await shutter.isEnabled());
  if(id==='tree'){
   await shutter.tap();
   await sheet.locator('.photo-receipt .keepsake-preview').waitFor({timeout:15000});
  }
  await sheet.getByRole('button',{name:'关闭面板'}).tap();
  await interact.tap();
  if(id==='tree'){
   await page.locator('.wish-sheet').waitFor();
   await button('关闭面板').tap();
  }else if(id==='ferris'){
   await page.waitForFunction(()=>window.__carnivalWorld.scene.environment.rides.effects.get('ferris').until>performance.now());
  }else await page.waitForFunction(action=>window.__carnivalWorld.scene.secrets.remaining(action)>0,action);
  scenes.push(id);
 }
 assert.deepEqual(errors,[]);
 console.log({puzzle,download:true,scenes,photo:true});
}finally{await browser.close();}
