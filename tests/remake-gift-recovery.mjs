import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {installPark,base} from './isolated-park.mjs';
import {migrate,openDatabase} from '../apps/server/database.ts';
import {CarnivalService} from '../apps/server/service.ts';
import {memoryDeck} from '../packages/rules.ts';

// Run after pnpm build. Commit with the real service and interrupt just the
// return journey to the browser. The test never opens a persistent database.
const db=await openDatabase(':memory:');
let now=Date.UTC(2026,11,15),browser;
try{
  await migrate(db);
  let draws=0;
  const service=new CarnivalService(db,()=>now,()=>{draws++;return 0;},()=>.99);
  const {id}=await service.invite('礼物回查');
  for(let n=0;n<5;n++){
    const round=await service.start(id,'memory');
    const actions=memoryDeck(round.seed).map((pair,value)=>({pair,value})).sort((a,b)=>a.pair-b.pair)
      .map(({value},i)=>({type:'flip',value,t:500+i*400}));
    now+=9000;
    await service.finish(id,round.id,actions);
  }
  assert.equal((await service.profile(id)).pieces.length,4);
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
  const context=await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await installPark(context);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let eventMode='live',posts=0,reads=0,caseName='rejected',saved;
  const hold=Promise.withResolvers(),committed=Promise.withResolvers();
  await page.route(base+'/api/event',async r=>eventMode==='unavailable'?r.fulfill({status:503,json:{error:'活动信息加载失败'}}):
    r.fulfill({json:{...await service.event(),demo:eventMode==='demo'}}));
  await page.route(base+'/api/me',async r=>{reads++;return r.fulfill({json:await service.profile(id)});});
  await page.route(base+'/api/gifts/compose',async r=>{
    posts++;
    if(caseName==='rejected')return r.fulfill({status:409,json:{error:'礼物合成暂未开放'}});
    if(caseName==='unknown')return r.abort('failed');
    saved=await service.compose(id);
    committed.resolve();await hold.promise;
    await r.fulfill({status:503,json:{error:'合成响应丢失'}});
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  const compose=()=>button('合成我的双旦礼物').tap();
  const ticket=page.locator('.gift-result');
  const enter=async()=>{
    await page.goto(base);
    await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&!c.paused;});
    await button('我的拼图').tap();
  };
  await enter();
  const initial=reads;
  await compose();
  await expect(page.locator('.gift-compose [role=alert]')).toHaveText('礼物合成暂未开放');
  assert.equal(reads,initial);
  caseName='unknown';
  await compose();
  await expect(page.locator('.gift-compose [role=alert]')).toContainText('暂时无法确认合成结果');
  assert.equal(draws,0);assert.equal(posts,2);
  caseName='lost';
  await compose();await committed.promise;
  await button('关闭面板').tap();
  await button('我的拼图').tap();
  await compose();
  await expect(button('正在合成，请稍候…')).toBeDisabled();
  hold.resolve();
  await expect(ticket.locator('code')).toHaveText(saved.redemption.code);
  await expect(ticket).toContainText(saved.gift.name);
  await expect(ticket).toContainText('请向工作人员出示此券');
  assert.equal(posts,3);assert.equal(draws,1);
  assert.equal((await service.event()).drawn,1);
  console.log('PASS definite rejection, unconfirmed gift, lost committed response, reopen and join the same draw');
  eventMode='unavailable';
  await enter();
  await expect(ticket).toContainText('待确认');
  await expect(ticket.locator('code')).toHaveCount(0);
  await expect(ticket).not.toContainText('工作人员');
  eventMode='demo';
  await button('重新确认活动信息').tap();
  await expect(ticket).toContainText('不能领取实物');
  await expect(ticket).not.toContainText('请向工作人员');
  await expect(ticket.locator('code')).toHaveText(saved.redemption.code);
  eventMode='live';
  await service.redeem(saved.redemption.code,'验收员');
  await enter();
  await expect(ticket).toContainText('已领取');
  await expect(ticket.locator('code')).toHaveText(saved.redemption.code);
  assert.equal(posts,3);assert.equal((await service.event()).redeemed,1);
  assert.deepEqual(errors,[]);
  console.log('PASS unknown activity, demo labelling, redeemed status after refresh, single stock deduction');
}finally{await browser?.close();await db.close();}
