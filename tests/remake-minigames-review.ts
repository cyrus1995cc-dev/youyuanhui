import {chromium} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {GAMES,type Challenge} from '../packages/protocol.ts';
import {memoryDeck,spotRounds} from '../packages/rules.ts';
import {SPOT_SCENES} from '../packages/spot-scenes.ts';

const out=process.env.REVIEW_OUT||'../evidence/minigames-v3';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
await page.addInitScript(()=>{(window as any).__name=(fn:any)=>fn;});
const selected=process.argv.slice(2);
const report:any=selected.length?JSON.parse(await readFile(out+'/report.json','utf8')):{errors:[],games:[]};
if(selected.length){delete report.failure;report.games=report.games.filter((g:any)=>!selected.includes(g.id));}
let challenge:Challenge;
page.on('pageerror',e=>report.errors.push(e.message));
page.on('response',async r=>{
 if(r.status()>=400)report.errors.push(r.status()+' '+r.url());
 if(r.url().endsWith('/challenges/start')&&r.ok())challenge=await r.json();
});
page.on('dialog',d=>d.accept());
const ready=()=>page.waitForFunction(()=>{const c=(window as any).__carnivalWorld;return c?.scene?.serverPosition&&!c.paused;},undefined,{timeout:60000});
try{
 await page.goto(process.env.REVIEW_URL||'http://localhost:8092/');await page.getByLabel('实名登录哟~').fill('小游戏场景验收');await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();await ready();
 for(const game of GAMES.filter(g=>!selected.length||selected.includes(g.id))){
  await page.setViewportSize({width:1440,height:900});
  await page.evaluate(g=>(window as any).__carnivalWorld.navigate(g),game);
  await page.locator('.npc-modal').waitFor({state:'visible',timeout:45000});
  await page.getByRole('button',{name:'先练习一下',exact:true}).click();
  await page.locator('.minigame[data-phase="playing"]').waitFor({timeout:20000});
  const item:any={id:game.id,views:[],inputs:[]};report.games.push(item);
  if(game.id==='runner'){
   await page.getByLabel('跳跃',{exact:true}).click();
   await page.waitForFunction(()=>Number(document.querySelector<HTMLElement>('.runner-surface canvas')?.dataset.height)>15,undefined,{timeout:2000});
   item.inputs.push({jumpHeight:await page.locator('.runner-surface canvas').getAttribute('data-height')});
  }
  for(const [width,height]of [[1440,900],[390,844],[844,390],[320,568]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(450);
   const metrics=await page.locator('.minigame').evaluate(el=>{
    const game=el.getBoundingClientRect(),all=[...el.querySelectorAll<HTMLElement>('.memory-card,.action-buttons button,.jump-control')].map(b=>({x:b.getBoundingClientRect().x,y:b.getBoundingClientRect().y,width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height}));
    const board=el.querySelector<HTMLElement>('.memory-board,.snow-gallery,.spot-board,.runner-stage,.jumper-stage,.gift-stage')!;
    const r=board.getBoundingClientRect();return{phase:el.getAttribute('data-phase'),bounds:{x:game.x,y:game.y,width:game.width,height:game.height},board:{x:r.x,y:r.y,width:r.width,height:r.height},controls:all,overflow:document.documentElement.scrollWidth>innerWidth,background:getComputedStyle(board).backgroundImage};
   });
   item.views.push({width,height,...metrics});
   if(metrics.overflow)report.errors.push('Horizontal overflow '+game.id+' '+width);
   if(metrics.controls.some(b=>b.width<43.5||b.height<43.5))report.errors.push('Small control '+game.id+' '+width);
   if(metrics.board.x<-.5||metrics.board.y<-.5||metrics.board.x+metrics.board.width>width+.5||metrics.board.y+metrics.board.height>height+.5)report.errors.push('Board outside screen '+game.id+' '+width);
   await page.screenshot({path:out+'/'+game.id+'-'+width+'.png'});
  }
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);
  if(game.id==='catch'){
   await page.getByLabel('向左移动',{exact:true}).click();await page.getByLabel('向右移动',{exact:true}).click();item.inputs.push('left/right controls');
  }else if(game.id==='runner'){
   await page.getByLabel('向右移动',{exact:true}).click();await page.waitForTimeout(180);
   const lane=await page.locator('.runner-surface canvas').getAttribute('data-lane');if(lane!=='2')report.errors.push('Runner right lane failed');
   await page.getByLabel('向左移动',{exact:true}).click();item.inputs.push({rightLane:lane});
   item.renderer=await page.locator('.runner-surface canvas').getAttribute('data-stats');
  }else if(game.id==='snow'){
   const target=page.locator('.gallery-target:not(.was-hit):not(.is-retiring):not(.kind-gift)').first();await target.waitFor({timeout:5000});await target.click({force:true});await page.waitForTimeout(210);item.inputs.push({hits:await page.locator('.gallery-target.was-hit').count()});
  }else if(game.id==='pack'){
   await page.getByLabel('按住跳高，松开落地',{exact:true}).click();item.inputs.push('jump button');
  }else if(game.id==='memory'){
   const deck=memoryDeck(challenge!.seed);for(let value=0;value<8;value++){
    for(const index of deck.map((v,i)=>v===value?i:-1).filter(i=>i>=0))await page.locator('[data-card="'+index+'"]').click();
    await page.waitForTimeout(400);
   }
   item.inputs.push({matched:await page.locator('.memory-card.matched').count()});
   if(await page.locator('.memory-card.matched').count()!==16)report.errors.push('Memory pairs incomplete');
   await page.screenshot({path:out+'/memory-matched.png'});
  }else if(game.id==='spot'){
   const scenes=spotRounds(challenge!.seed);
   for(let round=0;round<3;round++){
    for(const {region:[x,y,w,h]}of SPOT_SCENES[scenes[round]].differences){
     const field=page.locator('.spot-click'),r=await field.boundingBox();await field.click({position:{x:(x+w/2)/1200*r!.width,y:(y+h/2)/700*r!.height}});
    }
    if(round<2)await page.waitForFunction(round=>document.querySelector('.spot-board')?.getAttribute('data-spot-round')===String(round+1),round,{timeout:5000});
   }
   item.inputs.push({rounds:3,found:await page.locator('.spot-click .spot-found-mark').count()});
   if(await page.locator('.spot-click .spot-found-mark').count()!==5)report.errors.push('Spot last picture incomplete');
   await page.screenshot({path:out+'/spot-completed.png'});
  }
  console.log('GAME',game.id,JSON.stringify(item.inputs));
  if(await page.getByLabel('退出挑战',{exact:true}).count())await page.getByLabel('退出挑战',{exact:true}).click();
  else if(await page.getByRole('button',{name:'返回游园会',exact:true}).count())await page.getByRole('button',{name:'返回游园会',exact:true}).first().click();
  await ready();
 }
}catch(e){report.failure=String(e);process.exitCode=1;await page.screenshot({path:out+'/failure.png'}).catch(()=>{});}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify({errors:report.errors,failure:report.failure,games:report.games.map((g:any)=>({id:g.id,views:g.views.length,inputs:g.inputs}))}));if(report.errors.length)process.exitCode=1;}
