import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const out='../evidence/playable-v3';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1366,height:980},hasTouch:true,deviceScaleFactor:1});
const report={errors:[],screens:[],checks:[]};
page.on('pageerror',e=>{report.errors.push(e.message);console.log('PAGE ERROR',e.message);});
page.on('response',r=>{if(r.status()>=400){report.errors.push(r.status()+' '+r.url());console.log('HTTP ERROR',r.status(),r.url());}});
async function screen(name){await page.screenshot({path:out+'/'+name+'.png'});report.screens.push(name);}
async function view(x,y,zoom){await page.evaluate(async({x,y,zoom})=>{const s=window.__carnivalWorld.scene;s.mapExport=true;s.cameras.main.stopFollow().removeBounds().setZoom(zoom).centerOn(x,y);s.cameras.main.preRender();s.environment.lastCull=s.environment.ground.lastCull=s.scenery.lastCull=-Infinity;s.environment.update(s.time.now,{x:-10000,y:-10000});const release=await s.environment.ground.prepareRegion(s.cameras.main.worldView);release();},{x,y,zoom});await page.waitForTimeout(500);}
try{
 await page.goto('http://localhost:8092/');await page.getByLabel('实名登录哟~').fill('试验地图验收');await screen('landing');
 await page.getByRole('button',{name:'带上好运，出发',exact:true}).tap();
 await page.waitForFunction(()=>window.__carnivalWorld?.scene?.serverPosition&&window.__carnivalWorld.scene.scenery&&!window.__carnivalWorld.paused,{},{timeout:60000});
 await page.locator('.world-loading').waitFor({state:'hidden',timeout:20000});
 const initial=await page.evaluate(()=>({...window.__carnivalWorld.scene.position}));
 await page.keyboard.down('ArrowUp');await page.waitForTimeout(700);await page.keyboard.up('ArrowUp');
 report.movement=await page.evaluate(initial=>({initial,after:{...window.__carnivalWorld.scene.position}}),initial);
 console.log('READY',JSON.stringify(report.movement));await screen('entrance');
 for(const[name,nx,ny,zoom]of [['overview',627,627,.16],['gate',625,1065,.8],['castle',635,240,.6],['tree',625,590,.75],['ferris',275,420,.7],['rink',945,400,.7],['carousel',900,745,.8],['stage',370,775,.8],['gift',273,985,.8],['observatory',256,215,.8],['music-box',1045,240,.8],['depot',1025,555,.8],['lodge',278,625,.8],['arena',1015,985,.8]]){await view(nx*5600/1254,ny*5600/1254,zoom);await screen(name);console.log('SCREEN',name);}
 report.scene=await page.evaluate(()=>{const s=window.__carnivalWorld.scene;return{named:s.scenery.residents.filter(r=>r.person).length,skaters:s.scenery.residents.filter(r=>r.skating).length,chunks:s.environment.ground.chunks.size,ready:s.environment.ground.ready,children:s.children.length};});
 for(const[width,height]of [[390,844],[320,568],[844,390]]){await page.setViewportSize({width,height});await page.waitForTimeout(500);await view(625*5600/1254,1110*5600/1254,.61);await screen('entrance-'+width);await view(625*5600/1254,660*5600/1254,.61);await screen('plaza-'+width);if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))report.errors.push('overflow '+width);}
}catch(e){report.failure=e.stack;console.error(e);await screen('failure').catch(()=>{});process.exitCode=1;}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report,null,2));}
