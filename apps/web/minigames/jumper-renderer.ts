import type {Action} from '../../../packages/protocol.ts';
import {jumpObstacles,jumpState,jumpMotion} from '../../../packages/rules.ts';
import {contactEnvelope} from './contact-feedback.ts';
import type {SnowMelody} from './jumper-melody.ts';

const WIDTH=640, BASE_HEIGHT=480, FLOOR=390;
const distance=(t:number)=>t*.20+t*t*.075/90000;
function ease(progress:number){
 const u=Math.max(0,Math.min(progress,1));
 return u*u*(3-2*u);
}

// A continuous camera path keeps the ground moving at the same pace through
// takeoff, landing and sled changes. Leave room on the right until the finish.
export function jumperScreenX(t:number){
 const entry=1-Math.pow(1-Math.min(1,t/2400),3);
 const sprint=ease((t-42600)/2400);
 return 76+74*entry+110*t/45000+298*sprint;
}

const wrap=(n:number,size:number)=>(n%size+size)%size;
const snowTiles=new WeakMap<HTMLImageElement,HTMLCanvasElement>();
function snowTile(stage:HTMLImageElement){
 let tile=snowTiles.get(stage);if(tile)return tile;
 tile=document.createElement('canvas');tile.width=960;tile.height=310;
 const p=tile.getContext('2d')!;
 p.drawImage(stage,0,stage.height*.64,stage.width,stage.height*.36,0,0,tile.width,tile.height);
 const fade=p.createLinearGradient(0,0,0,54);fade.addColorStop(0,'#ffffff00');fade.addColorStop(.32,'#ffffffff');fade.addColorStop(1,'#ffffffff');
 p.globalCompositeOperation='destination-in';p.fillStyle=fade;p.fillRect(0,0,tile.width,tile.height);snowTiles.set(stage,tile);return tile;
}

function shadow(c:CanvasRenderingContext2D,x:number,y:number,width:number,alpha=.22){
 c.save();c.translate(x,y);c.scale(1,.23);const glow=c.createRadialGradient(0,0,0,0,0,width);glow.addColorStop(0,`rgba(50,60,102,${alpha})`);glow.addColorStop(1,'rgba(50,60,102,0)');
 c.fillStyle=glow;c.beginPath();c.arc(0,0,width,0,Math.PI*2);c.fill();c.restore();
}
// The jump passes in front of both the bright windows and dark fir trees.
// Prepare its light rim once, without running a shadow filter on every frame.
export function jumpRim(image:HTMLImageElement){
 const rim=document.createElement('canvas');
 rim.width=image.naturalWidth;
 rim.height=image.naturalHeight;
 const brush=rim.getContext('2d')!;
 for(const [x,y] of [[-4,0],[4,0],[0,-4],[0,4]])brush.drawImage(image,x,y);
 brush.globalCompositeOperation='source-in';
 brush.fillStyle='#fff7d9cf';
 brush.fillRect(0,0,rim.width,rim.height);
 return rim;
}

function actor(c:CanvasRenderingContext2D,playerX:number,image:HTMLImageElement|undefined,frame:number,feet:number,squash:number,size:number,rim?:HTMLCanvasElement){
 if(!image)return;
 c.save();
 c.translate(playerX,feet);
 c.scale(1/squash,squash);
 const x=frame%4*256,y=Math.floor(frame/4)*256;
 if(rim)c.drawImage(rim,x,y,256,256,-size/2,-size*238/256,size,size);
 c.drawImage(image,x,y,256,256,-size/2,-size*238/256,size,size);
 c.restore();
}

function lightOnSnow(c:CanvasRenderingContext2D,x:number,y:number){
 c.save();
 c.translate(x,y);
 c.scale(1,.32);
 const glow=c.createRadialGradient(0,0,0,0,0,132);
 glow.addColorStop(0,'#ffe4a799');
 glow.addColorStop(1,'#ffd98100');
 c.fillStyle=glow;
 c.fillRect(-132,-132,264,264);
 c.restore();
}

function scenery(c:CanvasRenderingContext2D,image:HTMLImageElement|undefined,x:number,base:number,h:number){
 if(!image)return;
 const width=h*image.naturalWidth/image.naturalHeight;
 if(x+width/2<0||x-width/2>WIDTH)return;
 shadow(c,x,base,width*.58,.17);
 c.drawImage(image,x-width/2,base-h,width,h);
}

function landscape(c:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,laneTravel:number,top:number,bottom:number,reduced:boolean){
 const stage=images.stage,height=bottom-top;
 if(!stage){
  c.fillStyle='#273d65';c.fillRect(0,top,WIDTH,height);
  return;
 }
 // Place the distant fence above the running lane on every aspect ratio.
 // The authored valley drifts only within its edges over the 45-second course.
 const w=Math.max(712,height*.892),h=w*stage.naturalHeight/stage.naturalWidth;
 const fence=FLOOR-65-(height-BASE_HEIGHT)*.056;
 const far=reduced?0:laneTravel/distance(45000);
 c.drawImage(stage,(WIDTH-w)*far,fence-h*.606,w,h);
 const travel=reduced?0:laneTravel;
 const tile=snowTile(stage);
 const first=-wrap(travel,tile.width);
 for(const x of [first,first+tile.width])c.drawImage(tile,x,FLOOR-37,tile.width,bottom-FLOOR+38);

 const forest=wrap(760-travel*.26,1350)-200;
 scenery(c,images.pine,forest+68,fence+11,176);
 scenery(c,images.pine,forest,fence+14,237);
 scenery(c,images.shrub,forest-25,fence+17,59);
 const lamp=wrap(945-travel*.43,1140)-190;
 if(images.lamp&&lamp<WIDTH+150){
  lightOnSnow(c,lamp-16,FLOOR+4);
  scenery(c,images.lamp,lamp,fence+35,186);
  scenery(c,images.shrub,lamp+47,fence+37,55);
 }
 const tint=c.createLinearGradient(0,FLOOR-46,0,bottom);
 tint.addColorStop(0,'#c6d8f100');
 tint.addColorStop(.21,'#f0f5ff45');
 tint.addColorStop(1,'#42508d57');
 c.fillStyle=tint;
 c.fillRect(0,FLOOR-46,WIDTH,bottom-FLOOR+46);
 // Keep the speed cue even when the parallax and falling snow are disabled.
 for(let i=0;i<28;i++){
  const x=wrap(i*89-laneTravel,720)-40,y=FLOOR+24+i%4*16;
  c.fillStyle=i%3?'#8a97cd40':'#ffffff70';
  c.beginPath();c.ellipse(x,y,6+i%4*3,1.5,0,0,Math.PI*2);c.fill();
 }
 if(bottom-FLOOR>120){
  const near=wrap(1200-travel*1.12,1390)-280;
  const bank=Math.min(153,(bottom-FLOOR)*.71);
  scenery(c,images.shrub,near,bottom+45,bank);
  scenery(c,images.shrub,near+111,bottom+36,bank*.78);
 }
}

// The two posts are at (23,418) and (200,573) in the 260×576 sprite.
// The contact point on the snow is midway between their feet.
function gateBounds(x:number,size:number){
 const height=size*1.62,width=height*260/576;
 return {left:x-width*.43,top:FLOOR-height*.86,width,height};
}

function prop(c:CanvasRenderingContext2D,image:HTMLImageElement|undefined,kind:string,x:number,size:number){
 if(!image)return;
 if(kind==='gate'){
  const {left,top,width,height}=gateBounds(x,size);
  shadow(c,left+width*.088,top+height*.726,width*.17,.23);
  shadow(c,left+width*.769,top+height*.995,width*.23,.28);
  c.drawImage(image,left,top,width,height);
  return;
 }
 if(kind==='gap'){
  // Opening centre crosses the exact same baseline/contact point as the rules.
  // The snow lip extends past it, but the dark inner mouth stays ~70 units wide.
  const width=116,height=37;
  c.drawImage(image,x-width/2,FLOOR-height*.56,width,height);return;
 }
 const height=kind==='stump'?74:44,width=height*image.width/image.height;
 shadow(c,x,FLOOR+1,width*.66,.27);c.drawImage(image,x-width/2,FLOOR-height+1,width,height);
}
function snow(c:CanvasRenderingContext2D,t:number,reduced:boolean,top:number,bottom:number){
 if(reduced)return;
 for(let i=0;i<(bottom-top)/12;i++){
  const x=wrap(i*97-t*(.012+i%3*.003),WIDTH),y=top+wrap(i*67+t*(.019+i%4*.003),bottom-top);
  c.fillStyle=`rgba(255,247,235,${.14+i%3*.12})`;c.beginPath();c.arc(x,y,i%4===0?1.5:.7,0,Math.PI*2);c.fill();
 }
}

// The same two notes pass the camera dozens of times over a run.
const noteTiles=new Map<boolean,HTMLCanvasElement>();
function noteTile(low:boolean){
  const existing=noteTiles.get(low);
  if(existing)return existing;
  const image=document.createElement('canvas');
  image.width=image.height=128;
  const c=image.getContext('2d')!;
  c.setTransform(2,0,0,2,64,64);
  const glow=c.createRadialGradient(0,0,5,0,0,32);
  glow.addColorStop(0,low?'#79faffcc':'#ffca45cc');
  glow.addColorStop(1,'#ffffff00');
  c.fillStyle=glow;c.fillRect(-32,-32,64,64);
  // A single beamed quaver with a contrasting rim on both pine and snow.
  c.beginPath();
  c.moveTo(-3,4);c.lineTo(-3,-17);
  c.bezierCurveTo(3,-16,19,-11,13,1);
  c.quadraticCurveTo(9,-6,3,-6);c.lineTo(3,9);
  c.bezierCurveTo(3,20,-18,21,-15,11);
  c.quadraticCurveTo(-13,4,-3,4);c.closePath();
  c.lineJoin='round';c.lineWidth=7;c.strokeStyle='#fff9e5';c.stroke();
  c.lineWidth=4;c.strokeStyle=low?'#16438c':'#803e1c';c.stroke();
  const enamel=c.createLinearGradient(0,-16,0,16);
  enamel.addColorStop(0,low?'#85fffa':'#fff693');
  enamel.addColorStop(1,low?'#1ba8ff':'#ffab16');
  c.fillStyle=enamel;c.fill();
  c.fillStyle='#fffde8';c.beginPath();c.ellipse(-9,9,3,1.6,-.5,0,Math.PI*2);c.fill();
  noteTiles.set(low,image);
  return image;
}

function drawNotes(c:CanvasRenderingContext2D,music:SnowMelody,t:number,camera:number,reduced:boolean){
 for(const note of music.notes){
  const age=t-note.at,x=distance(note.at)-camera;
  if(x>WIDTH+42)break;
  if(age>320)continue;
  c.save();
  c.translate(x,FLOOR-note.rise);
  if(age>=0){
   c.globalAlpha=Math.max(0,1-age/300);
   if(note.caught){
    if(!reduced){
     c.strokeStyle=note.low?'#99fbff':'#fff3a2';c.lineWidth=3;
     c.beginPath();c.arc(0,0,17+age*.12,0,Math.PI*2);c.stroke();
    }
    c.restore();continue;
   }
  }
  c.drawImage(noteTile(note.low),-32,-32,64,64);
  c.restore();
 }
}

// Rasterize the long gradient strokes once. The trail still undulates,
// but only ordinary sprite transforms run during the first combo.
let trail:HTMLCanvasElement|undefined;
function auroraRibbon(){
 if(trail)return trail;
 const image=document.createElement('canvas');
 image.width=330;image.height=160;
 const c=image.getContext('2d',{willReadFrequently:true})!;
 c.setTransform(2,0,0,2,0,80);
 for(const [i,color] of ['#19d5aa','#4c97ff','#bd62ec'].entries()){
  const line=c.createLinearGradient(0,0,96,0);
  line.addColorStop(0,color+'00');line.addColorStop(.65,color);line.addColorStop(1,'#fffde0');
  c.strokeStyle=line;c.lineWidth=11-i;c.beginPath();
  for(let x=0;x<=165;x+=5){
   const spread=(165-x)/165;
   c.lineTo(x,spread*(Math.sin(x*.044)*13+i*20-18));
  }
  c.stroke();
 }
 trail=image;
 return image;
}

function aurora(c:CanvasRenderingContext2D,t:number,playerX:number,y:number,age:number){
 c.save();
 const length=Math.min(165,playerX);
 c.translate(playerX-length,0);
 c.globalAlpha=Math.min(.93,(2400-age)/450);
 c.save();
 c.translate(length,y);
 c.rotate(Math.sin(t*.008)*.085);
 const height=80+Math.sin(t*.005)*14;
 c.drawImage(auroraRibbon(),-length,-height/2,length,height);
 c.restore();
 c.fillStyle='#fffbea';
 for(let i=0;i<6;i++){
  const x=wrap(i*31-t*.09,length-32),cy=y+Math.sin(i*17+t*.006)*25;
  c.beginPath();
  c.moveTo(x-4,cy);c.lineTo(x,cy-7);c.lineTo(x+4,cy);c.lineTo(x,cy+7);c.fill();
 }
 c.restore();
}

/** View only: obstacle timing, jump height and rewards still come from rules.ts. */
export function renderJumper(c:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,t:number,seed:number,actions:Action[],reduced:boolean,rim?:HTMLCanvasElement,music?:SnowMelody){
 const scale=c.canvas.width/WIDTH;
 const heightUnits=c.canvas.height/scale;
 const extra=heightUnits-BASE_HEIGHT;
 const top=-extra*.695,bottom=heightUnits+top;
 c.setTransform(scale,0,0,scale,0,-top*scale);
 const playerX=jumperScreenX(t);
 const camera=distance(t)-playerX;
 landscape(c,images,camera+76,top,bottom,reduced);
 // The pole is 12% of the way across the flag. Allow a few strides past it.
 const flagX=distance(44700)-camera;
 if(images.finish&&flagX<WIDTH+20){
  const h=186,w=h*images.finish.naturalWidth/images.finish.naturalHeight;
  shadow(c,flagX,FLOOR-10,27);
  c.drawImage(images.finish,flagX-w*.12,FLOOR-10-h,w,h);
 }
 const state=jumpState(seed,actions,t),height=state.height;
 const hitAge=t-state.lastHit,hurt=hitAge<240;
 const size=128+Math.min(32,Math.max(0,extra*.085));
 const obstacles=jumpObstacles(seed);
 let overPit=false,pitX:number|undefined;
 let nearPost:number|undefined;
 for(const obstacle of obstacles){
  const x=distance(obstacle.hitAt)-camera;
  if(x>WIDTH+100)break;
  if(x< -100)continue;
  if(obstacle.kind==='gate'&&Math.abs(x-playerX)<size)nearPost=x;
  prop(c,images[obstacle.kind],obstacle.kind,x,size);
  if(obstacle.kind!=='gap')continue;
  if(Math.abs(x-playerX)<33)overPit=true;
  if(obstacle.id===state.hits.at(-1)&&t-state.lastHit<400)pitX=x;
 }
 if(!overPit)shadow(c,playerX,FLOOR+3,Math.max(10,30-height*.1),Math.max(.06,.3-height*.0015));
 const dip=pitX!==undefined&&!reduced?Math.sin((t-state.lastHit)/400*Math.PI)*11:0;
 // Solve the landing time from the existing authoritative jump, so a short
 // release and a held jump get the same continuous contact/recovery timing.
 const takeoff=t-state.start;
 let phase=1,landed=-10000;
 if(state.start>=0&&takeoff<1200){
  let lo=state.start+1,hi=state.start+900;
  for(let i=0;i<11;i++){
   const mid=(lo+hi)/2;
   if(jumpMotion(state.start,state.release,mid)>.1)lo=mid;
   else hi=mid;
  }
  landed=hi;
  phase=takeoff/(landed-state.start);
 }
 const contact=reduced||overPit?0:contactEnvelope(t-landed);
 if(!reduced&&!overPit&&state.start>=0&&takeoff>=0&&takeoff<220){
  const u=takeoff/220;
  c.fillStyle=`rgba(237,249,255,${(1-u)*.72})`;
  for(let i=0;i<5;i++){c.beginPath();c.ellipse(playerX-9-i*4-u*(12+i*3),FLOOR-3-Math.sin(u*Math.PI)*(5+i*1.5),2.1+i*.26,1.35,0,0,Math.PI*2);c.fill();}
 }
 if(music){
  drawNotes(c,music,t,camera,reduced);
  const age=t-music.auroraAt;
  if(!reduced&&age>=0&&age<2400)aurora(c,t,playerX,FLOOR-height-size*.32,age);
 }
 if(height>2&&images.jump){
  const pose=phase<.17?0:phase<.38?1:phase<.69?2:3;
  actor(c,playerX,images.jump,pose,FLOOR-height,1,size,rim);
 }else if(state.sliding&&images.sled){
  const w=size*.88,h=w*images.sled.naturalHeight/images.sled.naturalWidth;
  const bob=reduced?0:Math.sin(t*.022)*1.3;
  c.drawImage(images.sled,playerX-w*.45,FLOOR-h*.97+bob,w,h);
  actor(c,playerX,images.actor,8,FLOOR-h*.81+size*.08+bob,1,size*.91);
 }else if(hurt){
  actor(c,playerX,images.actor,11,FLOOR+dip,1-contactEnvelope(hitAge)*.09,size);
 }else{
  const step=distance(t)/24;
  const bounce=reduced?0:Math.cos(step*Math.PI)*2.6;
  actor(c,playerX,images.actor,Math.floor(step)%4,FLOOR-height+dip-bounce,1-contact*.105,size);
 }
 if(contact>0&&!hurt)for(let i=0;i<10;i++){
  const u=(t-landed)/320,side=i%2?1:-1,x=playerX+side*(13+u*(28+i*2)),y=FLOOR-2-Math.sin(u*Math.PI)*(4+i%3*3);
  c.fillStyle=`rgba(239,247,255,${Math.max(0,1-u)*.65})`;c.beginPath();c.ellipse(x,y,2.1+i%3*.6,1.1,side*.2,0,Math.PI*2);c.fill();
 }
 // Only the near upright passes in front. Keep a rider visible through it.
 if(nearPost!==undefined&&images.gate){
  const {left,top,width,height}=gateBounds(nearPost,size);
  c.save();
  c.globalAlpha=.65;
  c.drawImage(images.gate,156,265,104,311,left+width*.6,top+height*265/576,width*.4,height*311/576);
  c.restore();
 }
 // Only the near snow lip occludes the feet on a missed pit; an airborne player
 // stays completely above it. Crop from the authored sprite, without repainting.
 if(pitX!==undefined&&Math.abs(pitX-playerX)<45&&images.gap){
  const image=images.gap,w=116,h=37,cut=image.height*.79;
  c.drawImage(image,0,cut,image.width,image.height-cut,pitX-w/2,FLOOR-h*.56+h*.79,w,h*.21);
 }
 if(!reduced&&height<3&&!overPit)for(let i=0;i<7;i++){
  const age=wrap(t+i*67,500),alpha=.48*(1-age/500);c.fillStyle=`rgba(249,250,255,${alpha})`;c.beginPath();c.ellipse(playerX-23-age*.075,FLOOR+1-age*.009,1.9,1,0,0,Math.PI*2);c.fill();
 }
 snow(c,t,reduced,top,bottom);
 if(hurt){c.fillStyle='#b9516017';c.fillRect(0,top,WIDTH,heightUnits);}
 return state;
}
