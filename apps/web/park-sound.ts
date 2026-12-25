// Bound by the single music owner; never creates a second AudioContext.
let chime:()=>boolean=()=>false;
export function bindParkChime(play:()=>boolean){chime=play;return()=>{if(chime===play)chime=()=>false;};}
export function playParkChime(){return chime();}
import type {SoundEvent} from '../../packages/audio-cues.ts';
import type {AmbientEvent} from '../../packages/audio-cues.ts';
export type {SoundEvent} from '../../packages/audio-cues.ts';
let gameSound:(game:string,event:SoundEvent,result?:boolean)=>boolean=()=>false;
export function bindGameSound(play:typeof gameSound){gameSound=play;return()=>{if(gameSound===play)gameSound=()=>false;};}
export function playGameSound(game:string,event:SoundEvent,result=false){return gameSound(game,event,result);}

let parkSound:(event:AmbientEvent,gain:number,pan:number)=>boolean=()=>false;
let warmFirework=()=>{};
export function bindParkSound(play:typeof parkSound,prepareFirework=()=>{}){
  parkSound=play;
  warmFirework=prepareFirework;
  return()=>{
    if(parkSound!==play)return;
    parkSound=()=>false;
    warmFirework=()=>{};
  };
}
export function playParkSound(event:AmbientEvent,gain=1,pan=0){return parkSound(event,gain,pan);}
export function prepareFireworkSound(){warmFirework();}

let intensity:(game:string,level:number)=>void=()=>{};
export function bindGameIntensity(set:typeof intensity){intensity=set;return()=>{if(intensity===set)intensity=()=>{};};}
export function setGameIntensity(game:string,level:number){intensity(game,level);}

let stagePerformance:(active:boolean)=>void=()=>{};
export function bindParkPerformance(set:typeof stagePerformance){stagePerformance=set;return()=>{if(stagePerformance===set)stagePerformance=()=>{};};}
export function setParkPerformance(active:boolean){stagePerformance(active);}
