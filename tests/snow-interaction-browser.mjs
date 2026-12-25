import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {SNOWMEN} from '../packages/park.ts';
import {renderAudioCue,CUE_RATE} from '../packages/audio-cues.ts';

const url=process.env.CARNIVAL_SNOW_URL||'http://127.0.0.1:8094/';
const out=process.env.CARNIVAL_SNOW_OUT?resolve(process.env.CARNIVAL_SNOW_OUT):resolve(import.meta.dirname,'../../../outputs/interaction-bug-20261118/after');
await mkdir(out,{recursive:true});
const report={url,errors:[],cases:[]};
const cueDuration=renderAudioCue('park','chimes').length/CUE_RATE;
const motionModes=process.env.CARNIVAL_SNOW_MOTION?[process.env.CARNIVAL_SNOW_MOTION]:['no-preference','reduce'];
assert.ok(motionModes.every(mode=>['no-preference','reduce'].includes(mode)));
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const viewport of [{width:1366,height:768},{width:390,height:844}]){
  for(const reducedMotion of motionModes){
   const context=await browser.newContext({viewport,reducedMotion}),page=await context.newPage();
   const result={viewport,reducedMotion,snowmen:[]};report.cases.push(result);
   page.on('pageerror',e=>report.errors.push(e.message));
   page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
   await page.addInitScript(()=>{
    window.__name=f=>f;window.__snowVoices=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){window.__snowVoices.push({at:performance.now(),duration:this.buffer?.duration});return start.apply(this,args);};
   });
   await page.goto(url);
   await page.getByLabel('实名登录哟~').fill('雪人互动验收');
   await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();
   await page.waitForFunction(()=>{const c=window.__carnivalWorld;return c?.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;},undefined,{timeout:60000});
   for(const [key,id] of [['entry','snow-entry']]){
    const snow=SNOWMEN[key],button=page.locator(`[data-secret=${id}]`);
    // Reproduce the old arrival with the visitor in front of the face.
    await page.evaluate(p=>window.__carnivalWorld.visit(p),{x:snow.x,y:snow.y+30});
    await page.waitForFunction(()=>!window.__carnivalWorld.scene.path.length,undefined,{timeout:60000});
    await button.waitFor({state:'visible'});
    await button.click();
    await page.waitForFunction(id=>window.__carnivalWorld.scene.secrets.effects.some(e=>e.id===id),id,{timeout:60000});
    await page.waitForFunction(id=>{const s=window.__carnivalWorld.scene,e=s.secrets.effects.find(e=>e.id===id);return e&&performance.now()-e.at>620;},id);
    const state=await page.evaluate(id=>{
     const s=window.__carnivalWorld.scene,e=s.secrets.effects.find(e=>e.id===id),owner=s.secrets.snowman,cam=s.cameras.main;
     const p=s.secrets.anchor(id),canvas=s.game.canvas.getBoundingClientRect();
     return {position:s.position,server:s.serverPosition,pending:s.pendingSecret,depth:e.view.depth,commands:e.view.commandBuffer.length,visible:e.view.visible,alpha:e.view.alpha,
      owner:{texture:owner.image.texture.key,x:owner.x,y:owner.y,depth:owner.image.depth,cropped:owner.image.isCropped,rotation:owner.image.rotation,visible:owner.image.visible},
      button:document.querySelector(`[data-secret=${id}]`)?.textContent,disabled:document.querySelector(`[data-secret=${id}]`)?.disabled,
      buttonTextClipped:(()=>{const text=document.querySelector(`[data-secret=${id}]>span`);return text.scrollWidth>text.clientWidth+1;})(),
      message:document.querySelector('.secret-message')?.textContent,
      screen:{x:canvas.x+(p.x-cam.worldView.x)*cam.zoom,y:canvas.y+(p.y-cam.worldView.y)*cam.zoom},
      surfaces:s.secrets.effects.length+s.secrets.pool.length,voices:window.__snowVoices};
    },id);
    assert.ok(state.depth>state.owner.depth,'eyelids and snow must render above the actual snowman');
    assert.ok(state.visible&&state.alpha>.8&&state.commands>0&&state.owner.visible,'response must be drawn');
    assert.ok(Math.abs(state.position.x-snow.x)>75,'visitor must stand beside the snowman');
    assert.equal(state.pending,null,'walking must finish instead of hanging');
    assert.equal(state.disabled,true);assert.ok(state.button.includes('雪人给你一个拥抱'));assert.equal(state.buttonTextClipped,false);
    assert.ok(state.message.includes('雪人'));
    assert.equal(state.owner.texture,"snowman-hug");assert.equal(state.owner.cropped,false);assert.equal(state.owner.rotation,0);
    assert.ok(state.voices.some(v=>Math.abs(v.duration-cueDuration)<.001),'snow greeting plays its short chime through the shared audio owner');
    await page.screenshot({path:resolve(out,`${viewport.width}-${reducedMotion}-${id}-playing.png`)});
    await page.waitForFunction(id=>!document.querySelector(`[data-secret=${id}]`)?.disabled,id,{timeout:4500});
    await page.waitForFunction(id=>!window.__carnivalWorld.scene.secrets.effects.some(e=>e.id===id),id);
    await page.waitForTimeout(300);
    const reset=await page.evaluate(id=>{const s=window.__carnivalWorld.scene,p=s.secrets.snowman;return {cropped:p.image.isCropped,remaining:s.secrets.remaining(id),surfaces:s.secrets.effects.length+s.secrets.pool.length};},id);
    assert.equal(reset.cropped,false);assert.equal(reset.remaining,0);
    await page.screenshot({path:resolve(out,`${viewport.width}-${reducedMotion}-${id}-idle.png`)});
    await page.getByRole('button',{name:'关闭游戏音效',exact:true}).click();
    const mutedAt=await page.evaluate(()=>performance.now());
    // Click the actual painted hat/face on the canvas, with sound muted.
    await page.mouse.click(state.screen.x,state.screen.y);
    await page.waitForFunction(id=>window.__carnivalWorld.scene.secrets.effects.some(e=>e.id===id),id,{timeout:5000});
    await page.waitForTimeout(400);
    const repeat=await page.evaluate(({id,mutedAt,duration})=>{const e=window.__carnivalWorld.scene.secrets;return{active:e.effects.some(e=>e.id===id),surfaces:e.effects.length+e.pool.length,chimes:window.__snowVoices.filter(v=>v.at>=mutedAt&&Math.abs(v.duration-duration)<.001).length};},{id,mutedAt,duration:cueDuration});
    assert.equal(repeat.active,true);assert.equal(repeat.surfaces,state.surfaces,'repeat reuses the existing drawing surface');assert.equal(repeat.chimes,0,'mute must suppress the snow chime');
    await page.getByRole('button',{name:'开启游戏音效',exact:true}).click();
    await page.waitForFunction(id=>!window.__carnivalWorld.scene.secrets.effects.some(e=>e.id===id),id);
    result.snowmen.push({id,state,reset,repeat});
    console.log(`PASS ${viewport.width} ${reducedMotion} ${id}: walk beside, draw, UI feedback, 3s replay, canvas click, audio/mute, pooled surface`);
   }
   await context.close();
  }
 }
 assert.deepEqual(report.errors,[]);
}catch(error){report.errors.push(error.stack||String(error));process.exitCode=1;}
finally{await browser.close();await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({url,cases:report.cases.length,errors:report.errors}));}
