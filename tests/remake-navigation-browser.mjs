import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {base,installPark} from './isolated-park.mjs';
import {resolve} from 'node:path';
import {chromium} from '@playwright/test';
import {GAMES,LANDMARKS,WORLD_SPAWN} from '../packages/protocol.ts';
import {PARK_RAIL_STATION,questArrival} from '../packages/park.ts';
import {walkable} from '../packages/navigation.ts';
import {SECRET_SPOTS} from '../apps/web/park-secrets.ts';
import {planWalk} from '../apps/web/park-navigation.ts';
import {PARK_JUNCTIONS,junctionDestinations} from '../apps/web/park-discovery.ts';
import {residentApproach} from '../apps/web/residents.ts';

// Run after pnpm build: node --import tsx tests/remake-navigation-browser.mjs
// Use the production UI and Phaser scene. A local transport echoes movement
// so this exercises clicks and arrival logic without mutating any test server.
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
const desktop=process.argv.includes('--desktop');
const width=desktop?1280:320;
const context=await browser.newContext({viewport:{width,height:desktop?800:700},deviceScaleFactor:1,isMobile:!desktop,hasTouch:true,reducedMotion:'reduce'});
const errors=[];
try{
 await installPark(context);
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
 await page.goto(base+'/');
 await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:45000});
 const map=async()=>page.getByRole('button',{name:'游园地图',exact:true}).click();
 const goal=async target=>{
  await page.waitForFunction(({x,y})=>{
   const target=window.__carnivalWorld.scene.routeTarget;return target?.x===x&&target.y===y;
  },target,{timeout:3000});
 };
 const clean=async()=>{
  await page.getByRole('button',{name:'停止自动带路'}).click();
  await page.waitForFunction(()=>!window.__carnivalWorld.scene.routeTarget);
 };
 const moveTo=(p)=>page.evaluate(p=>{
  const s=window.__carnivalWorld.scene;
  s.cancelRoute();s.position={x:p.x,y:p.y};s.serverPosition={...s.position};
 },p);
 const way=page.locator('.guide-attractions .park-overview');
 const gates=[];
 const zoom=()=>page.evaluate(()=>{const c=window.__carnivalWorld;return c.scene.cameras.main.zoom/c.renderScale;});
 const nearZoom=await zoom();
 const capture=async name=>{
  if(!process.env.NAV_VISUAL_DIR)return;
  const cdp=await context.newCDPSession(page);
  const {data}=await cdp.send('Page.captureScreenshot',{format:'webp',quality:82});
  await cdp.detach();
  await writeFile(resolve(process.env.NAV_VISUAL_DIR,width+'-'+name+'.webp'),Buffer.from(data,'base64'));
 };
 const viewButton=name=>page.getByRole('button',{name,exact:true});
 const castle=LANDMARKS.find(p=>p.id==='castle');
 const renderFrames=n=>page.evaluate(n=>new Promise(resolve=>{
  function step(){if(--n<=0)resolve();else requestAnimationFrame(step);}
  requestAnimationFrame(step);
 }),n);
 if(!desktop&&process.env.NAV_VISUAL_DIR){
  await page.setViewportSize({width:320,height:568});
  await viewButton('远景').tap();await renderFrames(30);await capture('short-gate');
  const action=await page.locator('.near-prompt,.featured-stall').first().boundingBox();
  assert.ok(action&&action.x>width/2+10,'Keep the avatar visible at the gate on short phones');
  await viewButton('近景').tap();await page.setViewportSize({width:320,height:700});await renderFrames(12);
 }
 await capture('gate');
 await map();
 await way.getByRole('button',{name:'逛逛'+castle.title,exact:true}).tap();
 await goal(castle);
 await page.waitForFunction(()=>Number(document.querySelector('.wayfinding [role=progressbar]')?.getAttribute('aria-valuenow'))>=5);
 assert.equal(await page.locator('.route-summary strong').textContent(),castle.title);
 assert.match(await page.locator('.route-summary time').textContent(),/秒/);
 assert.equal(await zoom(),nearZoom);
 if(!desktop)await viewButton('展开小地图').tap();
 await page.locator('.mini-map-tools .overview-route').waitFor({timeout:2500});
 await capture('route');
 await viewButton('远景').tap();await renderFrames(3);
 const wideZoom=await zoom();assert.ok(wideZoom<nearZoom);
 await renderFrames(18);await capture('wide-route');
 await clean();
 await page.locator('.overview-route').waitFor({state:'detached',timeout:2500});
 await moveTo(castle);await renderFrames(42);
 assert.equal(await zoom(),wideZoom,'Walking to the castle respects wide view');
 await capture('castle');
 await viewButton('近景').tap();await renderFrames(3);
 assert.equal(await zoom(),nearZoom,'The castle cannot force wide view');
 if(!desktop)await viewButton('收起小地图').tap();
 if(desktop){
  await page.mouse.move(640,400);await page.mouse.wheel(0,120);
  await page.waitForFunction(z=>{const c=window.__carnivalWorld;return c.scene.cameras.main.zoom/c.renderScale<z;},nearZoom,{timeout:2500});
  const manual=await zoom();
  await moveTo(WORLD_SPAWN);await renderFrames(8);
  assert.equal(await zoom(),manual,'Mouse wheel choice survives moving away');
  await viewButton('近景').tap();
 }
 await moveTo(WORLD_SPAWN);await renderFrames(3);
 assert.equal(await zoom(),nearZoom);
 const stageState=async point=>{
  assert.ok(walkable(point.x,point.y));
  await moveTo(point);
  const previousCull=await page.evaluate(()=>window.__carnivalWorld.scene.environment.lastCull);
  await page.waitForFunction(({point,previousCull})=>{
   const s=window.__carnivalWorld.scene,view=s.cameras.main.worldView;
   return s.environment.lastCull>previousCull&&Math.abs(view.centerX-point.x)<28&&Math.abs(view.centerY-point.y)<240
    &&s.environment.objects.some(o=>o.image.texture.key==='stage'&&o.image.visible);
  },{point,previousCull},{timeout:5000});
  return page.evaluate(()=>{
   const s=window.__carnivalWorld.scene;
   const stage=s.environment.objects.find(o=>o.image.texture.key==='stage').image;
   const slices=s.children.list.filter(o=>o.name==='landmark-reveal');
   const active=slices.filter(o=>o.visible&&o.texture===stage.texture);
   const cornerAlphas=o=>[o.alphaTopLeft,o.alphaTopRight,o.alphaBottomLeft,o.alphaBottomRight];
   const band=s.scenery.residents.filter(r=>r.stage).sort((a,b)=>a.view.x-b.view.x).map(r=>r.view.alpha);
   return {alpha:stage.alpha,cropped:stage.isCropped,active:active.length,allocated:slices.length,
    softened:active.some(o=>cornerAlphas(o).some(alpha=>alpha<1)),
    solid:active.some(o=>cornerAlphas(o).every(alpha=>alpha===1)),band};
  });
 };
 const assertFullStage=(state,message)=>{
  assert.equal(state.alpha,1,message);
  assert.equal(state.cropped,false,message);
  assert.equal(state.active,0,message);
  assert.deepEqual(state.band,[1,1,1],message);
 };
 assertFullStage(await stageState({x:2118,y:3574}),'Passing the stage edge leaves the stage and band intact');
 assert.equal(walkable(1630,3410),false,'The stage floor is closed to visitors');
 assertFullStage(await stageState({x:1990,y:3605}),'The curved front steps stay solid');
 const behind={x:1630,y:3090},away={x:2180,y:3574};
 const covered=await stageState(behind);
 assert.equal(covered.alpha,1,'The whole stage never fades');
 assert.ok(covered.cropped&&covered.active>0&&covered.active<=39&&covered.softened&&covered.solid,
  'A bounded set of stage slices reveals the player while leaving the rest opaque');
 assert.deepEqual(covered.band,[1,1,1],'Visitors behind the shell leave the band fully visible');
 assertFullStage(await stageState(away),'Leaving the stage restores the facade and all musicians');
 const revisit=await stageState(behind);
 assert.equal(revisit.active,covered.active,'The reveal is the same upon return');
 assert.equal(revisit.allocated,covered.allocated,'Revisiting reuses the reveal slices');
 assertFullStage(await stageState(away),'Leaving again clears the reveal');
 gates.push('stage-occlusion');
 for(const [id,key,x,y] of [['ferris','ferris-wheel',1228,1670],['carousel','carousel-canopy',4019,3100]]){
  assert.ok(walkable(x,y));
  await moveTo({x,y});
  await page.waitForFunction(({id,key})=>{
   const ride=window.__carnivalWorld.scene.environment.rides[id];
   return ride.visible&&ride.alpha===1&&ride.list.some(o=>o.texture?.key===key&&o.alpha===1&&o.isCropped)
    &&ride.list.some(o=>o.visible&&o.list?.some(p=>p.visible&&p.texture.key===key&&p.alphaTopLeft<.3));
  },{id,key},{timeout:5000});
  await moveTo(WORLD_SPAWN);
  await page.waitForFunction(id=>{
   const ride=window.__carnivalWorld.scene.environment.rides[id];
   return ride.list.every(o=>!o.isCropped&&o.alpha===1&&(!o.list||!o.visible));
  },id,{timeout:5000});
  gates.push(id+'-occlusion');
 }
 const landmarkState=async (point,id)=>{
  assert.ok(walkable(point.x,point.y));
  await moveTo(point);
  const previousCull=await page.evaluate(()=>window.__carnivalWorld.scene.environment.lastCull);
  await page.waitForFunction(({point,previousCull})=>{
   const s=window.__carnivalWorld.scene,view=s.cameras.main.worldView;
   return s.environment.lastCull>previousCull&&Math.abs(view.centerX-point.x)<28&&Math.abs(view.centerY-point.y)<240;
  },{point,previousCull},{timeout:5000});
  return page.evaluate(id=>{
   const s=window.__carnivalWorld.scene,{rink,rides}=s.environment;
   const image=id==='rink'?rink.image:rides.station;
   const crop=o=>o.isCropped?[o._crop.x,o._crop.y,o._crop.width,o._crop.height]:null;
   const slices=s.children.list.filter(o=>o.name==='landmark-reveal'&&o.visible&&o.texture===image.texture);
   return {visible:image.visible,alpha:image.alpha,crop:crop(image),slices:slices.length,
    softened:slices.some(o=>Math.min(o.alphaTopLeft,o.alphaTopRight,o.alphaBottomLeft,o.alphaBottomRight)<1),
    rearOnly:slices.every(o=>Math.abs(o.depth-rink.rear.depth)<1),
    rear:crop(rink.rear),front:crop(rink.front),rearAlpha:rink.rear.alpha,frontAlpha:rink.front.alpha};
  },id);
 };
 const rinkFront=LANDMARKS.find(p=>p.id==='rink');
 const rinkBase=await landmarkState(rinkFront,'rink');
 assert.ok(rinkBase.visible&&rinkBase.rear?.[3]>0&&rinkBase.front?.[3]>0,'Rink retains its two original depth crops');
 assert.equal(rinkBase.slices,0);
 for(const point of [{x:4220,y:1460},{x:3920,y:1470}]){
  const rink=await landmarkState(point,'rink');
  assert.ok(rink.visible&&rink.slices>0&&rink.softened&&rink.rearOnly,
   'Only the rink rear layer in front of the player gets a local reveal');
  assert.equal(rink.alpha,1);
  assert.equal(rink.crop,null,'The ice floor is not cut by the reveal');
  assert.equal(rink.rearAlpha,1);
  assert.equal(rink.frontAlpha,1);
  assert.deepEqual(rink.front,rinkBase.front,'The front balustrade is outside the reveal');
 }
 const rinkClear=await landmarkState(rinkFront,'rink');
 assert.equal(rinkClear.slices,0,'Leaving the rink clears the reveal');
 assert.deepEqual(rinkClear.rear,rinkBase.rear,'The original rear crop is restored');
 assert.deepEqual(rinkClear.front,rinkBase.front,'The original front crop remains');
 gates.push('rink-occlusion');
 const station=await landmarkState({x:1742,y:470},'station');
 assert.ok(station.visible&&station.alpha===1&&station.slices>0&&station.softened,
  'Even a low station overlap near the player name opens a local reveal');
 const stationClear=await landmarkState(PARK_RAIL_STATION.arrival,'station');
 assert.ok(stationClear.visible&&stationClear.alpha===1);
 assert.equal(stationClear.slices,0,'Walking to the station front clears the reveal');
 assert.equal(stationClear.crop,null,'The intact station artwork is restored');
 gates.push('station-occlusion');
 // Narrow shapes used to miss the face probes. Also check that the sign
 // does not disappear as a walker passes its transparent right margin.
 for(const [key,x,y] of [['gift',2074,4753],['bench',2068,2887],['snowman',3199,4888],['sign',2380,4985],['sign-edge',2470,4985]]){
  assert.ok(walkable(x,y));
  await moveTo({x,y});
  await page.waitForFunction(({key,x,y})=>{
   const s=window.__carnivalWorld.scene;
   if(s.position.x!==x||s.position.y!==y||Math.abs(s.cameras.main.worldView.centerX-x)>40)return false;
   if(key.startsWith('sign')){
    const sign=s.activity.signs.find(o=>o.getData('posted')&&Math.abs(o.x-x)<120);
    return sign?.visible&&(key==='sign'?sign.alpha<.3:sign.alpha===1);
   }
   const item=s.environment.objects.find(o=>o.image.texture.key===(key==='gift'?'cart':key)&&Math.abs(o.x-x)<90&&Math.abs(o.y-y)<120);
   return item?.image.visible&&item.image.alpha<.3&&(key!=='gift'||s.secrets.lid.alpha===item.image.alpha&&s.secrets.gift.alpha===item.image.alpha);
  },{key,x,y},{timeout:4500});
 }
 gates.push('small-object-occlusion');
 await moveTo({x:278,y:1786});
 await page.waitForFunction(()=>window.__carnivalWorld.scene.cameras.main.worldView.contains(278,1786));
 const trainAlpha=await page.evaluate(()=>{
  const s=window.__carnivalWorld.scene,r=s.environment.rides.railway;
  r.setDistance(24080,s.position);
  const behind=r.cars.map(car=>car.alpha);
  r.setDistance(24080,{x:410,y:1786});
  return {behind,clear:r.cars.map(car=>car.alpha)};
 });
 assert.ok(trainAlpha.behind[0]<.3&&trainAlpha.behind[1]<.3&&trainAlpha.behind[3]===1,'Only overlapping cars on the west rail yield');
 assert.deepEqual(trainAlpha.clear,[1,1,1,1]);
 gates.push('train-occlusion');
 for(const g of GAMES){
  await moveTo(WORLD_SPAWN);await map();await way.getByRole('button',{name:'前往'+g.npc,exact:true}).tap({timeout:3500});await goal(questArrival(g));await clean();gates.push(g.id);
 }
 for(const p of LANDMARKS.filter(p=>['castle','ferris','carousel','rink','tree'].includes(p.id))){
  await moveTo(WORLD_SPAWN);await map();
  await way.getByRole('button',{name:'逛逛'+p.title,exact:true}).tap({timeout:3500});
  await goal(p);await clean();gates.push('map:'+p.id);
 }
 for(const p of LANDMARKS){
  if(p.id==='gate')await moveTo(LANDMARKS[0]);else await moveTo(WORLD_SPAWN);
  await map();
  await page.locator('.landmark-shortcuts').getByRole('button',{name:p.title,exact:true}).tap({timeout:3500});
  await goal(p);await clean();gates.push(p.id);
 }
 for(const p of SECRET_SPOTS){
  await moveTo(WORLD_SPAWN);await map();await page.locator('.secret-guide summary').tap();
  await page.locator('[data-secret-guide="'+p.id+'"]').tap();
  await goal(p);await clean();gates.push(p.id);
 }
 assert.ok(!await page.evaluate(()=>window.__stationJump),'Train guide follows the road');
 for(const id of ['gate','tree','ferris','castle']){
  const p=LANDMARKS.find(p=>p.id===id);
  await moveTo(id==='gate'?LANDMARKS[0]:WORLD_SPAWN);await map();
  await page.getByRole('button',{name:/合影留念/}).first().tap();
  await page.locator('.photo-spots').getByRole('button',{name:new RegExp(p.title)}).tap();
  await goal(p);await clean();gates.push('photo:'+id);
 }
 await moveTo({x:828,y:2692});await map();
 await way.getByRole('button',{name:'前往'+GAMES[4].npc,exact:true}).tap();
 await page.locator('.npc-modal').waitFor({timeout:12000});
 assert.equal(await page.locator('.npc-modal h2').innerText(),GAMES[4].npc);
 await page.keyboard.press('Escape');
 await page.locator('.npc-modal').waitFor({state:'hidden'});
 const cocoa=SECRET_SPOTS.find(p=>p.id==='cocoa'),entry=SECRET_SPOTS.find(p=>p.id==='skate');
 for(const [target,ready] of [[cocoa,'cocoa'],[entry,'skate']]){
  const from=[200,260,320].flatMap(r=>Array.from({length:8},(_,i)=>({x:Math.round(target.x+r*Math.cos(i*Math.PI/4)),y:Math.round(target.y+r*Math.sin(i*Math.PI/4))})))
    .find(p=>{const path=planWalk(p,target)?.path;return path?.length===1;});
  assert.ok(from,'A short walk to '+target.id);
  await moveTo(from);await map();await page.locator('.secret-guide summary').tap();
  await page.locator('[data-secret-guide="'+target.id+'"]').tap();
  await page.waitForFunction(id=>{const s=window.__carnivalWorld.scene;return id==='cocoa'?s.secrets.sitting:!!s.skating;},ready,{timeout:5500});
  await renderFrames(4);
  assert.equal(await zoom(),nearZoom,'Interactions keep the selected close view');
  if(ready==='skate'&&process.env.NAV_QA_SHOT)await page.screenshot({path:process.env.NAV_QA_SHOT});
  gates.push('interact:'+target.id);
 }
 await page.locator('[data-skating]').tap();
 const host=GAMES[4],road={x:host.x,y:host.y+42},from=GAMES.map(questArrival)[4];
 assert.ok(walkable(road.x,road.y));
 await moveTo(from);
 await page.waitForFunction(({x,y})=>{
  const v=window.__carnivalWorld.scene.cameras.main.worldView;
  return Math.abs(v.centerX-x)<10&&Math.abs(v.centerY-y)<240;
 },from);
 const screen=await page.evaluate(road=>{
  const s=window.__carnivalWorld.scene,c=s.cameras.main,canvas=s.game.canvas.getBoundingClientRect();
  const start=c.getWorldPoint(0,0),end=c.getWorldPoint(c.width,c.height);
  const x=canvas.x+(road.x-start.x)/(end.x-start.x)*canvas.width;
  const y=canvas.y+(road.y-start.y)/(end.y-start.y)*canvas.height;
  return {x,y};
 },road);
 await page.touchscreen.tap(screen.x,screen.y);
 const direct=await page.evaluate(()=>{
  const s=window.__carnivalWorld.scene;
  return {target:s.routeTarget,destination:s.destination,dialog:!!document.querySelector('.npc-modal')};
 });
 assert.ok(direct.target&&Math.hypot(direct.target.x-road.x,direct.target.y-road.y)<10,JSON.stringify({direct,screen,road}));
 assert.ok(!direct.destination&&!direct.dialog,'Road below a stall host starts walking instead of opening the host dialogue');
 assert.equal(await page.locator('.wayfinding').count(),0,'Short taps leave the scene clear');
 await page.keyboard.press('ArrowRight',{delay:180});
 await page.waitForFunction(()=>!window.__carnivalWorld.scene.routeTarget,{},{timeout:3000});
 for(const junction of PARK_JUNCTIONS){
  for(const destination of junctionDestinations(junction)){
   await moveTo(junction.anchor);
   await page.evaluate(j=>window.__carnivalWorld.ui.onJunction(j),junction);
   await page.locator('[data-destination="'+destination.id+'"]').tap({timeout:3500});
   await goal(destination);await clean();gates.push(junction.id+':'+destination.id);
  }
 }
 await moveTo(WORLD_SPAWN);await map();
 await page.getByRole('button',{name:/我的游园护照/}).tap();
 const friend=page.locator('.passport-residents button').first(),label=await friend.getAttribute('aria-label');
 assert.ok(label?.startsWith('去找'));
 const person=await page.evaluate(name=>{
  const player=window.__carnivalWorld.scene.scenery.residents.find(r=>r.person?.name===name);
  return player&&{id:player.person.id,x:player.view.x,y:player.view.y};
 },label.slice(2));
 assert.ok(person);
 const approach=[210,265,320].flatMap(r=>Array.from({length:8},(_,i)=>({
  x:Math.round(person.x+r*Math.cos(i*Math.PI/4)),y:Math.round(person.y+r*Math.sin(i*Math.PI/4)),
 }))).find(p=>{
  if(!walkable(p.x,p.y))return false;
  const target=residentApproach(p,person);
  return target?.path.length===1;
 });
 assert.ok(approach);
 await moveTo(approach);
 await friend.tap();
 const dialogue=page.locator('[data-resident-dialogue="'+person.id+'"]');
 await dialogue.waitFor({timeout:6500});
 await dialogue.locator('[data-topic="friends"]').tap();
 const referral=dialogue.locator('[data-friend]').first(),referralId=await referral.getAttribute('data-friend');
 await referral.tap();
 await page.waitForFunction(id=>{const s=window.__carnivalWorld.scene;return s.pendingResident===id||!!document.querySelector('[data-resident-dialogue="'+id+'"]');},referralId,{timeout:4000});
 gates.push('passport-resident','resident-referral');
 const curb={x:5259,y:2444};
 await page.evaluate(()=>window.__carnivalWorld.cancelRoute());
 if(await page.locator('[data-resident-dialogue]').count())await page.getByRole('button',{name:'结束聊天'}).click();
 await page.evaluate(p=>{const c=window.__carnivalWorld,s=c.scene;c.setPaused(false);s.cancelRoute();s.position={...p};s.serverPosition={...p};},curb);
 const stick=await page.locator('.joystick').boundingBox();assert.ok(stick);
 const cdp=await context.newCDPSession(page),cx=stick.x+stick.width/2,cy=stick.y+stick.height/2;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx-34,y:cy}]});
 await page.waitForFunction(()=>window.__carnivalWorld.scene.position.x<5165,{},{timeout:5000});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await moveTo(curb);
 const inside={x:5040,y:2400,title:'路面验收'};
 assert.ok(walkable(inside.x,inside.y));
 await page.evaluate(p=>window.__carnivalWorld.visit(p),inside);
 await page.waitForFunction(p=>{const s=window.__carnivalWorld.scene;return !s.routeTarget&&Math.hypot(p.x-s.position.x,p.y-s.position.y)<12;},inside,{timeout:6500});
 if(process.env.CURB_QA_SHOT)await page.screenshot({path:process.env.CURB_QA_SHOT});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({actions:gates.length,nearZoom,wideZoom,narrowRoad:'arrived at the snow lodge and opened its own NPC dialog',manualCancel:'cleared old routes',eastCurb:'escaped with the joystick and auto navigation',width}));
}catch(error){
 console.error(error,errors.slice(-20));process.exitCode=1;
}finally{await browser.close();}
