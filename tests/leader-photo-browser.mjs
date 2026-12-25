import {LANDMARKS} from '../packages/protocol.ts';
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {writeFile,mkdir} from 'node:fs/promises';
const engine=process.env.QA_ENGINE||'chromium',browser=await ({chromium,webkit})[engine].launch(engine==='chromium'?{channel:'chrome'}:{});
const port=process.env.QA_PORT||'8094',base=process.env.QA_URL||'http://127.0.0.1:'+port,out=process.env.QA_OUT||'../../outputs/leader-playtest-20261118';
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
try{
 await page.goto(base);await page.getByLabel('实名登录哟~').fill('镜头验收');
 await page.getByRole('button',{name:'带上好运，出发'}).tap();
 await page.waitForFunction(()=>window.__carnivalWorld?.scene?.serverPosition&&window.__carnivalWorld.scene.environment.ground.ready,{},{timeout:60000});
 await mkdir(out,{recursive:true});
 const peer=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
 await peer.goto(base);await peer.getByLabel('实名登录哟~').fill('合影伙伴');
 await peer.getByRole('button',{name:'带上好运，出发'}).tap();
 await peer.waitForFunction(()=>Boolean(window.__carnivalWorld?.scene?.serverPosition));
 await page.waitForFunction(()=>[...window.__carnivalWorld.scene.avatars.values()].some(a=>a.player.name==='合影伙伴'));
 for(const id of ['gate','tree','ferris','castle']){
  const {x,y,title}=LANDMARKS.find(p=>p.id===id);
  const open=async()=>{await page.getByRole('button',{name:'游园地图',exact:true}).tap();await page.getByRole('button',{name:/合影留念/}).tap();};
  if(id!=='gate'){
   await open();await page.locator('.photo-spots button').filter({hasText:title}).tap();
   await page.waitForFunction(({x,y})=>{const s=window.__carnivalWorld.scene;return !s.path.length&&Math.hypot(s.position.x-x,s.position.y-y)<125;},{x,y},{timeout:60000});
  }
  if(id==='ferris')await page.setViewportSize({width:320,height:568});
  await open();
  await page.evaluate(id=>{
   const s=window.__carnivalWorld.scene, manager=s.textures, add=manager.addDynamicTexture;
   const real=s.scenery.residents[0].view, friend=id==='gate'?[...s.avatars.values()].find(a=>a.player.name==='合影伙伴'):null;
   friend?.view.setVisible(false);
   real.setPosition(s.self.x-128,s.self.y+25).setVisible(true);
   manager.addDynamicTexture=function(key,...args){
    const t=add.call(this,key,...args);
    if(!key.startsWith('keepsake'))return t;
    manager.addDynamicTexture=add;
    const draw=t.draw;
    t.draw=function(entries,...args){
     window.__photoCapture={castWasVisible:real.visible,includesSelf:entries.includes(s.self),includesFriend:friend?entries.includes(friend.view):null,includesLocalDecoration:entries.some(item=>s.scenery.residents.some(r=>r.view===item)||item.getData('game-host'))};
     return draw.call(this,entries,...args);
    };
    return t;
   };
  },id);
  await page.getByRole('button',{name:'在'+title+'拍照',exact:true}).tap();
  const pic=page.locator('.keepsake-preview');await pic.waitFor({timeout:10000});
  const result=await pic.evaluate(async img=>{await img.decode();const c=document.createElement('canvas');c.width=600;c.height=Math.round(img.height*600/img.width);c.height=Math.round(img.naturalHeight*600/img.naturalWidth);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return{data:[...new Uint8Array(await (await fetch(img.src)).arrayBuffer())],size:[img.naturalWidth,img.naturalHeight]};});
  await writeFile(out+'/'+port+'-'+engine+'-'+id+'.png',Buffer.from(result.data));
  const crop=await page.evaluate(()=>window.__photoCapture),bounds=await pic.boundingBox(),panel=await page.locator('.photo-sheet').boundingBox();
  assert.deepEqual(crop,{castWasVisible:true,includesSelf:true,includesFriend:id==='gate'?true:null,includesLocalDecoration:false});
  assert.ok(bounds.y>=panel.y&&bounds.y+bounds.height<=panel.y+panel.height+.25,'whole portrait fits in the result panel');
  assert.ok(await page.evaluate(()=>window.__carnivalWorld.scene.scenery.residents[0].view.visible),'resident returns to the live view');
  await page.screenshot({path:out+'/'+port+'-'+engine+'-'+id+'-sheet.png'});
  console.log(id,result.size,bounds,panel,crop);
  if(id==='gate')await peer.close();
  await page.getByRole('button',{name:'关闭面板',exact:true}).tap();
 }
 assert.deepEqual(errors,[]);
}finally{console.log(JSON.stringify(errors));await browser.close();}


