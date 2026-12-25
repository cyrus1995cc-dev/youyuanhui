import {RIDES,LANDMARKS,PARK_BUILDINGS} from '../../packages/park.ts';
import {playParkSound,prepareFireworkSound} from './park-sound.ts';
import type {AmbientEvent} from '../../packages/audio-cues.ts';

type Point={x:number;y:number};
const castle=PARK_BUILDINGS.find(building=>building.id==='castle')!;
export function spatialSound(listener:Point,source:Point,radius:number){
 const distance=Math.hypot(source.x-listener.x,source.y-listener.y);
 return{gain:Math.max(0,1-distance/radius)**2,pan:Math.max(-.75,Math.min(.75,(source.x-listener.x)/radius))};
}
/** The shared sound owner handles loading and playback. */
export class ParkAmbience{
 private last=0;private previous:Point|null=null;private travel=0;private footAt=0;
 private due:Record<string,number>={};
 constructor(private emit=playParkSound,private hidden=()=>document.hidden){}
 update(now:number,listener:Point,paused:boolean){
  if(paused||this.hidden()){this.previous=null;this.travel=0;return;}
  if(now-this.last<160)return;this.last=now;
  // Start decoding while walking toward the 1,200-unit audible radius.
  if(Math.hypot(listener.x-castle.x,listener.y-castle.y)<1650)prepareFireworkSound();
  if(this.previous){const distance=Math.hypot(listener.x-this.previous.x,listener.y-this.previous.y);if(distance<120)this.travel+=distance;else this.travel=0;}
  this.previous={...listener};
  if(this.travel>=100&&now-this.footAt>=310){this.travel%=100;this.footAt=now;this.emit('footstep',.25,0);}
  const tree=LANDMARKS.find(p=>p.id==='tree')!;
  const sources:{event:AmbientEvent;point:Point;radius:number;interval:number;volume:number}[]=[
   {event:'skate',point:RIDES.lake,radius:700,interval:9000,volume:.28},
   {event:'chimes',point:tree,radius:650,interval:17000,volume:.32},
  ];
  for(const source of sources){const mix=spatialSound(listener,source.point,source.radius);if(mix.gain<.04)continue;
   if(this.due[source.event]===undefined){this.due[source.event]=now+1600;continue;}
   if(now<this.due[source.event])continue;this.due[source.event]=now+source.interval;
   this.emit(source.event,mix.gain*source.volume,mix.pan);
  }
 }
}
