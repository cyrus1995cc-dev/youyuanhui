// In game/: node --import tsx tests/remake-gestures-browser.mjs
// Set PEER_PREVIEW_DIST to test a separate build. Both browser sessions use
// a real Colyseus room on loopback and a disposable in-memory database.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {COSTUMES,costumeAsset,costumeTexture} from '../packages/costumes.ts';
import {GREETINGS} from '../packages/greetings.ts';
import {STAGE_BEAT_MS,STAGE_MUSIC_URL} from '../packages/stage-performance.ts';
import {LANDMARKS} from '../packages/park.ts';

const host='127.0.0.1',port=Number(process.env.GESTURE_QA_PORT||44070);
const url='http://'+host+':'+port;
const root=new URL('../',import.meta.url);
const output=new URL('test-results/wand-1217/',root);
const env={...process.env,HOST:host,PORT:String(port+1),REALTIME_PORT:String(port+2),
  NODE_ENV:'test',DATABASE_URL:':memory:',ADMIN_KEY:'isolated-gesture-test'};
const children=[],logs=[],errors=[];
const senderName='快乐小鹿',observerName='冬游伙伴';
const actions=['wave','heart','clap','cheer'];
const poses={
  wave:['wave',0,3],heart:['gestures',8,9],clap:['gestures',10,11],
  cheer:['gestures',12,15],wand:['gestures',0,7],idle:['idle',0,15],walk:['walk',0,15],
};
const stage=LANDMARKS.find(p=>p.id==='stage');
let browser;

function launch(args){
  const child=spawn(process.execPath,args,{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  children.push(child);
  for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{
    logs.push(String(data));
    if(logs.length>20)logs.shift();
  });
}

async function login(name,mobile){
  const page=await browser.newPage({
    viewport:mobile?{width:390,height:844}:{width:1280,height:800},
    deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'no-preference',
  });
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push([name,e.message]));
  page.on('response',r=>{if(r.status()>=400)errors.push([name,r.status(),new URL(r.url()).pathname]);});
  const reply=await page.request.post(url+'/api/demo-login',{data:{name}});
  assert.ok(reply.ok(),'isolated login');
  const {token}=await reply.json();
  await page.addInitScript(value=>{
    localStorage.setItem('jiudun-carnival-remake-session',value);
    sessionStorage.setItem('carnival-controls-seen','1');
  },token);
  await page.goto(url,{timeout:45000});
  await page.waitForFunction(()=>{
    const c=window.__carnivalWorld;
    return c?.room?.connection.isOpen&&c.scene?.serverPosition&&c.scene.environment.ground.ready&&!c.paused;
  },undefined,{timeout:45000});
  return page;
}

async function capture(page,name){
  const cdp=await page.context().newCDPSession(page);
  try{
    const {data}=await cdp.send('Page.captureScreenshot',{format:'webp',quality:82});
    await writeFile(new URL(name+'.webp',output),Buffer.from(data,'base64'));
  }finally{await cdp.detach();}
}

async function pose(page,index,action,remote){
  const [part,min,max]=poses[action],key=costumeTexture(index,part);
  await page.waitForFunction(({senderName,index,remote,key,min,max,action})=>{
    const c=window.__carnivalWorld,s=c.scene;
    const actor=remote?[...s.avatars.values()].find(a=>a.player.name===senderName)?.actor:s.self.getData('actor');
    const body=actor?.body,frame=Number(body?.frame.name);
    return !c.paused&&c.room.connection.isOpen&&actor?.costume===index&&actor.view.visible&&body.visible&&
      body.texture.key===key&&frame>=min&&frame<=max&&!!actor.wandGlow?.visible===(action==='wand');
  },{senderName,index,remote,key,min,max,action},{timeout:4500}).catch(async error=>{
    const state=await page.evaluate(()=>{
      const world=window.__carnivalWorld,s=world.scene;
      const actor=a=>[a.costume,a.view.visible,a.body.texture.key,a.body.frame.name,a.facing];
      return {paused:world.paused,self:actor(s.self.getData('actor')),peers:[...s.avatars.values()].map(a=>actor(a.actor))};
    });
    throw new Error((remote?'observer':'sender')+' expected '+key+' frames '+min+'–'+max+', got '+JSON.stringify(state),{cause:error});
  });
}

async function openPanel(page){
  await page.getByRole('button',{name:'遇见伙伴',exact:true}).click();
  const panel=page.locator('.greeting-card');
  await panel.waitFor();
  await panel.evaluate(node=>Promise.all(node.getAnimations().map(a=>a.finished.catch(()=>{}))));
  return panel;
}

async function inspectPanel(page,index,tag){
  const panel=await openPanel(page);
  const row=panel.locator('[data-gesture]');
  const cells=await row.evaluateAll(nodes=>nodes.map(node=>{
    const r=node.getBoundingClientRect(),style=getComputedStyle(node.querySelector('span'));
    return {action:node.dataset.gesture,x:r.x,y:r.y,width:r.width,height:r.height,src:style.backgroundImage,
      offset:style.backgroundPositionX,onScreen:r.top>=0&&r.left>=0&&r.bottom<=innerHeight&&r.right<=innerWidth};
  }));
  assert.deepEqual(cells.map(c=>c.action),actions);
  assert.ok(cells.every(c=>c.onScreen&&c.width>=44&&c.height>=44&&Math.abs(c.y-cells[0].y)<1),JSON.stringify(cells));
  assert.equal(new Set(cells.map(c=>c.offset)).size,4,'Four distinct atlas columns');
  const path=costumeAsset(index,'gestures-preview');
  assert.ok(cells.every(c=>c.src.includes(path)),'Panel follows the selected outfit');
  const ratio=await page.evaluate(async path=>{
    const image=new Image();image.src=path;await image.decode();return image.naturalWidth/image.naturalHeight;
  },path);
  assert.equal(ratio,4,'Four square preview cells');
  assert.equal(await panel.locator('[data-greeting]').count(),4);
  assert.ok(await panel.evaluate(node=>node.scrollWidth<=node.clientWidth+1),'No horizontal panel overflow');
  await page.locator('.toast').waitFor({state:'hidden',timeout:4500});
  await capture(page,'panel-'+tag);
  return panel;
}

async function greeting(page,text){
  await page.waitForFunction(({senderName,text})=>{
    const c=window.__carnivalWorld,s=c.scene;
    const id=c.playerName===senderName?c.selfId:[...s.avatars.values()].find(peer=>peer.player.name===senderName)?.player.id;
    const bubble=s.greetings.entries.get(id);
    return bubble?.view.visible&&bubble.paper.list.some(label=>label.text===text);
  },{senderName,text},{timeout:3500});
}

try{
  await mkdir(output,{recursive:true});
  launch(['--import','tsx','apps/server/index.ts']);
  launch(['node_modules/vite/bin/vite.js','preview','--host',host,'--port',String(port),'--strictPort',
    '--outDir',process.env.PEER_PREVIEW_DIST||'dist/web']);
  let healthy=false;
  for(let i=0;i<120&&!healthy&&children.every(p=>p.exitCode===null);i++){
    healthy=await fetch(url+'/api/health',{signal:AbortSignal.timeout(550)})
      .then(async response=>response.ok&&await response.json()).catch(()=>false);
    if(!healthy)await delay(150);
  }
  assert.ok(healthy?.ok&&healthy.demo&&healthy.storage.includes('PGlite')&&children.every(p=>p.exitCode===null),
    'Fresh in-memory backend and isolated preview');
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server',
    '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  const [mobile,desktop]=await Promise.all([login(senderName,true),login(observerName,false)]);
  const both=(index,action)=>Promise.all([pose(mobile,index,action,false),pose(desktop,index,action,true)]);
  const change=async index=>{
    await mobile.getByRole('button',{name:'游园地图',exact:true}).tap();
    await mobile.getByRole('button',{name:/我的游园护照/}).tap();
    await mobile.getByRole('button',{name:'换上'+COSTUMES[index].name,exact:true}).tap();
    await mobile.getByRole('button',{name:'关闭面板',exact:true}).tap();
    await both(index,'idle');
  };
  const views=[{width:320,height:568},{width:844,height:390},{width:390,height:844},{width:390,height:844}];
  for(const [index,action] of actions.entries()){
    await mobile.setViewportSize(views[index]);
    await change(index);
    const panel=await inspectPanel(mobile,index,COSTUMES[index].id);
    await panel.locator('[data-gesture="'+action+'"]').tap();
    await panel.waitFor({state:'detached'});
    await both(index,action);
    await Promise.all([capture(mobile,action+'-local'),capture(desktop,action+'-peer')]);
    await both(index,'idle');
    console.log('PASS',COSTUMES[index].id,action,'local and remote');
  }
  await change(2);
  const desktopPanel=await openPanel(desktop);
  await capture(desktop,'panel-desktop');
  await desktopPanel.getByRole('button',{name:'关闭遇见伙伴'}).click();
  for(const [index,preset] of GREETINGS.entries()){
    const panel=await openPanel(mobile);
    const button=panel.locator('[data-greeting="'+preset.id+'"]');
    await button.tap({timeout:7000});
    await panel.waitFor({state:'detached'});
    await Promise.all([both(2,actions[index]),greeting(mobile,preset.text),greeting(desktop,preset.text)]);
    if(index===0){
      await both(2,'idle');
      const duringCooldown=await openPanel(mobile);
      assert.ok(await duringCooldown.locator('[data-greeting="wave"]').isDisabled());
      await duringCooldown.locator('[data-gesture="heart"]').tap();
      await both(2,'heart');
    }
    await both(2,'idle');
  }
  const custom=await openPanel(mobile);
  await custom.getByRole('button',{name:'写一句自己的祝福'}).tap();
  const input=custom.getByLabel('想对附近伙伴说什么？'),send=custom.getByLabel('发送自定义祝福');
  await input.fill('祝'.repeat(25));assert.ok(await send.isDisabled());
  const text='一起去听音乐吧';
  await input.fill(text);
  await capture(mobile,'panel-custom');
  await send.tap({timeout:7000});
  await Promise.all([both(2,'wave'),greeting(mobile,text),greeting(desktop,text)]);
  await capture(desktop,'custom-peer');
  console.log('PASS four preset greetings, separate cooldowns and custom message');

  // Walk both clients from the gate through the actual authority and routing.
  // Stand the observer alongside the sender so the two sprites don't overlap.
  await Promise.all([mobile,desktop].map(async page=>{
    await page.evaluate(()=>window.__carnivalWorld.discover('stage'));
    await page.waitForFunction(stage=>{
      const s=window.__carnivalWorld.scene;
      return !s.routeTarget&&s.secrets.stageAge>=0&&Math.hypot(s.serverPosition.x-stage.x,s.serverPosition.y-stage.y)<140;
    },stage,{timeout:60000});
  }));
  const offset=await desktop.evaluate(()=>window.__carnivalWorld.scene.serverPosition.x);
  await desktop.keyboard.down('ArrowLeft');
  try{
    await desktop.waitForFunction(x=>window.__carnivalWorld.scene.serverPosition.x<x-95,offset,{timeout:3000});
  }finally{await desktop.keyboard.up('ArrowLeft');}
  await both(2,'idle');
  const wand=mobile.getByRole('button',{name:/挥动荧光棒/});
  await mobile.waitForFunction(path=>{
    const a=document.querySelector('[data-park-music]');return a?.currentSrc.endsWith(path)&&!a.paused;
  },STAGE_MUSIC_URL,{timeout:3500});
  const start=Date.now();
  await wand.tap();
  await both(2,'wand');
  await Promise.all([capture(mobile,'wand-local'),capture(desktop,'wand-peer')]);
  // Continue across more than one complete gesture, in time with the music.
  for(let beat=1;beat<=5;beat++){
    await delay(Math.max(0,start+beat*STAGE_BEAT_MS-Date.now()));
    await wand.tap();
  }
  await delay(250);
  await both(2,'wand');
  await mobile.keyboard.down('ArrowRight');
  try{await both(2,'walk');}finally{await mobile.keyboard.up('ArrowRight');}
  await both(2,'idle');
  await capture(mobile,'wand-ended');
  await mobile.waitForFunction(()=>{
    const world=window.__carnivalWorld,a=document.querySelector('[data-park-music]');
    return world.scene.secrets.stageAge<0&&a?.currentSrc.endsWith('/park.mp3')&&!a.paused;
  },undefined,{timeout:16000});
  assert.deepEqual(errors,[]);
  console.log('PASS two stage visits, sustained glowstick, walking recovery and music restoration');
}catch(error){
  console.error(error,errors,logs.slice(-8));process.exitCode=1;
}finally{
  await browser?.close();
  for(const child of children)child.kill();
}
