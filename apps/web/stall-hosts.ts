import {GIFT_HOST_ASSET,GIFT_HOST_TEXTURE,giftHostPose} from './gift-host.ts';

// Stall hosts own their textures; walking residents and player costumes stay separate.
export const STALL_HOSTS = [
 {id:'rongrong',game:'catch',key:GIFT_HOST_TEXTURE,asset:GIFT_HOST_ASSET,height:146,greeting:'礼物准备好啦，来接好运！'},
 {id:'wangwang',game:'spot',key:'npc-wangwang',asset:'/assets/stall-hosts-v1/',height:146,greeting:'仔细看，惊喜藏在小细节里。'},
 {id:'lili',game:'memory',key:'npc-lili',asset:'/assets/stall-hosts-v1/',height:146,greeting:'每份小惊喜，都值得被记住。'},
 {id:'achi',game:'runner',key:'npc-achi',asset:'/assets/stall-hosts-v1/',height:146,greeting:'巡游就要出发，跟上星光！'},
 {id:'bengbeng',game:'pack',key:'npc-bengbeng',asset:'/assets/stall-hosts-v1/',height:156,greeting:'热热身，一起跳过小雪坑！'},
 {id:'tuantuan',game:'snow',key:'npc-tuantuan',asset:'/assets/stall-hosts-v1/',height:146,greeting:'雪球备好啦，来试试准头！'},
] as const;
export type StallHost = typeof STALL_HOSTS[number];
export function stallHostPose(key:string,time:number,phase:number,waveRemaining:number,reduced=false){
 const pose=giftHostPose(time,phase,waveRemaining,reduced);
 return {key:key+pose.key.slice(GIFT_HOST_TEXTURE.length),frame:pose.frame};
}
