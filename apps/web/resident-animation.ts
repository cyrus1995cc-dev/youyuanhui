import type {Facing} from '../../packages/locomotion.ts';

export const RESIDENT_TYPES=['elf','ginger','girl','skater','reindeer'] as const;
export function residentPoseRow(facing:Facing){return facing==='front'?0:facing==='back'?1:2;}
// Settle into a neutral planted pose before the slow breath/blink cycle.
// Per-character phase avoids making an entire street blink in unison.
export function residentIdleFrame(elapsed:number,phase:number,reduced=false){
 if(reduced||elapsed<750)return 0;
 const cycle=((elapsed-750+phase/(Math.PI*2)*4200)%4200+4200)%4200;
 return cycle<2600?0:cycle<3200?1:cycle<3340?2:3;
}
