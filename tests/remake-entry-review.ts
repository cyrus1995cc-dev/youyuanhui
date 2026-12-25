import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const out='../evidence/desktop-refine-v3/entrance';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const report:any={errors:[],views:[]};
try{
 for(const[width,height]of [[1366,768],[1920,1080],[390,844],[320,568],[844,390],[568,320]]){
  const page=await browser.newPage({viewport:{width,height}});
  const requested:string[]=[];page.on('request',r=>requested.push(r.url()));
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  await page.goto('http://localhost:8092/');
  await page.getByRole('button',{name:'带上好运，出发',exact:true}).waitFor();
  await page.locator('.gate-art-picture').evaluate((image:any)=>image.decode());
  await page.getByLabel('实名登录哟~').fill('迎宾检查');
  const metrics=await page.evaluate(()=>{
   const image=document.querySelector('.gate-art-picture') as HTMLImageElement,art=image.parentElement!,box=art.getBoundingClientRect(),style=getComputedStyle(image);
   return{width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,image:image.getAttribute('src'),natural:[image.naturalWidth,image.naturalHeight],scene:{x:box.x,y:box.y,width:box.width,height:box.height},fit:style.objectFit,form:document.querySelector('.gate-invitation')!.getBoundingClientRect().toJSON()};
  });report.views.push(metrics);
  if(metrics.overflow)report.errors.push('Horizontal overflow at '+width);
  if((width>=900||width>height)&&Math.abs(metrics.scene.width/metrics.scene.height-2/3)>.01)report.errors.push('Welcome illustration has side bands at '+width);
  if(!metrics.image?.includes('entrance-welcome-v3'))report.errors.push('Screenshot hero used at '+width);
  await page.screenshot({path:out+'/welcome-'+width+'.png',fullPage:true});
  await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();
  await page.locator('.gate-arrival').waitFor({state:'visible'});
  if(width===1366||width===390)await page.screenshot({path:out+'/arrival-'+width+'.png'});
  await page.waitForFunction(()=>{const c=(window as any).__carnivalWorld;return c?.scene?.serverPosition&&!c.paused;},undefined,{timeout:60000});
  const scene=await page.evaluate(()=>{const s=(window as any).__carnivalWorld.scene;return{exhibits:s.environment.exhibits.exhibits.length,gate:s.textures.get('park-gate-bridge').source[0].image.src,cart:s.textures.get('cart').source[0].image.src};});
  if(scene.exhibits!==0)report.errors.push('Old side exhibits still visible');
  if(!requested.some(url=>url.includes('/remake-v3/map-gate-cn-v3-bridge.webp'))||!requested.some(url=>url.includes('/remake-v3/cocoa-cart-v3.webp')))report.errors.push('New props were not requested');
  await page.close();console.log('ENTRY',width,height,JSON.stringify(scene));
 }
}catch(e){report.failure=String(e);process.exitCode=1;}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report,null,2));if(report.errors.length)process.exitCode=1;}
