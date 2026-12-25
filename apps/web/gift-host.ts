export const GIFT_HOST_ASSET='/assets/gift-host-v1/';
export const GIFT_HOST_TEXTURE='npc-gift-host';

// Fixed feet and a single front-facing identity; this actor is a stall host,
// never the player avatar or one of the walking multiplayer peers.
export function giftHostPose(time:number,phase:number,waveRemaining:number,reduced=false){
 if(!reduced&&waveRemaining>0){
  const elapsed=Math.max(0,1600-waveRemaining);
  return {key:'npc-gift-host-wave',frame:[0,1,2,1,2,3,0,0][Math.min(7,Math.floor(elapsed/200))]};
 }
 const cycle=((time+phase*650)%5200+5200)%5200;
 return {key:'npc-gift-host-idle',frame:reduced?0:cycle<3400?0:cycle<4100?1:cycle<4250?2:3};
}
