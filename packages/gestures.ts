export type SocialGesture='wave'|'heart'|'clap'|'cheer';
export type ParkGesture=SocialGesture|'wand';

export const GESTURE_COOLDOWN_MS=900;
export const WAND_COOLDOWN_MS=180;

export function isParkGesture(value:unknown):value is ParkGesture{
  return value==='wave'||value==='heart'||value==='clap'||value==='cheer'||value==='wand';
}

export function greetingGesture(value:string):SocialGesture{
  if(value==='heart'||value==='clap')return value;
  return value==='gift'?'cheer':'wave';
}
