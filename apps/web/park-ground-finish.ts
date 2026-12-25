import {KIOSK_SITES,PARK_BUILDINGS,PLAZAS,ROAD_LINES,onParkGround} from '../../packages/park.ts';
import {ENTRANCE_LIGHTS} from './park-lighting.ts';

type Bounds={left:number;top:number;size:number};
const random=(n:number)=>{let v=Math.imul(n^0x6d2b79f5,0x45d9f3b);v=Math.imul(v^(v>>>16),0x45d9f3b);return((v^(v>>>16))>>>0)/4294967296;};
const near=(b:Bounds,x:number,y:number,rx:number,ry:number)=>x+rx>b.left&&x-rx<b.left+b.size&&y+ry>b.top&&y-ry<b.top+b.size;
function pool(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,colors:[string,string,string]){
 ctx.save();ctx.translate(x,y);ctx.scale(1,ry/rx);
 const g=ctx.createRadialGradient(0,0,1,0,0,rx);g.addColorStop(0,colors[0]);g.addColorStop(.35,colors[1]);g.addColorStop(1,colors[2]);
 ctx.fillStyle=g;ctx.fillRect(-rx,-rx,rx*2,rx*2);ctx.restore();
}
// All details bake into streamed ground tiles, without extra live objects,
// collision geometry, particle systems or multiplayer messages.
export function drawSnowShoulders(ctx:CanvasRenderingContext2D,b:Bounds){
 let seed=0;
 const lip=(x:number,y:number,angle:number)=>{
  const n=seed++,width=10+random(n)*15;
  if(!near(b,x,y,40,28)||onParkGround(x,y))return;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.fillStyle='#bed0e04d';ctx.beginPath();ctx.ellipse(0,0,width,4+random(n+13)*4,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#e0e9ef63';ctx.lineWidth=.8;ctx.beginPath();ctx.ellipse(-1,-1,width*.72,3.5,0,Math.PI*1.06,Math.PI*1.9);ctx.stroke();ctx.restore();
 };
 for(const r of ROAD_LINES)for(let i=1;i<r.points.length;i++){
  const[a,z]=[r.points[i-1],r.points[i]],dx=z[0]-a[0],dy=z[1]-a[1],length=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
  for(let d=17;d<length;d+=54)for(const side of[-1,1]){
   const offset=r.width/2+9+random(seed+7)*6;
   lip(a[0]+dx*d/length-dy/length*offset*side,a[1]+dy*d/length+dx/length*offset*side,angle);
  }
 }
 for(const p of PLAZAS)for(let i=0;i<Math.ceil(p.rx/19);i++){
  const a=i/Math.ceil(p.rx/19)*Math.PI*2;
  lip(p.x+Math.cos(a)*(p.rx+11),p.y+Math.sin(a)*(p.ry+10),Math.atan2(Math.cos(a)*p.ry,-Math.sin(a)*p.rx));
 }
}
export function drawGroundFinish(ctx:CanvasRenderingContext2D,b:Bounds,road:Path2D){
 ctx.save();ctx.clip(road);
 for(const o of PARK_BUILDINGS){
  if(o.id!=='castle'&&!o.id.startsWith('booth-'))continue;
  const rx=o.width*.43,ry=o.id==='castle'?26:14;
  if(near(b,o.x,o.y+6,rx,ry))pool(ctx,o.x,o.y+6,rx,ry,['#303c5952','#38415b2e','#38415b00']);
 }
 for(const l of ENTRANCE_LIGHTS){
  if(!near(b,l.x,l.y,l.rx,l.ry))continue;
  pool(ctx,l.x,l.y,l.rx,l.ry,['#ffd29848','#f3c28b28','#f3c28b00']);
  ctx.save();ctx.translate(l.x,l.y-27);
  const g=ctx.createLinearGradient(0,0,0,l.ry);g.addColorStop(0,'#ffe2ac22');g.addColorStop(.8,'#ffda9f05');g.addColorStop(1,'#ffda9f00');
  ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(-l.rx*.22,0);ctx.lineTo(l.rx*.22,0);ctx.lineTo(l.rx*.48,l.ry);ctx.quadraticCurveTo(0,l.ry*1.1,-l.rx*.48,l.ry);ctx.closePath();ctx.fill();ctx.restore();
 }
 for(const [index,s]of KIOSK_SITES.entries()){
  const x=s.arrival.x+(index%2?27:-25),y=s.arrival.y-12;
  if(!near(b,x,y,45,68))continue;
  for(let i=0;i<7;i++){
   const px=x+Math.sin(i*.3)*9+(i%2?5:-5),py=y-i*13;
   if(!onParkGround(px,py))continue;
   ctx.save();ctx.translate(px,py);ctx.rotate(i%2?.13:-.13);ctx.fillStyle=`rgba(66,79,105,${.085-i*.006})`;ctx.beginPath();ctx.ellipse(0,0,2.8,5,0,0,Math.PI*2);ctx.fill();ctx.restore();
  }
 }
 ctx.restore();
}
