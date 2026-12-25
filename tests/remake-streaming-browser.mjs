// Run after pnpm build with node --import tsx tests/remake-streaming-browser.mjs.
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {LANDMARKS} from '../packages/park.ts';
import {COSTUMES, costumeAsset, costumeTexture, defaultCostume} from '../packages/costumes.ts';
import {ACTIVE_RESIDENT_IDS, residentArt} from '../apps/web/resident-roster.ts';
import {base, installPark} from './isolated-park.mjs';

const scenery = name => '/assets/remake-v2/'+name+'.webp';
const castle = scenery('castle');
const rink = scenery('rink');
const outfit = defaultCostume('navigation-qa');
const idle = costumeAsset(outfit,'idle');
const deferred = [
  castle, scenery('tree'), scenery('booth-1'), scenery('ferris-wheel'), rink,
  ...COSTUMES.map((_, index) => costumeAsset(index,'skate')),
];
const browser = await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
const allowRetry = Promise.withResolvers();
try {
  const context = await browser.newContext({
    isMobile:true, hasTouch:true, viewport:{width:390,height:844}, reducedMotion:'reduce',
  });
  await installPark(context);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const requests = new Set(), errors = [];
  let attempts = 0, blockIdle = true;
  page.on('request', request => requests.add(new URL(request.url()).pathname));
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (response.status() >= 400 && !([castle,idle].includes(path) && response.status() === 503)) {
      errors.push(response.status()+' '+path);
    }
  });
  await page.route(url=>url.pathname===idle,route=>blockIdle?route.fulfill({status:503}):route.fallback());
  await page.route(url => url.pathname === castle, async route => {
    if (++attempts === 1) return route.fulfill({status:503,body:'temporary failure'});
    // Keep the retry pending until the player has walked with the preview.
    await allowRetry.promise;
    await route.fallback();
  });

  const button = name => page.getByRole('button',{name,exact:true});
  const openGate = async () => {
    await page.goto(base+'/');
    await page.waitForFunction(() => {
      const world = window.__carnivalWorld;
      return world?.scene?.serverPosition && world.scene.environment.ground.ready &&
        !world.paused && !document.querySelector('.gate-arrival');
    },null,{timeout:45000});
    assert.equal(await button('近景').getAttribute('aria-pressed'),'true');
  };
  const navigate = async id => {
    const place = LANDMARKS.find(p => p.id === id);
    await button('游园地图').tap();
    await page.locator('.guide-attractions .park-overview')
      .getByRole('button',{name:'逛逛'+place.title,exact:true}).tap();
    await page.waitForFunction(({x,y}) => {
      const goal = window.__carnivalWorld.scene.routeTarget;
      return goal?.x === x && goal.y === y;
    },place);
  };
  const previewWidth = key => page.evaluate(key => {
    const textures = window.__carnivalWorld.scene.textures;
    return textures.exists(key) ? textures.get(key).getSourceImage().width : 0;
  },key);
  const waitForOriginal = key => page.waitForFunction(key => {
    const scene = window.__carnivalWorld.scene;
    return scene.textures.get(key).getSourceImage().width === 1500;
  },key,{timeout:16000});

  await openGate();
  const idleKey=costumeTexture(outfit,'idle');
  assert.ok(requests.has(idle));
  assert.equal(await previewWidth(idleKey),160,'Blocked player art should use the idle preview');
  blockIdle=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.waitForFunction(key=>window.__carnivalWorld.scene.textures.get(key).getSourceImage().width===1024,idleKey);
  const cast=await page.evaluate(()=>window.__carnivalWorld.scene.scenery.residents.filter(r=>r.person)
    .map(r=>({id:r.person.id,key:r.actor.body.texture.key,frames:r.actor.body.texture.frameTotal,width:r.actor.body.displayWidth})));
  assert.equal(cast.length,ACTIVE_RESIDENT_IDS.length);
  for(const resident of cast){
    const art=residentArt(resident.id);
    assert.equal(resident.key,art.key);
    assert.equal(resident.frames,16); // base frame plus 3 directions x 5 cels
    assert.ok(Math.abs(resident.width-Math.round(art.size*.94))<.01);
  }
  console.log('PASS admission with blocked outfit, online recovery and 16 resident sheets');
  await page.waitForTimeout(2000);
  const walking=[...requests].filter(path=>path.endsWith('-steps.webp'));
  assert.ok(walking.length>0&&walking.length<cast.length,'Only residents near the gate should load HD art');
  assert.deepEqual(deferred.filter(path => requests.has(path)),[],'Distant HD art requested at the gate');
  const low = await previewWidth('castle');
  assert.ok(low > 0 && low < 1500,'A castle preview must be available before navigation');
  await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === castle && r.status() === 503),
    navigate('castle'),
  ]);
  const start = await page.evaluate(() => {
    const {position,routeTarget} = window.__carnivalWorld.scene;
    return {position:{x:position.x,y:position.y},routeTarget};
  });
  assert.ok(start.routeTarget && Math.hypot(start.routeTarget.x-start.position.x,start.routeTarget.y-start.position.y)>1000,
    'Castle navigation should start fetching before the destination is in view');
  await page.waitForFunction(({x,y}) => {
    const world = window.__carnivalWorld, scene = world.scene;
    return !world.paused && scene.routeTarget && !document.querySelector('.world-recovery') &&
      Math.hypot(scene.position.x-x,scene.position.y-y)>64;
  },start.position);
  assert.equal(await previewWidth('castle'),low,'503 must leave the preview intact');
  allowRetry.resolve();
  await waitForOriginal('castle');
  assert.ok(attempts >= 2,'A failed HD download must retry automatically');
  assert.equal(await page.locator('.world-recovery').count(),0);

  await button('远景').tap();
  assert.equal(await button('远景').getAttribute('aria-pressed'),'true');
  await button('近景').tap();
  assert.equal(await button('近景').getAttribute('aria-pressed'),'true');
  // A panorama can expose the rink. Start a fresh scene in the saved close
  // view to distinguish a nearby request from one made for the panorama.
  requests.clear();
  await openGate();
  assert.ok(!requests.has(rink),'The rink should still be deferred in close view');
  const lowRink = await previewWidth('winter-ice-rink');
  assert.ok(lowRink > 0 && lowRink < 1500);
  await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === rink && r.ok()),
    navigate('rink'),
  ]);
  await waitForOriginal('winter-ice-rink');
  await page.locator('[data-secret=skate]').waitFor({timeout:30000});
  assert.equal(await page.evaluate(() => {
    const image = window.__carnivalWorld.scene.environment.rink.image;
    return image.visible && image.texture.getSourceImage().width;
  }),1500);
  assert.deepEqual(errors,[]);
  console.log('PASS gate deferral, castle prefetch, 503 fallback, movement, retry and full-resolution rink');
} finally {
  allowRetry.resolve();
  await browser.close();
}
