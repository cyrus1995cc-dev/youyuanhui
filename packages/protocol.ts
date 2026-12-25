import { QUEST_POSITIONS } from './park.ts';
export { WORLD_SIZE, WORLD_SPAWN, WALK_SPEED, WORLD_BOUNDS, LANDMARKS } from './park.ts';
export const PIECES = ['A', 'B', 'C', 'D'] as const;
export type Piece = typeof PIECES[number];
export const GIFT_HOST_NAME='礼物管家·绒绒';
export const GIFT_HOUSE_TITLE='绒绒的礼物屋';
export const GAMES = [
  { id: 'catch', title: '礼物大作战', short: '礼物大作战', npc: GIFT_HOST_NAME, tag: '手速挑战', duration: 35, target: 180, ...QUEST_POSITIONS[0], color: '#ba6249', intro: '我是绒绒，今天由我照看礼物屋。礼物已经备好啦！左右移动，接住红色和金色礼盒，灰色坏礼盒就让它过去。', instruction: '左右拖动接礼物 · 灰色礼盒扣分' },
  { id: 'spot', title: '小镇找茬王', short: '小镇找茬王', npc: '小镇侦探·望望', tag: '观察挑战', duration: 120, target: 15, ...QUEST_POSITIONS[1], color: '#57746b', intro: '我是望望，观察手记里记满了小镇的秘密。八个节日场景，每局随机抽取三张，每张藏着五处变化。一起翻开观察手记吧！', instruction: '120 秒内完成 3 张图 · 每张 5 处不同 · 共用两次提示' },
  { id: 'memory', title: '记忆翻翻乐', short: '记忆翻翻乐', npc: '记忆大师·栗栗', tag: '记忆挑战', duration: 70, target: 8, ...QUEST_POSITIONS[2], color: '#ae7d46', intro: '我是栗栗，收藏室里收好了八对节日小物。翻开卡片，帮我把它们一对一对找回来吧。', instruction: '每次翻开两张牌 · 找齐 8 对图案' },
  { id: 'runner', title: '圣诞奇妙跑', short: '圣诞奇妙跑', npc: '跑酷达人·阿驰', tag: '跑酷挑战', duration: 50, target: 500, ...QUEST_POSITIONS[3], color: '#7f8d94', intro: '我是阿驰，负责为圣诞巡游领航。巡游开始啦！跳过礼物箱，下蹲穿过花环门，换道避开木马道具车。金色坡道能登上礼物花车，相邻车顶可以直接换道。带上星光，一路冲向城堡！', instruction: '左右换道 · 上滑跳跃 · 下滑下蹲 · 金色坡道上花车' },
  { id: 'pack', title: '雪地蹦蹦乐', short: '雪地蹦蹦乐', npc: '雪地精灵·蹦蹦', tag: '雪谷挑战', duration: 45, target: 450, ...QUEST_POSITIONS[4], color: '#98714f', intro: '我是蹦蹦，来雪谷跑一圈吧！快到拱门时，点一下亮起的「滑行」键，坐雪橇钻过去。倒木和雪坑要跳过去，遇到高树桩就按久一点。连收三枚音符还能点亮极光！', instruction: '滑行过门 · 跳过倒木和雪坑 · 留一颗心到终点' },
  { id: 'snow', title: '雪球神投手', short: '雪球神投手', npc: '雪球神投手·团团', tag: '瞄准挑战', duration: 35, target: 18, ...QUEST_POSITIONS[5], color: '#648791', intro: '我是企鹅团团，今天的雪球裁判。瞄准木架上的雪人，投出雪球把靶牌击倒！红围巾雪人 1 分，金铃雪人 2 分，记得保护礼盒。后半场还有移动靶哦。', instruction: '点靶投雪球 · 雪人 +1 / 金铃 +2 · 礼盒 −2 · 18 分通关' },
] as const;
export type GameId = typeof GAMES[number]['id'];
export type GameInfo = typeof GAMES[number];
export type Action = { t: number; type: string; value?: number };
export type Challenge = { id: string; game: GameId; seed: number; startedAt: number; duration: number; eligible: boolean; practice: boolean; rulesVersion?: number; rewardPolicy?: DropPolicy; resumable?:boolean };
export type Player = { id: string; name: string; x: number; y: number; color: number; costume?:number; busy: boolean; skating?: boolean; skateAngle?:number; skateDirection?:number; rev: number };
export type GiftStock = { id:string; name:string; total:number; allocated:number; remaining:number };
export type DrawnGift = { id:string; name:string; drawnAt:number };
export type GiftDraw = { gift:DrawnGift; redemption:{code:string;redeemed:boolean} };
export type DrawRecord = { employee_id:string; name:string; gift_id:string; gift_name:string; drawn_at:number; code:string; redeemed_at:number|null };
export type DropPolicy = {version:number;rate:number;pity:number;duplicates:number;maxMisses?:number};
export type DropProgress = {dry:number;duplicates:number;revision:number;misses?:number};
export type DropResult = {kind:"new"|"duplicate"|"none"|"conversion";piece:Piece|null;converted:Piece|null;guaranteed:boolean;progress:DropProgress;policy:DropPolicy};
export type PersonalRecord={game:GameId;version:number;score:number;rounds:number;passed:number};
export type RoundRecord={best:number;previous:number|null;isBest:boolean;version:number};
export type Profile = { records?:PersonalRecord[]; dropProgress?:DropProgress; id: string; name: string; pieces: Piece[]; completed: GameId[]; allocation: string | null; gift:DrawnGift|null; redemption: { code: string; redeemed: boolean } | null };
export type EventInfo = { title: string; demo: boolean; total: number; available: number; active: number; redeemed: number; paused: boolean; dropPolicy?:DropPolicy; gifts:GiftStock[]; drawn:number };
export function gameInfo(id: string): GameInfo { const game = GAMES.find(g => g.id === id); if (!game) throw new Error('未知小游戏'); return game; }
export function seeded(seed: number) { let value = seed >>> 0; return () => { value += 0x6D2B79F5; let t = Math.imul(value ^ value >>> 15, 1 | value); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function shuffled<T>(items: readonly T[], seed: number): T[] { const random = seeded(seed), result = [...items]; for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; } return result; }
