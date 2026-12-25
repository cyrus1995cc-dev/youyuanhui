// The music, performers and lights share one 32-beat score.
export const STAGE_BEAT_MS=400;
export const STAGE_SHOW_DURATION=32*STAGE_BEAT_MS;
export const STAGE_MUSIC_URL='/audio/carnival-v6/stage-winter-dance.mp3';
export function stageScore(age:number,reduced=false){
 const active=age>=0&&age<STAGE_SHOW_DURATION,beat=Math.max(0,age)/STAGE_BEAT_MS;
 const phase=beat<4?'intro':beat<28?'melody':'finale';
 return {active,phase,solo:phase==='melody'?Math.floor((beat-4)/8):-1,
  pulse:reduced?.5:Math.exp(-(beat%1)*4),
  envelope:active?Math.min(1,age/600,(STAGE_SHOW_DURATION-age)/700):0};
}
export function stageBandFrame(age:number,index:number,reduced=false){
 if(reduced)return 1;
 const score=stageScore(age);
 return !score.active||score.phase==='intro'?1:score.phase==='finale'?Math.min(3,Math.floor((age-28*STAGE_BEAT_MS)/STAGE_BEAT_MS)):(Math.floor(age/(STAGE_BEAT_MS/2))+index)%4;
}
export function stageHit(point:{x:number;y:number},stage:{x:number;top:number;bottom:number;width:number}){
 const u=(point.x-stage.x)/stage.width,v=(point.y-stage.top)/(stage.bottom-stage.top);
 return (u/.44)**2+((v-.56)/.41)**2<=1;
}
// Fit the stage and visitor inside the clear area between the phone HUDs.
// Offset follows the same convention as the walking camera; movement can
// immediately return control to that camera without moving the player.
export function stageCamera(width:number,height:number,position:{x:number;y:number},stage:{x:number;top:number;bottom:number;width:number},base:{zoom:number;offset:number;offsetX?:number}){
 const landscape=width>=height*1.15&&height<=650,phone=width<900;
 const topMargin=landscape?32:phone?140:100,bottomMargin=landscape?96:phone?260:140;
 const top=stage.top-30,bottom=Math.max(stage.bottom+35,position.y+110);
 const zoom=Math.min(base.zoom,(width-(phone?36:120))/(stage.width+80),Math.max(140,height-topMargin-bottomMargin)/(bottom-top));
 const center=(top+bottom)/2+(bottomMargin-topMargin)/(2*zoom);
 return{zoom,offset:position.y-center,offsetX:position.x-stage.x};
}
