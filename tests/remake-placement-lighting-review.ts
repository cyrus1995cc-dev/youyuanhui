import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {LANDMARKS,MAP_SCALE} from '../packages/park.ts';
import {SECRET_SPOTS} from '../apps/web/park-secrets.ts';
const out='../evidence/placement-lighting-v3';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
await page.addInitScript(()=>{(window as any).__name=(fn:any)=>fn;});
const report:any={errors:[]};
page.on('pageerror',e=>report.errors.push(e.message));page.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
const ready=()=>page.waitForFunction(()=>{const c=(window as any).__carnivalWorld;return c?.scene?.serverPosition&&!c.paused;},undefined,{timeout:60000});
async function camera(x:number,y:number,zoom:number){
 await page.evaluate(async({x,y,zoom})=>{
  const s=(window as any).__carnivalWorld.scene;s.mapExport=true;
  const cam=s.cameras.main;cam.stopFollow().removeBounds().setZoom(zoom).centerOn(x,y);cam.preRender();
  s.environment.lastCull=s.environment.ground.lastCull=s.scenery.lastCull=-Infinity;
  const release=await s.environment.ground.prepareRegion(cam.worldView);s.environment.update(s.time.now,{x:-10000,y:-10000});release();
 },{x:x*MAP_SCALE,y:y*MAP_SCALE,zoom});await page.waitForTimeout(350);
}
try{
 await page.goto('http://localhost:8092/');await page.getByLabel('实名登录哟~').fill('摆位灯光验收');await page.getByRole('button',{name:'带上好运，出发',exact:true}).click();await ready();
 await page.screenshot({path:out+'/entry-actual.png'});
 report.furniture=await page.evaluate(()=>{
  const s=(window as any).__carnivalWorld.scene;
  const props=s.environment.objects.filter((o:any)=>['bench','cart'].includes(o.image.texture.key));
  const alpha=(im:any,x:number,y:number)=>{const src=im.texture.getSourceImage(),px=(x-im.x+im.displayWidth*im.originX)/im.displayWidth*src.width,py=(y-im.y+im.displayHeight*im.originY)/im.displayHeight*src.height;return px<0||py<0||px>=src.width||py>=src.height?0:s.textures.getPixelAlpha(Math.floor(px),Math.floor(py),im.texture.key)||0;};
  const bounds=(im:any)=>({left:im.x-im.displayWidth*im.originX,right:im.x+im.displayWidth*(1-im.originX),top:im.y-im.displayHeight*im.originY,bottom:im.y+im.displayHeight*(1-im.originY)});
  return props.map((p:any)=>{const a=bounds(p.image),overlaps:any[]=[];
   for(const [index,l]of s.environment.festive.lamps.entries()){
    const b=bounds(l.image);let samples=0;
    for(let y=Math.max(a.top,b.top);y<Math.min(a.bottom,b.bottom);y+=4)for(let x=Math.max(a.left,b.left);x<Math.min(a.right,b.right);x+=4)if(alpha(p.image,x,y)>140&&alpha(l.image,x,y)>140)samples++;
    if(samples>2)overlaps.push({lamp:index,samples});
   }return{key:p.image.texture.key,x:p.x,y:p.y,overlaps};
  });
 });
 for(const p of report.furniture)if(p.overlaps.length)report.errors.push('Lamp silhouette overlaps '+p.key+' at '+p.x+','+p.y+': '+JSON.stringify(p.overlaps));
 await page.addStyleTag({content:'.village-shell>*:not(.world){visibility:hidden!important}'});
 for(const [name,x,y,zoom]of [['entry',605,1050,.7],['entry-detail',500,1085,1.1],['cleared-carousel',755,835,1.1],['cleared-plaza',755,685,1.1],['bench-cocoa',449,637,1.1],['cleared-gift-bend',400,925,1.1],['bench-north',871,225,1.1]] as const){await camera(x,y,zoom);await page.screenshot({path:out+'/'+name+'.png'});}
 // The seat, discovery anchor and player arrival move as one rest stop.
 await page.reload();await ready();
 await page.evaluate(p=>(window as any).__carnivalWorld.visit(p),SECRET_SPOTS.find(p=>p.id==='cocoa')!);
 await page.waitForFunction(()=>{const s=(window as any).__carnivalWorld.scene;return !s.path.length&&s.position.y<3200;},undefined,{timeout:45000});
 await page.evaluate(()=>(window as any).__carnivalWorld.discover('cocoa'));
 await page.waitForFunction(()=>(window as any).__carnivalWorld.scene.secrets.sitting,undefined,{timeout:15000});
 await page.waitForTimeout(500);await page.screenshot({path:out+'/cocoa-seated-desktop.png'});
 report.seating=await page.evaluate(()=>{const s=(window as any).__carnivalWorld.scene,b=s.environment.objects.find((o:any)=>o.image.texture.key==='bench'&&Math.abs(o.x-s.secrets.seated.x)<5);return{sitting:s.secrets.sitting,visible:s.secrets.seated.visible,benchFound:!!b,footContacts:b?.contacts.length};});
 if(!report.seating.visible||!report.seating.benchFound||report.seating.footContacts!==4)report.errors.push('Moved rest stop lost its seated pose or contact shadows');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(700);await page.screenshot({path:out+'/cocoa-seated-mobile.png'});
 await page.keyboard.down('s');await page.waitForTimeout(300);await page.keyboard.up('s');
 report.stood=await page.evaluate(()=>!(window as any).__carnivalWorld.scene.secrets.sitting);
 if(!report.stood)report.errors.push('Cannot leave moved bench');
 await page.setViewportSize({width:1440,height:900});
 // Return to the normal camera and approach the castle through public paths.
 await page.reload();await ready();await page.evaluate(p=>(window as any).__carnivalWorld.visit(p),LANDMARKS.find(l=>l.id==='castle')!);
 await page.waitForFunction(()=>{const s=(window as any).__carnivalWorld.scene;return !s.path.length&&s.position.y<1600;},undefined,{timeout:45000});
 await page.addStyleTag({content:'.village-shell>*:not(.world){visibility:hidden!important}'});
 await page.evaluate(()=>{const c=(window as any).__carnivalWorld,n=performance.now();c.programClock.sync(120000,n,n);});
 await camera(635,173,.77);await page.screenshot({path:out+'/castle-unlit.png'});
 await page.evaluate(()=>(window as any).__carnivalWorld.discover('castle'));await page.waitForTimeout(2200);
 await page.screenshot({path:out+'/castle-lit.png'});
 report.lighting=await page.evaluate(()=>{
  const s=(window as any).__carnivalWorld.scene,light=s.secrets.illumination;
  const t=s.textures.get('castle-glazing-light'),c=t.getContext(),d=c.getImageData(0,0,t.source[0].width,t.source[0].height).data;let pixels=0;
  for(let i=3;i<d.length;i+=4)if(d[i]>30)pixels++;
  return{glassVisible:light.glass.visible,bloomVisible:light.bloom.visible,spillVisible:light.spill.visible,litPixels:pixels,textureSize:[t.source[0].width,t.source[0].height],ownerWidth:light.glass.displayWidth};
 });
 if(!report.lighting.glassVisible||report.lighting.litPixels<5000)report.errors.push('Castle facade light did not activate');
 // Complete the personal effect, then exercise the separate scheduled show.
 await page.evaluate(()=>{const s=(window as any).__carnivalWorld.scene;for(const e of s.secrets.effects)if(e.id==='castle')e.at=performance.now()-e.duration;const c=(window as any).__carnivalWorld,n=performance.now();c.programClock.sync(10000,n,n);});
 await page.waitForTimeout(600);await page.screenshot({path:out+'/castle-program.png'});
 report.program=await page.evaluate(()=>{const s=(window as any).__carnivalWorld.scene;return{phase:s.programme.state?.phase,glassVisible:s.programme.illumination.glass.visible};});
 if(!report.program.glassVisible)report.errors.push('Scheduled facade light did not activate');
}catch(e){report.failure=String(e);process.exitCode=1;await page.screenshot({path:out+'/failure.png'}).catch(()=>{});}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report,null,2));if(report.errors.length)process.exitCode=1;}
