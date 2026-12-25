import {PARK_BUILDINGS,LANDMARKS,RIDES,WORLD_SIZE} from '../../packages/park.ts';
import {TREE_ART_RATIO} from './park-architecture-art.ts';
import {CAROUSEL_CANOPY_WIDTH,CAROUSEL_CANOPY_HEIGHT,CAROUSEL_LAYOUT} from './carousel-layout.ts';
import {compactLandscape} from './viewport.ts';
import {castleFireworkFrame} from './castle-fireworks-layout.ts';

export function typingTarget(target:EventTarget|null){
  return target instanceof Element&&!!target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]');
}

const directions:Record<string,'left'|'right'|'up'|'down'>={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down'};
export class ParkKeyboard {
  keys={left:{isDown:false},right:{isDown:false},up:{isDown:false},down:{isDown:false}};
  private held=new Set<string>();
  constructor(private allowed:()=>boolean){
    window.addEventListener('keydown',this.down);window.addEventListener('keyup',this.up);window.addEventListener('blur',this.reset);
  }
  private sync(){for(const direction of ['left','right','up','down'] as const)this.keys[direction].isDown=[...this.held].some(code=>directions[code]===direction);}
  private down=(event:KeyboardEvent)=>{
    if(!directions[event.code]||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||typingTarget(event.target)||!this.allowed())return;
    event.preventDefault();this.held.add(event.code);this.sync();
  };
  private up=(event:KeyboardEvent)=>{if(this.held.delete(event.code))this.sync();};
  reset=()=>{this.held.clear();this.sync();};
  vector(){return{x:Number(this.keys.right.isDown)-Number(this.keys.left.isDown),y:Number(this.keys.down.isDown)-Number(this.keys.up.isDown)};}
  destroy(){this.reset();window.removeEventListener('keydown',this.down);window.removeEventListener('keyup',this.up);window.removeEventListener('blur',this.reset);}
}

type CameraPlan={zoom:number;offset:number;offsetX?:number};
export const FAR_STEP=-6;
export const VIEW_KEY='jiudun-remake-view-step';
export function savedViewStep(){
  try{
    const step=Number(localStorage.getItem(VIEW_KEY));
    return Number.isInteger(step)&&step>=FAR_STEP&&step<=3?step:0;
  }catch{return 0;}
}
// Both presets are fixed across the park. Size the wide preset once for the
// tallest show, so even a visitor who switched at the gate can see its finale.
export function manualCamera(width:number,height:number,step:number){
  const near=parkCamera(width,height,false),wide=parkCamera(width,height,true);
  const castle=LANDMARKS.find(p=>p.id==='castle')!;
  const floor=landmarkCamera(width,height,castle,wide).zoom;
  const t=Math.max(0,Math.min(1,step/FAR_STEP));
  const zoom=step>=0?near.zoom*1.12**step:near.zoom*(floor/near.zoom)**t;
  return {width,height,step,zoom:Math.max(width/WORLD_SIZE,zoom),offset:near.offset+(wide.offset-near.offset)*t};
}
export function parkCamera(width:number,height:number,scenic:boolean):CameraPlan{
  if(compactLandscape(width,height))return{zoom:scenic?.52:.61,offset:0};
  if(width<900)return{zoom:scenic?.52:.61,offset:height<720?(scenic?65:-20):(scenic?160:85)};
  const zoom=Math.max(.72,Math.min(1.08,Math.max(width/2400,height/1400)));
  return{zoom:zoom*(scenic?.88:1),offset:scenic?25:0};
}

// Look towards the wheel during the show, keeping the visitor in frame and
// leaving the selected zoom untouched even at the edge of the photo area.
export function ferrisCamera(width:number,height:number,position:{x:number;y:number},base:CameraPlan):CameraPlan{
 const wheel=RIDES.ferris,bottom=compactLandscape(width,height)?100:width<900?225:175;
 const dx=position.x-wheel.x,dy=position.y-(wheel.y-600*wheel.scale);
 return {...base,offsetX:Math.min(dx*.6,Math.max(0,width/2-50)/base.zoom),
  offset:Math.min(dy*.55,Math.max(0,height/2-bottom)/base.zoom)};
}

// Fit the real facade and firework envelope at the public viewing forecourt.
// The transition starts on the approach, not inside the solid castle footprint.
export function landmarkCamera(width:number,height:number,position:{x:number;y:number},base:CameraPlan):CameraPlan{
 const carousel=RIDES.carousel,arrival=LANDMARKS.find(p=>p.id==='carousel')!;
 const carouselDistance=Math.hypot(position.x-arrival.x,position.y-arrival.y);
 if(width>=900&&carouselDistance<415){
  const blend=Math.min(1,(415-carouselDistance)/155),top=carousel.y+(CAROUSEL_LAYOUT.roofY-CAROUSEL_CANOPY_HEIGHT)*carousel.scale-42;
  const bottom=Math.max(carousel.y+75,position.y+120),topMargin=95,bottomMargin=140;
  const halfWidth=Math.max(CAROUSEL_CANOPY_WIDTH*carousel.scale/2+65,Math.abs(position.x-carousel.x)+90);
  const zoom=Math.min(base.zoom,(width-120)/(halfWidth*2),Math.max(150,height-topMargin-bottomMargin)/(bottom-top));
  const center=(top+bottom)/2+(bottomMargin-topMargin)/(2*zoom);
  return{zoom:base.zoom+(zoom-base.zoom)*blend,offset:base.offset+(position.y-center-base.offset)*blend,offsetX:(position.x-carousel.x)*blend};
 }
 const castle=PARK_BUILDINGS.find(p=>p.id==='castle')!,tree=PARK_BUILDINGS.find(p=>p.id==='tree')!;
 const distance=Math.hypot((position.x-castle.x)*.9,position.y-castle.y-150);
 let subject=castle,ratio=.92,blend=Math.max(0,Math.min(1,(1040-distance)/700));
 blend*=Math.max(0,Math.min(1,(position.y-castle.y+420)/260));
 const treePlace=LANDMARKS.find(p=>p.id==='tree')!,treeDistance=Math.hypot(position.x-treePlace.x,position.y-treePlace.y);
 if(treeDistance<330){subject=tree;ratio=TREE_ART_RATIO;blend=Math.max(0,Math.min(1,(330-treeDistance)/150));}
 if(!blend)return base;
 if(subject.id==='castle'){
  const bounds=castleFireworkFrame(width),top=bounds.top,bottom=Math.max(castle.y+150,position.y+125);
  const compact=compactLandscape(width,height),topMargin=compact?28:width<900?80:64;
  const bottomMargin=compact?70:width<900?(height<720?205:230):112;
  const subjectWidth=Math.max(castle.width+150,bounds.right-bounds.left+60);
  const zoom=Math.max(width/WORLD_SIZE,Math.min(base.zoom,(width-(width<900?24:96))/subjectWidth,Math.max(180,height-topMargin-bottomMargin)/(bottom-top)));
  const idealY=(top+bottom)/2+(bottomMargin-topMargin)/(2*zoom);
  // At the world-width zoom floor, trade spare space below the visitor
  // for sky clearance on a short landscape screen.
  const centerY=compact?Math.max(position.y-(height/2-68)/zoom,Math.min(idealY,top+(height/2-22)/zoom)):idealY;
  return{zoom:base.zoom*(1-blend)+zoom*blend,offset:base.offset+(position.y-centerY-base.offset)*blend,offsetX:(position.x-castle.x)*blend};
 }
 const top=subject.y-subject.width*ratio*subject.origin![1]-50,bottom=Math.max(subject.y+50,position.y+90);
 const padding=compactLandscape(width,height)?105:width<900?280:230,zoom=Math.min(base.zoom,(width-36)/(subject.width+100),Math.max(160,height-padding)/(bottom-top));
 const offset=position.y-(top+bottom)/2;
 return{zoom:base.zoom+(zoom-base.zoom)*blend,offset:base.offset+(offset-base.offset)*blend,offsetX:0};
}
