import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {base,installPark} from './isolated-park.mjs';
import {RIDES} from '../packages/park.ts';
import {PHOTO_SPOTS} from '../apps/web/photo-composition.ts';

// node --import tsx tests/remake-ferris-browser.mjs
const spot=PHOTO_SPOTS.find(p=>p.id==='ferris'),wheel=RIDES.ferris;
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
try{
 const context=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'});
 await installPark(context);
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(6000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/');
 await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:45000});
 const light=page.locator('[data-attraction=ferris]'),photo=page.locator('[data-photo-spot=ferris]');
 const view=name=>page.getByRole('button',{name,exact:true});
 const stand=async(x,y)=>page.evaluate(({x,y})=>{
  const s=window.__carnivalWorld.scene;
  s.cancelRoute();s.position={x,y};s.serverPosition={x,y};
 },{x,y});
 const tapWheel=async()=>{
  const p=await page.evaluate(w=>{
   const c=window.__carnivalWorld,cam=c.scene.cameras.main;
   const x=(w.x-cam.worldView.x)*cam.zoom/c.renderScale,y=(w.y-320*w.scale-cam.worldView.y)*cam.zoom/c.renderScale;
   return {x,y,node:document.elementFromPoint(x,y)?.tagName};
  },wheel);
  assert.equal(p.node,'CANVAS',JSON.stringify(p));
  await page.touchscreen.tap(p.x,p.y);
 };
 await view('远景').tap();
 await stand(spot.x,spot.y+spot.zoneRadius+55);
 await page.waitForFunction(({x,y})=>{
  const cam=window.__carnivalWorld.scene.cameras.main.worldView;
  return Math.abs(cam.centerX-x)<20&&Math.abs(cam.centerY-y)<200;
 },{x:spot.x,y:spot.y+spot.zoneRadius+55});
 await tapWheel();
 await page.waitForFunction(()=>window.__carnivalWorld.scene.routeTitle==='去星空摩天轮亮灯');
 await page.waitForFunction(()=>!window.__carnivalWorld.scene.routeTarget);
 await light.waitFor();
 assert.ok(await light.isEnabled(),'Arrival must leave the light button available');
 assert.match(await light.textContent(),/点亮摩天轮/);
 assert.ok(await photo.isVisible());
 await light.tap();
 await page.waitForFunction(()=>window.__carnivalWorld.scene.environment.rides.effects.get('ferris').view.visible);
 assert.ok(await light.isDisabled());
 assert.equal(await view('远景').getAttribute('aria-pressed'),'true');
 const until=await page.evaluate(()=>window.__carnivalWorld.scene.environment.rides.effects.get('ferris').until);
 await tapWheel();
 assert.equal(await page.evaluate(()=>window.__carnivalWorld.scene.routeTarget),null);
 assert.equal(await page.evaluate(()=>window.__carnivalWorld.scene.environment.rides.effects.get('ferris').until),until);
 await photo.tap();
 await view('在星空摩天轮拍照').waitFor();
 await view('关闭面板').tap();
 await view('近景').tap();
 await stand(spot.x+spot.zoneRadius+10,spot.y);
 await light.waitFor({state:'hidden'});
 await photo.waitFor({state:'hidden'});
 await stand(spot.x+spot.zoneRadius-15,spot.y);
 await photo.waitFor();
 await light.waitFor();
 await page.waitForFunction(()=>document.querySelector('[data-attraction=ferris]:enabled'),undefined,{timeout:12000});
 await light.tap();
 await page.waitForFunction(()=>window.__carnivalWorld.scene.environment.rides.effects.get('ferris').until>performance.now());
 assert.equal(await view('近景').getAttribute('aria-pressed'),'true');
 assert.match(await light.textContent(),/远景看全貌/);
 assert.ok(await photo.isVisible());
 await page.setViewportSize({width:320,height:568});
 await view('远景').tap();
 await page.waitForFunction(w=>{
  const s=window.__carnivalWorld.scene,v=s.cameras.main.worldView,cy=w.y-600*w.scale,r=405*w.scale;
  return s.environment.rides.effects.get('ferris').view.visible&&v.contains(s.position.x,s.position.y)
   &&v.contains(w.x-r,cy-r)&&v.contains(w.x+r,cy+r);
 },wheel);
 assert.ok(await light.locator('small').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 assert.deepEqual(errors,[]);
 console.log('Ferris wheel: distant tap, guided arrival, light, replay lock, photo, manual view and outer zone passed');
}finally{await browser.close();}
