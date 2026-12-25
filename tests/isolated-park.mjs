import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';

// Serve the built park locally. Echo motion in the scene without real accounts.
export const base='http://carnival-navigation.test';
const roots=[process.env.PARK_QA_DIST||'dist/web','public','../../christmas-carnival/public'].map(p=>resolve(p));
const bridge=`
 const worldClass=CLASS_NAME;
 worldClass.prototype.connect=async function(){
  this.selfId='1';
  this.room={connection:{isOpen:true},send:(kind)=>{if(kind==='visit-station')window.__stationJump=true;},leave:async()=>{}};
  this.game.events.on('poststep',()=>{
   const s=this.scene;
   if(s?.self)s.receiveMotion({online:1,self:{id:'1',x:Math.round(s.position.x),y:Math.round(s.position.y)},moves:[]});
  });
  this.ui.onStatus('已连接');
 };
`;

export async function installPark(context,{pieces=[],restore=true}={}){
 const profile={id:'navigation-qa',name:'寻路验收',pieces,completed:[],allocation:null,gift:null,redemption:null};
 await context.route(base+'/**',async route=>{
  let path=new URL(route.request().url()).pathname;
  if(path==='/api/event')return route.fulfill({json:{demo:true,gifts:[],available:40}});
  if(path==='/api/me')return route.fulfill({json:profile});
  if(path==='/api/demo-login')return route.fulfill({json:{token:'navigation-qa',profile}});
  if(path==='/')path='/index.html';
  for(const root of roots){
   const file=resolve(root,'.'+path);
   if(!await stat(file).then(s=>s.isFile()).catch(()=>false))continue;
   if(/^\/assets\/world-.*\.js$/.test(path)){
    const js=await readFile(file,'utf8'),local=/([\w$]+) as WorldController\b/.exec(js)?.[1];
    assert.ok(local,'Built controller export');
    return route.fulfill({body:js+'\n'+bridge.replace('CLASS_NAME',()=>local),contentType:'text/javascript'});
   }
   return route.fulfill({path:file});
  }
  await route.fulfill({status:404});
 });
 if(restore)await context.addInitScript(()=>localStorage.setItem('jiudun-carnival-remake-session','navigation-qa'));
}
