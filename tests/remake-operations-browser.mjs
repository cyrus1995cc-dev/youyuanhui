// Run with node tests/remake-operations-browser.mjs against the built web client.
// All assets are local and all accounts, stock and actions exist only in memory.
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {base,installPark} from './isolated-park.mjs';

async function mockOperations(context){
  const people=Array.from({length:501},(_,i)=>({
    id:String(i+1),name:'同事'+String(i+1).padStart(3,'0'),pieces:i===500?4:0,code:null,redeemed_at:null,
  }));
  const event={
    demo:true,paused:false,active:4,drawn:0,redeemed:0,total:18,available:14,
    gifts:[{id:'gift-1',name:'许愿卡',total:12,allocated:0,remaining:12},
      {id:'gift-2',name:'糖果盒',total:6,allocated:0,remaining:6}],
    dropPolicy:{version:1,rate:87,pity:2,duplicates:3,maxMisses:1},
  };
  const records=[],calls={redeem:[],gifts:[],draws:[],exports:[],summaries:0};
  const state={event,calls,failSummary:false,failStock:false,failQuery:false,hold:null,errors:[]};
  state.draw=(index,name,code,giftIndex=0)=>{
    const gift=event.gifts[giftIndex],person=people[index];
    Object.assign(person,{name,code,pieces:4});
    gift.allocated++;gift.remaining--;event.drawn++;
    records.push({employee_id:person.id,name,code,gift_id:gift.id,gift_name:gift.name,
      drawn_at:Date.UTC(2026,11,15),redeemed_at:null});
  };
  state.draw(0,'小雪','JD-111');
  state.draw(1,'小冬','JD-222',1);
  await context.route('**/*',route=>route.abort('blockedbyclient'));
  await installPark(context,{restore:false});
  await context.route(base+'/admin',route=>route.fulfill({path:'dist/web/index.html'}));
  await context.route(base+'/api/admin/**',async route=>{
    const request=route.request(),path=new URL(request.url()).pathname.slice('/api/admin/'.length);
    const body=request.postData()?request.postDataJSON():null;
    const reply=(json,status=200)=>route.fulfill({json,status});
    if(request.headers()['x-admin-key']!=='qa-only')return reply({error:'管理密钥不正确'},403);
    switch(path){
      case 'summary':
        calls.summaries++;
        if(state.failSummary){state.failSummary=false;return reply({error:'看板刷新失败'},503);}
        return reply({event,people,participants:people.length});
      case 'invite':
        people.push({id:String(people.length+1),name:body.name,pieces:0,code:null,redeemed_at:null});
        return reply({invite:'qa-invite'});
      case 'gifts':
        calls.gifts.push(body);
        if(state.failStock){state.failStock=false;return reply({error:'库存未保存'},409);}
        event.paused=body.paused;
        event.gifts=body.gifts.map(g=>{
          const allocated=event.gifts.find(old=>old.id===g.id)?.allocated??0;
          return {...g,allocated,remaining:g.total-allocated};
        });
        event.total=event.gifts.reduce((n,g)=>n+g.total,0);event.available=event.total-event.active;
        return reply({ok:true});
      case 'redeem':{
        calls.redeem.push(body.code);
        if(body.code==='JD-222')return reply({error:'未能确认'},503);
        if(body.code==='JD-incomplete')return reply({ok:true});
        const record=records.find(r=>r.code===body.code);
        if(!record)return reply({error:'未找到兑奖凭证'},404);
        const alreadyRedeemed=record.redeemed_at!==null;
        if(!alreadyRedeemed){
          record.redeemed_at=Date.UTC(2026,11,16);
          people.find(p=>p.code===body.code).redeemed_at=record.redeemed_at;
          event.redeemed++;
        }
        return reply({name:record.name,giftName:record.gift_name,alreadyRedeemed,redeemedAt:record.redeemed_at});
      }
      case 'draws':{
        calls.draws.push(body);
        if(state.failQuery){state.failQuery=false;return reply({error:'查询未完成'},503);}
        const matches=records.filter(r=>(!body.giftId||body.giftId===r.gift_id)&&
          [r.name,r.gift_name,r.code].some(value=>value.includes(body.search)));
        const hold=state.hold;
        if(hold){state.hold=null;await hold.release.promise;}
        return reply({records:matches});
      }
      case 'draws/export':
        calls.exports.push(body);
        return reply({csv:'姓名,礼物\n小雪,许愿卡',fileName:'qa.csv'});
      default:
        state.errors.push('Unexpected admin API '+path);
        return reply({error:'未配置测试接口'},404);
    }
  });
  return state;
}

async function checkOperations(browser,mobile){
  const context=await browser.newContext({
    viewport:mobile?{width:390,height:800}:{width:1366,height:900},
    isMobile:mobile,hasTouch:mobile,acceptDownloads:false,serviceWorkers:'block',
  });
  try{
    const state=await mockOperations(context),{calls}=state;
    const page=await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror',error=>state.errors.push(error.message));
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true});
    const click=name=>button(name).click();
    const participants=page.locator('.participants'),rows=participants.locator('tbody tr');
    const stock=page.locator('.gift-stock-table input[type=number]').first();
    const rate=page.locator('.drop-config input'),paused=page.getByLabel('暂停新挑战与首次合成');
    const code=page.locator('#redeem-code'),notice=page.locator('.admin-notice');
    const refresh=button('刷新参与记录');
    const response=path=>page.waitForResponse(base+'/api/admin/'+path);
    async function withSummary(action,status=200){
      const [result]=await Promise.all([response('summary'),click(action)]);
      assert.equal(result.status(),status);
      await expect(refresh).toBeEnabled();
    }
    await page.goto(base+'/admin');
    await page.locator('#admin-key').fill('qa-only');
    await withSummary('进入管理台');
    await expect(rows).toHaveCount(50);
    await expect(participants).toContainText('共 501 人');
    await expect(button('上一页',participants)).toBeDisabled();
    for(let i=1;i<11;i++)await button('下一页',participants).click();
    await expect(participants).toContainText('11 / 11');
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('同事501');
    await expect(rows).toContainText('待合成');
    await expect(button('下一页',participants)).toBeDisabled();

    await stock.fill('10000');
    await expect(button('保存礼物库存')).toBeDisabled(); // Another gift still has six units.
    await stock.fill('23');await rate.fill('60');await paused.check();
    const drafts=async()=>{
      await expect(stock).toHaveValue('23');await expect(rate).toHaveValue('60');
      await expect(paused).toBeChecked();await expect(button('撤销库存编辑')).toBeVisible();
    };
    await withSummary('刷新参与记录');
    await drafts();
    await page.locator('#employee-name').fill('小金');
    await withSummary('生成专属邀请码');
    await expect(page.locator('.invite-result code')).toHaveText('qa-invite');
    await expect(participants).toContainText('共 502 人');
    await drafts();

    const redeem=async(accept=true)=>{
      page.once('dialog',dialog=>accept?dialog.accept():dialog.dismiss());
      await click('确认核销');
    };
    await code.fill('JD-111');await redeem(false);
    assert.equal(calls.redeem.length,0);
    state.failSummary=true;
    await redeem();
    await expect(notice).toContainText('列表未更新');
    await expect(notice).toContainText('小雪核销成功');
    await expect(notice).toContainText('请交付许愿卡');
    await expect(code).toHaveValue('');
    assert.deepEqual(calls.redeem,['JD-111']);
    await code.fill('JD-111');await redeem();
    await expect(notice).toContainText('已领取，请勿重复发放');
    await expect(refresh).toBeEnabled();
    await expect(code).toHaveValue('');
    const summaries=calls.summaries;
    await code.fill('JD-222');await redeem();
    await expect(notice).toContainText('未收到核销确认');
    await expect(notice).not.toContainText(/核销成功|请交付/);
    await expect(code).toHaveValue('JD-222');
    assert.equal(calls.summaries,summaries);
    assert.deepEqual(calls.redeem,['JD-111','JD-111','JD-222']);
    await code.fill('JD-incomplete');
    await expect(notice).toHaveCount(0);
    await redeem();
    await expect(notice).toContainText('未收到核销确认');
    await expect(notice).not.toContainText(/核销成功|请交付/);
    await expect(code).toHaveValue('JD-incomplete');
    await drafts();

    state.failStock=true;
    await click('保存礼物库存');
    await expect(notice).toContainText('库存未保存');
    await drafts();
    state.failSummary=true;
    await withSummary('保存礼物库存',503);
    await expect(notice).toContainText('礼物库存已保存');
    await expect(notice).toContainText('列表未更新');
    assert.equal(calls.gifts.length,2);
    assert.equal(calls.gifts[1].gifts[0].total,23);
    assert.equal(calls.gifts[1].paused,true);
    await expect(button('撤销库存编辑')).toHaveCount(0);
    await expect(stock).toHaveValue('23');await expect(paused).toBeChecked();
    // After saving, a fresh value from a second operator must be visible.
    Object.assign(state.event.gifts[0],{total:24,remaining:23});
    state.event.paused=false;
    await withSummary('刷新参与记录');
    await expect(stock).toHaveValue('24');await expect(paused).not.toBeChecked();
    await expect(rate).toHaveValue('60');

    const filter=page.getByLabel('查询中奖记录'),category=page.getByLabel('筛选礼物品类');
    const csv=button('导出名单 CSV'),print=button('打印核对名单');
    const winners=page.locator('.gift-records tbody tr');
    await expect(winners).toHaveCount(2);await expect(csv).toBeEnabled();
    await filter.fill(' 小雪 ');await category.selectOption('gift-1');
    await expect(csv).toBeDisabled();await expect(print).toBeDisabled();
    await Promise.all([response('draws'),click('刷新中奖记录')]);
    await expect(button('查询')).toBeEnabled();
    assert.deepEqual(calls.draws.at(-1),{search:'',giftId:''});
    await expect(csv).toBeDisabled();await expect(print).toBeDisabled();
    state.failQuery=true;
    await click('查询');
    await expect(page.locator('.gift-records [role=alert]')).toHaveText('查询未完成');
    await expect(csv).toBeDisabled();await expect(print).toBeDisabled();
    assert.equal(calls.exports.length,0);

    // A new draw refreshes the submitted filter before its slow first reply.
    // The late response must not replace the newer two-person list.
    const applied={search:'小雪',giftId:'gift-1'};
    const hold={release:Promise.withResolvers()};
    state.hold=hold;
    try{
      await click('查询');await expect.poll(()=>state.hold===null).toBe(true);
      state.draw(2,'小雪同事','JD-333');
      await Promise.all([response('draws'),withSummary('刷新参与记录')]);
      await expect(csv).toBeEnabled();
      assert.deepEqual(calls.draws.slice(-2),[applied,applied]);
      await expect(winners.last()).toContainText('JD-333');
      const late=response('draws');
      hold.release.resolve();await (await late).finished();
    }finally{hold.release.resolve();}
    await expect(winners).toHaveCount(2);await expect(winners.last()).toContainText('JD-333');
    await Promise.all([response('draws/export'),csv.click()]);
    assert.deepEqual(calls.exports,[applied]);
    await print.click();
    const preview=page.getByRole('dialog',{name:'中奖名单打印预览'});
    await expect(preview.locator('tbody tr')).toHaveCount(2);
    await expect(preview).toContainText('小雪同事');
    await click('关闭打印预览');
    await filter.fill('小冬');
    await expect(csv).toBeDisabled();await expect(print).toBeDisabled();
    await expect(winners.last()).toContainText('JD-333');
    state.event.total=0;
    await withSummary('刷新参与记录');
    await expect(page.locator('.stock-warning')).toContainText('不会掉落拼图');
    state.event.total=30;
    await withSummary('刷新参与记录');
    await expect(page.locator('.stock-warning')).toHaveCount(0);
    assert.deepEqual(state.errors,[]);
    console.log('PASS',mobile?'mobile':'desktop','501 participants, drafts, confirmations, stock saves, filter races and exports');
  }finally{await context.close();}
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
try{
  await checkOperations(browser,true);
  await checkOperations(browser,false);
}finally{await browser.close();}
