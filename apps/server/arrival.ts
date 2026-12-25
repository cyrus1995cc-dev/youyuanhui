import { WORLD_SPAWN, GAMES } from '../../packages/protocol.ts';
import { walkable } from '../../packages/navigation.ts';

// Keep every arrival on the gate's paved approach, including during a large
// influx. The old radius reached the distant welcome junction, hiding the gate.
// Irregular points avoid straight rows; occupancy still spreads new arrivals.
export const ARRIVAL_POINTS = [{ ...WORLD_SPAWN }];
for (let i=1;i<=1600;i++) {
  const radius=300*Math.sqrt(i/1600),angle=i*2.399963229728653;
  const p = { x: Math.round(WORLD_SPAWN.x+Math.cos(angle)*radius*.8), y: Math.round(WORLD_SPAWN.y+Math.sin(angle)*radius) };
  if(p.y<3980||ARRIVAL_POINTS.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<56))continue;
  if ([[0, 0], [28, 0], [-28, 0], [0, 28], [0, -28]].every(([dx, dy]) => walkable(p.x + dx, p.y + dy)) && GAMES.every(g => Math.hypot(g.x - p.x, g.y - p.y) > 200)) ARRIVAL_POINTS.push(p);
}
ARRIVAL_POINTS.sort((a, b) => Math.hypot(a.x - WORLD_SPAWN.x, a.y - WORLD_SPAWN.y) - Math.hypot(b.x - WORLD_SPAWN.x, b.y - WORLD_SPAWN.y));

export function arrivalPoint(players: Iterable<{ x: number; y: number }>) {
  const all = [...players]; let best = ARRIVAL_POINTS[0], score = Infinity;
  for (const p of ARRIVAL_POINTS) {
    let occupancy=0;
    for(const q of all){
      const dx=q.x-p.x,dy=q.y-p.y;
      if(dx*dx+dy*dy>=10000)continue;
      const distance=Math.hypot(dx,dy);
      occupancy+=distance<24?100:Math.max(0,1-distance/100);
      if(occupancy>=score)break;
    }
    if (occupancy < score) { best = p; score = occupancy; }
  }
  return { ...best };
}
