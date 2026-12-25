import { GAMES, PIECES, type GameId, type Profile } from '../../packages/protocol.ts';
import {SECRET_SPOTS,type SecretId} from './park-secrets.ts';
import type {PassportMemory} from './passport.ts';

// Award/compose responses are already committed. A slower earlier /me response
// must not erase those confirmed fragments, the fixed gift, or a claimed code.
export function mergeProfile(previous: Profile | null, incoming: Profile): Profile {
  if (!previous || previous.id !== incoming.id) return incoming;
  const redemption=incoming.redemption || previous.redemption;
  const records=[...(previous.records||[])];
  for(const r of incoming.records||[]){const i=records.findIndex(p=>p.game===r.game&&p.version===r.version);if(i<0)records.push(r);else records[i]={...r,score:Math.max(r.score,records[i].score),rounds:Math.max(r.rounds,records[i].rounds),passed:Math.max(r.passed,records[i].passed)};}
  return {...incoming,records,
    pieces:PIECES.filter(p=>previous.pieces.includes(p)||incoming.pieces.includes(p)),
    completed:[...new Set([...previous.completed,...incoming.completed])],
    gift:incoming.gift||previous.gift,
    dropProgress:(incoming.dropProgress?.revision||0)>=(previous.dropProgress?.revision||0)?incoming.dropProgress:previous.dropProgress,
    redemption:redemption&&{...redemption,redeemed:redemption.redeemed||(previous.redemption?.code===redemption.code&&previous.redemption.redeemed)||false},
  };
}

// This suggests a destination only. Eligibility and fragments stay on the server.
export function nextStall(profile: Pick<Profile, 'pieces' | 'completed'>, position: { x: number; y: number }, exclude?: GameId) {
  if (profile.pieces.length >= 4) return null;
  return GAMES.filter(g => g.id !== exclude)
    .sort((a,b) => Number(profile.completed.includes(a.id))-Number(profile.completed.includes(b.id)) || Math.hypot(a.x-position.x,a.y-position.y)-Math.hypot(b.x-position.x,b.y-position.y))[0] || null;
}

export type OutingStop = {kind:'game';game:typeof GAMES[number];title:string;detail:string}|{kind:'secret';id:SecretId;title:string;detail:string}|{kind:'photo';title:string;detail:string};
export const allStallsCompleted=(profile:Pick<Profile,'completed'>)=>GAMES.every(g=>profile.completed.includes(g.id));

// Once the gift is fixed, suggestions become optional sightseeing. Neither
// local discoveries nor the keepsake unlock any fragments or inventory.
export function nextOuting(profile:Pick<Profile,'pieces'|'completed'|'gift'>,memory:Pick<PassportMemory,'secrets'>,position:{x:number;y:number}):OutingStop|null {
 if(profile.pieces.length<4||!profile.gift)return null;
 const distance=(p:{x:number;y:number})=>Math.hypot(p.x-position.x,p.y-position.y);
 const game=GAMES.filter(g=>!profile.completed.includes(g.id)).sort((a,b)=>distance(a)-distance(b))[0];
 if(game)return{kind:'game',game,title:`去${game.npc}的摊位`,detail:'还未盖章 · 随心挑战，不再掉片'};
 const secret=SECRET_SPOTS.filter(p=>!memory.secrets.includes(p.id)).sort((a,b)=>distance(a)-distance(b))[0];
 if(secret)return{kind:'secret',id:secret.id,title:`逛逛${secret.title}`,detail:'还未留下足迹 · 顺路看看就好'};
 return{kind:'photo',title:'拍一张游园纪念照',detail:'六站已通关 · 选个机位拍照留念'};
}
