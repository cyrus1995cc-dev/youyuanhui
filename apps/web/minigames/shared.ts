import type { RefObject } from 'react';
import {spotRounds} from '../../../packages/rules.ts';
import {SPOT_SCENES} from '../../../packages/spot-scenes.ts';
import type { Action, Challenge } from '../../../packages/protocol.ts';
import {activeCostume,activeCostumeAsset,COSTUMES} from '../costumes.ts';
import {decodeImage} from '../image-loading.ts';

export const MINI_ART = '/assets/minigames-v1/';
// Each environment is decoded before the countdown, only for the selected game.
export const GAME_ENVIRONMENTS = {
  catch: '/assets/remake-v3/minigames/catch-workshop.webp',
  memory: '/assets/remake-v3/minigames/memory-musicbox.webp',
  spot: '/assets/remake-v3/minigames/spot-observatory.webp',
  runner: '/assets/remake-v3/minigames/runner-night-park.webp',
  pack: '/assets/remake-v3/minigames/jumper-valley-v1.webp',
  snow: '/assets/remake-v3/minigames/snow-ice-gallery.webp',
} as const;
export const tonzongActions=()=>activeCostumeAsset('actions');
export function jumperImages(){
  const outfit=COSTUMES[activeCostume()].id;
  return {
    stage:GAME_ENVIRONMENTS.pack,
    actor:tonzongActions(),
    jump:`/assets/remake-v3/minigames/jump-${outfit}-v1.webp`,
    sled:'/assets/remake-v3/minigames/jumper-sled-v1.webp',
    gate:'/assets/remake-v3/minigames/jumper-gate-side-v2.webp',
    finish:'/assets/remake-v3/minigames/jumper-finish-v1.webp',
    // "box" is the low obstacle in saved courses and challenge replays.
    box:'/assets/remake-v3/minigames/jumper-log-v1.webp',
    stump:'/assets/minigames-v3/jumper/snow-stump.webp',
    gap:'/assets/minigames-v3/jumper/snow-pit.webp',
  };
}
export const SNOW_IMAGES={
  ball:'/assets/minigames-v3/snow/ball.webp',
  tray:'/assets/minigames-v3/snow/tray.webp',
  booth:GAME_ENVIRONMENTS.snow,
  normal:'/assets/minigames-v3/snow/normal.webp',
  gold:'/assets/minigames-v3/snow/gold.webp',
  gift:'/assets/minigames-v3/snow/gift.webp',
};
export function snowHands(){
  const outfit=COSTUMES[activeCostume()].id;
  const prefix=`/assets/remake-v3/minigames/snow-${outfit}`;
  return {ready:prefix+'-ready-v1.webp',release:prefix+'-release-v1.webp'};
}
export function memoryArt(name:string) {
  return name === 'portrait-tonzong' ? activeCostumeAsset('portrait') : `/assets/park-v9/${name}.webp`;
}
export const MEMORY_MOTIFS = [
  ['gift-red', '圣诞礼盒'], ['tree', '心愿树'], ['actor-snow', '小雪人'],
  ['portrait-tonzong', '吨总'], ['ferris-cabin', '摩天轮'], ['carousel-horse', '小木马'],
  ['gift-gold','金色心意'], ['lamp','冬日街灯'],
] as const;
export const BACKGROUNDS = { memory: 'memory-room', spot: 'spot-room', runner: 'runner-village', pack: 'packing-workshop', snow: 'snow-booth' } as const;
export type BoardProps = {
  challenge: Challenge;
  active: boolean;
  time: number;
  clock: RefObject<number>;
  begun: RefObject<number>;
  actions: RefObject<Action[]>;
  stopped: RefObject<boolean>;
  record(type: string, value?: number): boolean;
  onReady?():void;
  onUnavailable?(message:string):void;
};

const cachedImages = new Map<string, Promise<HTMLImageElement>>();
export function loadGameImage(src: string) {
  let pending = cachedImages.get(src);
  if (!pending) {
    pending = decodeImage(src);
    cachedImages.set(src, pending);
    void pending.catch(() => cachedImages.delete(src));
  }
  return pending;
}
// Optional decoration must never prevent the game from starting on a slow connection.
export async function loadRunnerScenery(){
  const environment='/assets/winter-environment-v1/';
  const optional=(url:string)=>decodeImage(url,2200).catch(()=>null);
  const [shops,pine,shrub,lamp]=await Promise.all([
    optional('/assets/remake-v3/minigames/runner-shops-v1.webp'),
    optional(environment+'pine.webp'),
    optional(environment+'shrub.webp'),
    optional(environment+'lamp.webp'),
  ]);
  return {shops,pine,shrub,lamp};
}

export function spotAsset(scene:number,altered=false){return `/assets/minigames-v3/spot/${SPOT_SCENES[scene].id}-${altered?'changed':'base'}.webp`;}
export const SPOT_ART=SPOT_SCENES.map((_,i)=>spotAsset(i));
export function gameAssetUrls(game: keyof typeof BACKGROUNDS,seed=0) {
  if (game === 'runner') return [tonzongActions(),GAME_ENVIRONMENTS.runner];
  if (game === 'snow') return Object.values({...SNOW_IMAGES,...snowHands()});
  if (game === 'pack') return Object.values(jumperImages());
  const urls: string[] = [GAME_ENVIRONMENTS[game]];
  if (game === 'spot') return [...urls,...spotRounds(seed).flatMap(i=>[spotAsset(i),spotAsset(i,true)])];
  if (game === 'memory') urls.push(...MEMORY_MOTIFS.map(([name]) => memoryArt(name)));

  return urls;
}
