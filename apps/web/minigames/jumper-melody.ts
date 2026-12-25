import type {Action} from '../../../packages/protocol.ts';
import {jumpObstacles,jumpPose,jumpState} from '../../../packages/rules.ts';

export type TrailNote = {at:number; rise:number; low:boolean; caught:boolean};
export function snowMelody(seed:number){
 const notes:TrailNote[]=[];
 function phrase(at:number,low:boolean){
  for(const i of [-1,0,1]){
   const rise=low?32:i===0?166:124;
   notes.push({at:at+i*(low?290:230),rise,low,caught:false});
  }
 }
 phrase(1350,true);
 const obstacles=jumpObstacles(seed);
 for(const obstacle of obstacles){
  if(obstacle.kind==='gate')phrase(obstacle.hitAt-290,true);
  else if(obstacle.id%2===0)phrase(obstacle.hitAt,false);
 }
 return {seed,notes,cursor:0,total:0,streak:0,auroraAt:-10000};
}
export type SnowMelody=ReturnType<typeof snowMelody>;

// Judge at the actual crossing even when a slow frame spans several notes.
// Only the distance and hearts in jumpState count toward a puzzle reward.
export function advanceMelody(music:SnowMelody,actions:readonly Action[],time:number){
 while(music.cursor<music.notes.length&&music.notes[music.cursor].at<=time){
  const note=music.notes[music.cursor++];
  // Meet each gold note with the extended hand, just above the torso.
  note.caught=note.low
   ?jumpState(music.seed,actions,note.at).sliding
   :jumpPose(actions,note.at).height>=note.rise-94;
  if(note.caught){
   music.total++;
   music.streak++;
   if(music.streak%3===0)music.auroraAt=note.at;
  }else music.streak=0;
 }
}
