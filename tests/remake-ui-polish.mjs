import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {base,installPark} from './isolated-park.mjs';

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
try {
  const errors=[];
  for(const mobile of [true,false]){
    const sizes=mobile?[[320,568],[360,640],[375,667],[390,844],[568,320],[667,375],[844,390],[768,1024]]:[[1280,800]];
    const context=await browser.newContext({isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',
      viewport:{width:sizes[0][0],height:sizes[0][1]}});
    await installPark(context,{pieces:['A','C']});
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{
      const path=new URL(req.url()).pathname;
      if(/^\/(assets\/Admin-|api\/admin)/.test(path))errors.push('Admin requested on player route '+path);
    });
    await page.goto(base);
    await page.waitForFunction(()=>{
      const world=window.__carnivalWorld;
      return world?.scene?.serverPosition&&world.scene.environment.ground.ready&&!world.paused;
    });
    const button=name=>page.getByRole('button',{name,exact:true});
    const guide=button('游园地图');
    await button('远景').click();
    for(const [width,height] of sizes){
      const size=width+'x'+height;
      await page.setViewportSize({width,height});
      await expect(button('远景')).toHaveAttribute('aria-pressed','true');
      await guide.click();
      const panel=page.getByRole('dialog',{name:'游园地图'});
      const map=panel.locator('.park-overview');
      await expect(map).toBeVisible();
      const pins=map.getByRole('button');
      await expect(pins).toHaveCount(11);
      assert.ok(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth),size+' guide fits horizontally');
      if(width<=390){
        const box=await map.boundingBox();
        assert.ok(box.y+box.height<=height,size+' full map on first screen');
      }
      const boxes=await pins.evaluateAll(nodes=>nodes.map(n=>({
        label:n.ariaLabel,...n.getBoundingClientRect().toJSON()
      })));
      for(const [i,a] of boxes.entries()){
        assert.ok(a.width>=44&&a.height>=44,size+' small target '+a.label);
        for(const b of boxes.slice(i+1)){
          assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,
            size+' overlapping targets '+a.label+' and '+b.label);
        }
        // Check the clickable centre under the sticky toolbar after scrolling.
        await pins.nth(i).evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
        await pins.nth(i).click({trial:true,timeout:2500});
      }
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
      await expect(guide).toBeFocused();
      console.log('PASS',size,'11 distinct map targets, camera mode, focus return');
    }
    await context.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
