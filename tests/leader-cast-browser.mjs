import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {ACTIVE_RESIDENT_IDS,residentArt} from '../apps/web/resident-roster.ts';
const url=process.env.QA_URL||'http://127.0.0.1:8094/';
const out=process.env.QA_OUT||'../../outputs/leader-playtest-20261118/resident-art-review';
const engine=process.env.QA_ENGINE||'chromium';
const browser=await ({chromium,webkit})[engine].launch(engine==='chromium'?{channel:'chrome'}:{});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
try{
 await mkdir(out,{recursive:true});
 await page.goto(url);
 await page.getByLabel('实名登录哟~').fill('小镇居民造型验收');
 await page.getByRole('button',{name:'带上好运，出发'}).tap();
 await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},{},{timeout:60000});
 const cast=await page.evaluate(()=>window.__carnivalWorld.scene.scenery.residents.filter(r=>r.person).map(r=>({
  id:r.person.id,key:r.actor.body.texture.key,width:r.actor.body.displayWidth,height:r.actor.body.displayHeight,
  frame:Number(r.actor.body.frame.name),frameCount:r.actor.body.texture.frameTotal,
 })));
 assert.equal(cast.length,16);
 for(const r of cast){const art=residentArt(r.id);assert.ok(art);assert.equal(r.key,art.key);assert.ok(r.frame>=art.first&&r.frame<=art.first+14);assert.ok(Math.abs(r.width-Math.round(art.size*.94))<.01);assert.equal(r.height,r.width);assert.equal(r.frameCount,16);}
 // Observe the natural crowd motions using the existing navigation clock.
 await page.waitForFunction(()=>window.__carnivalWorld.scene.scenery.residents.some(r=>r.person&&r.view.visible&&r.actor.moving&&Number(r.actor.body.frame.name)%5!==0),{},{timeout:30000});
 await page.screenshot({path:out+'/'+engine+'-resident-walking.png'});
 await page.getByRole('button',{name:'游园地图',exact:true}).tap();
 await page.getByRole('button',{name:/我的游园护照/}).tap();
 await page.getByRole('button',{name:/展开全部.*位朋友/}).tap();
 const avatars=page.locator('.passport-residents .passport-friend-avatar img');
 assert.equal(await avatars.count(),16);
 const urls=await avatars.evaluateAll(list=>list.map(i=>i.getAttribute('src')));
 assert.deepEqual([...urls].sort(),ACTIVE_RESIDENT_IDS.map(id=>residentArt(id).portrait).sort());
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.passport-residents .passport-friend-avatar img')).every(img=>img.complete&&img.naturalWidth===128));
 await page.getByRole('button',{name:'去找栗子',exact:true}).tap();
 const talk=page.locator('[data-resident-dialogue="elf-5"]');await talk.waitFor({timeout:60000});
 assert.equal(await talk.locator('header img').getAttribute('src'),residentArt('elf-5').portrait);
 await talk.getByRole('button',{name:'和我说说你认识的人吧'}).tap();
 const friend=talk.locator('[data-friend]');
 if(await friend.count())assert.ok(ACTIVE_RESIDENT_IDS.includes(await friend.getAttribute('data-friend')));
 await page.screenshot({path:out+'/'+engine+'-resident-dialogue.png'});
 await talk.getByRole('button',{name:'结束聊天'}).tap();
 const point=await page.waitForFunction(()=>{
  const {scene,paused}=window.__carnivalWorld;
  const r=scene.scenery.get('elf-5'),camera=scene.cameras.main,canvas=scene.game.canvas;
  if(paused||!r?.view.visible)return;
  const world={x:r.view.x,y:r.view.y-r.actor.body.displayHeight*.74};
  if(scene.scenery.hit(world)!==r)return;
  const origin=camera.getWorldPoint(0,0),rect=canvas.getBoundingClientRect();
  const x=(world.x-origin.x)*camera.zoom,y=(world.y-origin.y)*camera.zoom;
  return x>0&&x<camera.width&&y>0&&y<camera.height&&{
   x:rect.left+x/camera.width*rect.width,y:rect.top+y/camera.height*rect.height,
  };
 },{},{timeout:10000}).then(p=>p.jsonValue());
 await page.screenshot({path:out+'/'+engine+'-resident-map.png'});
 await page.touchscreen.tap(point.x,point.y);
 await talk.waitFor({timeout:10000});
 assert.deepEqual(errors,[]);
 console.log('16 illustrated identities, 4 atlases, walking frames, loaded passport portraits, and dialogue by both map tap and passport:',engine);
}finally{console.log(JSON.stringify(errors));await browser.close();}
