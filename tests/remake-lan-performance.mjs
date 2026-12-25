import {chromium} from '@playwright/test';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const host=process.env.CARNIVAL_LAN_HOST||'192.168.20.243',url=`http://${host}:8092/`,out=resolve(import.meta.dirname,'../../../outputs/remake-performance-20261117/lan');
await mkdir(out,{recursive:true});const report={url,errors:[],checks:[],workerRequests:[]};
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:390,height:844}});
page.on('pageerror',e=>report.errors.push(e.message));page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());if(r.url().includes('resident-route-worker'))report.workerRequests.push(r.url());});
try{
 const health=await fetch(url+'api/health');assert.ok(health.ok);assert.ok((await health.json()).demo);
 const music=await fetch(url+'audio/carnival-v5/stage-winter-serenade.mp3');assert.ok(music.ok);assert.ok(music.headers.get('content-type')?.includes('audio'));
 await page.goto(url);await page.getByLabel('实名登录哟~').fill('新版优化局域网验收');await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();
 await page.locator('.world-loading').waitFor({state:'detached',timeout:60000});await page.waitForTimeout(2500);
 await page.getByRole('button',{name:'游园地图',exact:true}).click();await page.locator('.secret-guide summary').click();await page.locator('[data-secret-guide=stage]').click();
 await page.locator('[data-secret=stage]').waitFor({timeout:60000});await page.waitForFunction(()=>document.querySelector('[data-secret=stage]')?.disabled,undefined,{timeout:15000});
 await page.waitForFunction(()=>{const a=document.querySelector('[data-park-music]');return a.currentSrc.includes('stage-winter-serenade')&&!a.paused&&a.currentTime>.5;});
 await page.waitForTimeout(2500);await page.screenshot({path:resolve(out,'stage-playing.png')});
 await page.getByRole('button',{name:'关闭背景音乐',exact:true}).click();assert.equal(await page.locator('[data-park-music]').evaluate(a=>a.paused),true);await page.getByRole('button',{name:'开启背景音乐',exact:true}).click();
 await page.waitForFunction(()=>{const a=document.querySelector('[data-park-music]');return a.currentSrc.endsWith('/park.mp3')&&!a.paused&&!document.querySelector('[data-secret=stage]').disabled;},undefined,{timeout:18000});
 assert.equal(report.workerRequests.length,1);assert.deepEqual(report.errors,[]);report.checks.push('New LAN build loads its route worker, reaches the stage by map autowalk, plays real audio, obeys music mute and restores park BGM');
}catch(e){report.errors.push(e.stack||String(e));process.exitCode=1;}
finally{await browser.close();await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
