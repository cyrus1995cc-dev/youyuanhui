import { seeded, shuffled, type Action, type GameId } from './protocol.ts';

export type FallingItem = { id: number; born: number; x: number; bad: boolean; fall: number };
export function giftSchedule(seed: number, duration = 30): FallingItem[] { const random = seeded(seed); return Array.from({ length: Math.floor(duration / .48) }, (_, id) => ({ id, born: id * 480, x: 35 + random() * 290, bad: random() < .22, fall: 2200 + random() * 700 })); }
export function memoryDeck(seed: number) { return shuffled([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5], seed); }
export function packingOrders(seed: number) { const random = seeded(seed); return Array.from({ length: 80 }, () => Math.floor(random() * 3)); }
export function snowTargets(seed: number) { const random = seeded(seed); return Array.from({ length: 70 }, (_, id) => ({ id, cell: Math.floor(random() * 9), bad: random() < .22, born: id * 650 })); }
export function runnerObstacles(seed: number) { const random = seeded(seed); return Array.from({ length: 30 }, (_, id) => ({ id, lane: Math.floor(random() * 3), hitAt: 2500 + id * 1050 })); }
export const SPOTS = [{ x: .23, y: .25, r: .085 }, { x: .76, y: .24, r: .085 }, { x: .48, y: .53, r: .085 }, { x: .19, y: .77, r: .085 }, { x: .79, y: .78, r: .085 }];

// This exact pure function is used for UI previews and authoritative server replay.
// The server also validates wall-clock elapsed time and session ownership.
export function evaluate(game: GameId, seed: number, actions: Action[], elapsed: number) {
  const info = ({catch:{duration:30,target:100},spot:{duration:60,target:5},memory:{duration:60,target:6},runner:{duration:35,target:350},pack:{duration:45,target:10},snow:{duration:30,target:10}} as const)[game];
  if (!Number.isFinite(elapsed) || elapsed < 0 || actions.length > 4000) throw new Error('挑战记录异常');
  let previous = -1;
  for (const a of actions) { if (!a || !Number.isFinite(a.t) || a.t < 0 || a.t < previous || a.t > elapsed + 150 || a.t > info.duration * 1000 + 200 || typeof a.type !== 'string' || (a.value !== undefined && !Number.isFinite(a.value))) throw new Error('挑战操作时间异常'); previous = a.t; }
  let score = 0;
  if (game === 'catch') {
    const moves = actions.filter(a => a.type === 'move');
    for (const a of moves) if (a.value === undefined || a.value < 0 || a.value > 360) throw new Error('移动记录异常');
    for (const gift of giftSchedule(seed)) { const time = gift.born + gift.fall; if (time > elapsed) continue; let x = 180; for (const a of moves) { if (a.t > time) break; x = a.value!; } if (Math.abs(x - gift.x) < 41) score += gift.bad ? -20 : 10; }
    score = Math.max(0, score);
  } else if (game === 'memory') {
    const deck = memoryDeck(seed), paired = new Set<number>(); let first = -1, blockedUntil = 0;
    for (const a of actions) { if (a.type !== 'flip' || !Number.isInteger(a.value) || a.value! < 0 || a.value! > 11 || a.t < blockedUntil || paired.has(a.value!)) continue; const i = a.value!; if (first < 0) first = i; else if (first !== i) { if (deck[first] === deck[i]) { paired.add(first); paired.add(i); } else blockedUntil = a.t + 650; first = -1; } }
    score = paired.size / 2;
  } else if (game === 'spot') {
    score = new Set(actions.filter(a => a.type === 'spot' && Number.isInteger(a.value) && a.value! >= 0 && a.value! < 5).map(a => a.value)).size;
  } else if (game === 'pack') {
    const orders = packingOrders(seed); let index = 0, last = -300;
    for (const a of actions) { if (a.type !== 'pack' || a.t - last < 220) continue; if (a.value !== orders[index]) continue; score++; index++; last = a.t; }
  } else if (game === 'snow') {
    const targets = snowTargets(seed), hit = new Set<number>();
    for (const a of actions) { if (a.type !== 'snow' || !Number.isInteger(a.value)) continue; const item = targets[a.value!]; if (!item || hit.has(item.id) || a.t < item.born || a.t >= item.born + 650) continue; hit.add(item.id); score += item.bad ? -2 : 1; } score = Math.max(0, score);
  } else if (game === 'runner') {
    let lives = 3;
    for (const obstacle of runnerObstacles(seed)) { if (obstacle.hitAt > elapsed) continue; let lane = 1; for (const a of actions) { if (a.t > obstacle.hitAt) break; if (a.type === 'lane' && Number.isInteger(a.value) && a.value! >= 0 && a.value! < 3) lane = a.value!; } if (lane === obstacle.lane) lives--; if (lives <= 0) return { score: Math.floor(obstacle.hitAt / 100), passed: false, lives: 0 }; }
    score = Math.floor(Math.min(elapsed, info.duration * 1000) / 100); return { score, passed: score >= info.target, lives };
  }
  // Reaction games must run their full duration. Puzzle games can finish early.
  const timeReady = !['catch', 'runner', 'snow'].includes(game) || elapsed >= info.duration * 1000 - 120;
  return { score, passed: score >= info.target && timeReady, lives: 3 };
}
