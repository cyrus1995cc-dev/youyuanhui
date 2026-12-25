export type Facing = 'front' | 'back' | 'left' | 'right';
export type Gait = { facing: Facing; distance: number; frame: number; moving: boolean; pending: Facing; turnFor: number };
// A full cycle is two small strides. Distance, rather than wall-clock time,
// keeps feet at the same pace on slow input and between network snapshots.
export const WALK_CYCLE_DISTANCE = 224;
export function createGait(): Gait { return { facing: 'front', distance: 0, frame: 1, moving: false, pending: 'front', turnFor: 0 }; }
export function advanceGait(gait: Gait, dx: number, dy: number, dt: number) {
  const distance = Math.hypot(dx, dy), moving = dt > 0 && distance / dt > 8 && distance < 80;
  if (!moving) { gait.moving = false; gait.frame = 1; gait.turnFor = 0; return; }
  const ax = Math.abs(dx), ay = Math.abs(dy), wasMoving = gait.moving;
  // Diagonal input retains the current axis in a broad dead band. Tiny
  // steering corrections therefore don't flip the entire character.
  const horizontal = gait.facing === 'left' || gait.facing === 'right';
  const next: Facing = ax > ay * (horizontal ? .78 : 1.28) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'back' : 'front');
  if (next !== gait.pending) { gait.pending = next; gait.turnFor = 0; }
  gait.turnFor += dt;
  if (!wasMoving || gait.turnFor >= .075) gait.facing = next;
  if (!wasMoving) gait.distance = WALK_CYCLE_DISTANCE / 4;
  gait.distance = (gait.distance + distance) % WALK_CYCLE_DISTANCE;
  gait.frame = Math.floor(gait.distance / WALK_CYCLE_DISTANCE * 4) % 4;
  gait.moving = true;
}

export type PositionSample = { x: number; y: number; at: number };
export const REMOTE_BUFFER_MS = 120;
export function bufferPosition(samples: PositionSample[], p: PositionSample) {
  const last = samples.at(-1);
  if (last && p.at <= last.at) return;
  if (last && (p.at - last.at > 500 || Math.hypot(p.x - last.x, p.y - last.y) > 180)) samples.length = 0;
  samples.push({ ...p });
  if (samples.length > 8) samples.shift();
}
export function interpolatedPosition(samples: PositionSample[], now: number, bufferMs=REMOTE_BUFFER_MS) {
  const at = now - bufferMs;
  while (samples.length > 2 && samples[1].at <= at) samples.shift();
  const a = samples[0], b = samples[1];
  if (!b || at <= a.at) return { x: a.x, y: a.y };
  const t = Math.max(0, Math.min(1, (at - a.at) / (b.at - a.at)));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
