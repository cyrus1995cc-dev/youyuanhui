// One shared limit for synchronization and rendering. The full room stays
// together; this is a presentation budget, never a room admission limit.
export const SCREEN_PLAYER_LIMIT = 40;
export const NEARBY_PLAYER_LIMIT = SCREEN_PLAYER_LIMIT - 1;
export type ParkPoint = { id: string; x: number; y: number; skating?: boolean };
export type ParkViewport = { x: number; y: number; width: number; height: number };
export function smallViewport(view?: ParkViewport) { return !!view && view.width < 600 && view.height < 1200; }
export function nearbyBudget(view?: ParkViewport) { return smallViewport(view) ? 31 : NEARBY_PLAYER_LIMIT; }

export function nearbyPlayers<T extends ParkPoint>(self: ParkPoint, players: T[], previous: readonly string[], viewport?: ParkViewport): T[] {
  const retained = new Set(previous);
  const view = viewport || { x: self.x - 430, y: self.y - 800, width: 860, height: 1400 };
  const distance = (p: ParkPoint) => ((p.x - self.x) / 450) ** 2 + ((p.y - self.y) / 650) ** 2;
  const inView = (p: ParkPoint) => p.x >= view.x - 65 && p.x <= view.x + view.width + 65 && p.y >= view.y - 20 && p.y <= view.y + view.height + 150;
  const candidates = players.filter(p => p.id !== self.id && Math.abs(p.x - self.x) < 1100 && Math.abs(p.y - self.y) < 1550 && (inView(p)||(self.skating&&p.skating)))
    // A rink is a deliberately small social space. Once several people are
    // skating there, active skaters must win the display budget over walkers
    // passing the nearby path, otherwise a busy rink can look empty.
    .map(p => ({ p, score: (p.skating === true ? -1000 : 0) + distance(p) * (retained.has(p.id) ? .7 : 1) + ((Number(p.id) * 17 + Number(self.id) * 31) % 97) * .00001 }))
    .sort((a, b) => a.score - b.score);
  const selected: T[] = [];
  const limit = nearbyBudget(viewport);
  if(candidates.length<=limit)return candidates.map(({p})=>p);
  // At opening time several visitors can share a landing point. Keep the
  // nearest representative of each group first, then use any remaining slots
  // for the overlaps. Compare peers only, never exclude a friend near self.
  const overlapping:T[]=[];
  for (const { p } of candidates) {
    // Already visible walkers keep their place when two routes cross.
    if(!p.skating&&!retained.has(p.id)&&selected.some(q=>!q.skating&&Math.abs(p.x-q.x)<38&&Math.abs(p.y-q.y)<42)){
      overlapping.push(p);
      continue;
    }
    selected.push(p);
    if (selected.length === limit) return selected;
  }
  return selected.concat(overlapping.slice(0,limit-selected.length));
}

export function boundedViewport(self: ParkPoint, value: unknown): ParkViewport | undefined {
  if (!value || typeof value !== 'object') return;
  const v = value as ParkViewport;
  if (![v.x, v.y, v.width, v.height].every(Number.isFinite)) return;
  const width = Math.max(480, Math.min(2200, v.width)), height = Math.max(600, Math.min(2600, v.height));
  const centerX = Math.max(self.x - 350, Math.min(self.x + 350, v.x + v.width / 2));
  const centerY = Math.max(self.y - 500, Math.min(self.y + 500, v.y + v.height / 2));
  return { x: centerX - width / 2, y: centerY - height / 2, width, height };
}
