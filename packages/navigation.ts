import { WORLD_SIZE, WORLD_BOUNDS } from './protocol.ts';

import { OBSTACLES, STAGE_DECK, STAGE_SHELL, onParkGround, type Footprint } from './park.ts';

const BUCKET=256,BUCKET_COLUMNS=Math.ceil((WORLD_BOUNDS.right-WORLD_BOUNDS.left)/BUCKET)+1;
const obstacleBuckets=new Map<number,typeof OBSTACLES>(),smallObstacles=OBSTACLES.filter(o=>o.rx<50&&o.ry<50);
for(const obstacle of OBSTACLES){
 const left=Math.max(0,Math.floor((obstacle.x-obstacle.rx-WORLD_BOUNDS.left)/BUCKET)),right=Math.min(BUCKET_COLUMNS-1,Math.floor((obstacle.x+obstacle.rx-WORLD_BOUNDS.left)/BUCKET));
 const top=Math.max(0,Math.floor((obstacle.y-obstacle.ry-WORLD_BOUNDS.top)/BUCKET)),bottom=Math.floor((Math.min(WORLD_BOUNDS.bottom,obstacle.y+obstacle.ry)-WORLD_BOUNDS.top)/BUCKET);
 for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){const key=row*BUCKET_COLUMNS+col,list=obstacleBuckets.get(key);if(list)list.push(obstacle);else obstacleBuckets.set(key,[obstacle]);}
}

function inside(o:Footprint,x:number,y:number){
  return ((x-o.x)/o.rx)**2+((y-o.y)/o.ry)**2<=1;
}
export function walkable(x: number, y: number) {
  return Number.isFinite(x) && Number.isFinite(y) && x >= WORLD_BOUNDS.left && x <= WORLD_BOUNDS.right && y >= WORLD_BOUNDS.top && y <= WORLD_BOUNDS.bottom
    && onParkGround(x,y) && !obstacleBuckets.get(Math.floor((y-WORLD_BOUNDS.top)/BUCKET)*BUCKET_COLUMNS+Math.floor((x-WORLD_BOUNDS.left)/BUCKET))?.some(o=>inside(o,x,y));
}
type Point = { x: number; y: number };
const STEP_LIMIT=4;
const slideTurns=[Math.PI/8,Math.PI/4,Math.PI*3/8].map(angle=>[Math.cos(angle),Math.sin(angle)]);

// Keep a received or corrected position on the same stretch of road. Prefer
// room around the feet so that the next input can turn away from the curb.
export function recoverWalkPoint(p:Point):Point|null{
  if(walkable(p.x,p.y))return p;
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return null;
  // An older snapshot can be on paving now occupied by the stage. Only
  // those positions need a wider search to reach the nearest public path.
  const inStage=inside(STAGE_DECK,p.x,p.y)||inside(STAGE_SHELL,p.x,p.y);
  const limit=inStage&&onParkGround(p.x,p.y)?320:64;
  for(const margin of [6,0])for(let radius=2;radius<=limit;radius+=2){
    for(let i=0;i<16;i++){
      const angle=i*Math.PI/8,x=Math.round(p.x+Math.cos(angle)*radius),y=Math.round(p.y+Math.sin(angle)*radius);
      if(walkable(x,y)&&(!margin||(walkable(x-margin,y)&&walkable(x+margin,y)&&walkable(x,y-margin)&&walkable(x,y+margin))))return {x,y};
    }
  }
  return null;
}

// The movement packet keeps integer coordinates. Rounding towards an adjacent
// blocked mask cell must never strand a client just beyond the paving.
export function walkingSnapshot(p:Point):Point{
  const x=Math.round(p.x),y=Math.round(p.y);
  if(walkable(x,y))return {x,y};
  const otherX=x>p.x?Math.floor(p.x):Math.ceil(p.x),otherY=y>p.y?Math.floor(p.y):Math.ceil(p.y);
  if(walkable(otherX,y))return {x:otherX,y};
  if(walkable(x,otherY))return {x,y:otherY};
  if(walkable(otherX,otherY))return {x:otherX,y:otherY};
  return recoverWalkPoint({x,y})??{x,y};
}

// Walk in short increments even on a slow phone or a long server tick. If
// the input points along a bend, allow a small tangent step around the curb.
// Every step is tested; never jump across a rail, planter or narrow mask gap.
export function walkStep(p:Point,dx:number,dy:number):Point{
  if(!Number.isFinite(dx)||!Number.isFinite(dy)||(!dx&&!dy))return p;
  const start=recoverWalkPoint(p);
  if(!start)return p;
  const steps=Math.ceil(Math.hypot(dx,dy)/STEP_LIMIT);
  const sx=dx/steps,sy=dy/steps;
  let {x,y}=start;
  for(let i=0;i<steps;i++){
    const ox=x,oy=y;
    if(sx&&walkable(x+sx,y))x+=sx;
    if(sy&&walkable(x,y+sy))y+=sy;
    if(x!==ox||y!==oy)continue;
    let slid=false;
    for(const [cos,sin] of slideTurns){
      for(const side of [-1,1]){
        const tx=sx*cos-sy*sin*side,ty=sy*cos+sx*sin*side;
        if(!walkable(x+tx,y)||!walkable(x+tx,y+ty))continue;
        x+=tx;y+=ty;slid=true;break;
      }
      if(slid)break;
    }
    if(!slid)break;
  }
  return x===p.x&&y===p.y?p:{x,y};
}

const CELL = 32, SIDE = Math.ceil(WORLD_SIZE / CELL) + 1;
// Geometry is immutable for a running map. Cache only exact grid probes;
// arbitrary endpoints and every smoothed segment still use the original tests.
const gridCaches=new Map<number,Uint8Array>();
const probeCaches=new Map<number,number[][]>();
function probes(clearance:number){
 let value=probeCaches.get(clearance);if(value)return value;
 const d=Math.round(clearance/Math.SQRT2);
 value=[[0,0],[clearance,0],[-clearance,0],[0,clearance],[0,-clearance],[d,d],[-d,d],[d,-d],[-d,-d]];
 if(probeCaches.size>=4)probeCaches.delete(probeCaches.keys().next().value!);
 probeCaches.set(clearance,value);return value;
}
function gridAllowed(x:number,y:number,clearance:number){
 if(x<0||y<0||x>=SIDE||y>=SIDE)return false;
 let cache=gridCaches.get(clearance);if(!cache){if(gridCaches.size>=4)gridCaches.delete(gridCaches.keys().next().value!);cache=new Uint8Array(SIDE*SIDE);gridCaches.set(clearance,cache);}
 const id=y*SIDE+x;if(!cache[id])cache[id]=navigable(x*CELL,y*CELL,clearance)?1:2;
 return cache[id]===1;
}
// A route needs clearance for the avatar and the short client/server input
// delay. A mathematically tangent line can otherwise pin a predicted walker.
function navigable(x: number, y: number,clearance=48) {
  // Sparse perimeter probes can straddle a small signpost. Inflate each solid
  // footprint as well, so the entire avatar has clearance around narrow props.
  return !smallObstacles.some(o=>((x-o.x)/(o.rx+clearance))**2+((y-o.y)/(o.ry+clearance))**2<=1)
    && probes(clearance).every(([dx,dy])=>walkable(x+dx,y+dy));
}
function clearLine(a: Point, b: Point, clearance = 48) { const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10), allowed = clearance ? (x:number,y:number)=>navigable(x,y,clearance) : walkable; for (let i = 1; i <= steps; i++) if (!allowed(a.x + (b.x - a.x) * i / steps, a.y + (b.y - a.y) * i / steps)) return false; return true; }
export function route(from: Point, to: Point,clearance=48): Point[] {
  if(![from.x,from.y,to.x,to.y,clearance].every(Number.isFinite)||clearance<0)return [];
  if (!walkable(to.x, to.y)) return [];
  if (clearLine(from, to,clearance)) return [to];
  const id = (x: number, y: number) => y * SIDE + x;
  const point = (n: number) => ({ x: n % SIDE * CELL, y: Math.floor(n / SIDE) * CELL });
  function closest(p: Point) { const x = Math.round(p.x / CELL), y = Math.round(p.y / CELL); for (let r = 0; r < 5; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const q = { x: (x + dx) * CELL, y: (y + dy) * CELL }; if (gridAllowed(x+dx,y+dy,clearance) && clearLine(p, q, 0)) return id(x + dx, y + dy); } return -1; }
  const start = closest(from), end = closest(to); if (start < 0 || end < 0) return [];
  const score = new Float64Array(SIDE * SIDE).fill(Infinity), previous = new Int32Array(SIDE * SIDE).fill(-1), closed = new Uint8Array(SIDE * SIDE);
  const heap: { n: number; f: number }[] = [];
  const push = (n: number, f: number) => { let i = heap.length; heap.push({ n, f }); while (i) { const p = (i - 1) >> 1; if (heap[p].f <= f) break; heap[i] = heap[p]; i = p; } heap[i] = { n, f }; };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { let i = 0; while (i * 2 + 1 < heap.length) { let c = i * 2 + 1; if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++; if (heap[c].f >= last.f) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top.n; };
  const finish = point(end), h = (n: number) => { const p = point(n); return (Math.abs(p.x - finish.x) + Math.abs(p.y - finish.y)) / CELL; };
  score[start] = 0; push(start, h(start)); let found = false;
  while (heap.length) { const current = pop(); if (closed[current]) continue; if (current === end) { found = true; break; } closed[current] = 1; const x = current % SIDE, y = Math.floor(current / SIDE); for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= SIDE || ny >= SIDE) continue; const next = id(nx, ny); if (closed[next] || !gridAllowed(nx,ny,clearance) || score[current] + 1 >= score[next]) continue; score[next] = score[current] + 1; previous[next] = current; push(next, score[next] + h(next)); } }
  if (!found) return [];
  const raw: Point[] = [to]; for (let at = end; at !== start && at >= 0; at = previous[at]) raw.push(point(at)); raw.push(point(start)); raw.reverse();
  const result: Point[] = []; let anchor = from, i = 0;
  while (i < raw.length) { let j = i; while (j + 1 < raw.length && clearLine(anchor, raw[j + 1],clearance)) j++; result.push(raw[j]); anchor = raw[j]; i = j + 1; }
  return result;
}
