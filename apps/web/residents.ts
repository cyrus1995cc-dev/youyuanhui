import { GAMES, type GameId } from '../../packages/protocol.ts';
import { KIOSK_SITES, LANDMARKS, PARK_SIGNS } from '../../packages/park.ts';
import { walkable } from '../../packages/navigation.ts';
import { planWalk,type GuidedRoute } from './park-navigation.ts';
import { COCOA_REST } from './park-secrets.ts';
import {RESIDENT_CAST,residentFriends,type ResidentProfile} from './resident-cast.ts';

export const RESIDENT_KINDS = ['elf','ginger','girl','skater','reindeer'] as const;
export type ResidentKind = typeof RESIDENT_KINDS[number];
export type ResidentIdentity = { id:string; kind:ResidentKind; name:string; personality:string; hobby:string; greeting:string; again:string; thought:string; reply:string; tip:string; game:GameId; place:typeof LANDMARKS[number]['id']; speed:number; pause:number; visits:number;profile:ResidentProfile;friends:ReturnType<typeof residentFriends>;introducedBy?:string };
const pace={elf:[82,2500],ginger:[55,4300],girl:[63,3700],skater:[88,2200],reindeer:[59,4600]};
const tips:Record<GameId,string>={catch:'礼物屋的红色和金色礼盒要接稳，灰色的就让它过去。先练习一下，也能找到自己的节奏。',spot:'找茬手记里有三张图，每张五处不同。先看轮廓，再看小装饰，放大一点也会更容易发现。',memory:'翻牌时记住位置，一次找一对。想不起时别急，刚才翻过的图案也会成为线索。',runner:'巡游街要看远一点：礼物箱跳过、花环门蹲下穿过，木马道具车记得换道。金色坡道能上花车，相邻车顶可以直接换道。',pack:'滑行键亮起来时，点一下就能坐雪橇钻过拱门。碰到高树桩，记得按住跳跃多一会儿。',snow:'雪人靶牌出现时再出手，礼盒留给下一位伙伴。看准比着急点更有用。'};
export function residentIdentity(kind:ResidentKind, ordinal:number):ResidentIdentity {
  const id=`${kind}-${ordinal}`,profile=RESIDENT_CAST[id];
  if(!profile)throw new Error(`Missing resident character profile: ${id}`);
  const [speed,pause]=pace[kind];
  return {id,kind,name:profile.name,personality:profile.role,hobby:profile.hobby,greeting:profile.opening,again:profile.again,thought:profile.story,reply:profile.reply,tip:tips[profile.game],game:profile.game,place:profile.place as typeof LANDMARKS[number]['id'],speed:speed+(ordinal%3-1)*4,pause:pause+(ordinal%4)*420,visits:0,profile,friends:residentFriends(id)};
}
export function residentGame(person:ResidentIdentity){return GAMES.find(g=>g.id===person.game)!;}
export function residentPlace(person:ResidentIdentity){return LANDMARKS.find(p=>p.id===person.place)!;}
export type Point={x:number;y:number};
export function residentGround(p:Point) {
  return [[0,0],[18,0],[-18,0],[0,18],[0,-18]].every(([dx,dy])=>walkable(p.x+dx,p.y+dy))
    && !KIOSK_SITES.some(s=>Math.hypot(p.x-s.npc.x,p.y-s.npc.y)<145||Math.hypot(p.x-s.arrival.x,p.y-s.arrival.y)<115)
    && !LANDMARKS.some(l=>Math.hypot(p.x-l.x,p.y-l.y)<88)
    && !PARK_SIGNS.some(s=>Math.hypot(p.x-s.x,p.y-s.y)<88)
    && !(Math.abs(p.x-COCOA_REST.bench.x)<125&&Math.abs(p.y-COCOA_REST.bench.y)<110);
}
export function residentSegment(a:Point,b:Point){
  const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/12);
  for(let i=1;i<=n;i++)if(!residentGround({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n}))return false;
  return true;
}
// Transit keeps room for a colleague to stand at a stall, without treating the
// entire interaction radius as a wall across a narrow plaza exit. Spawn rules
// remain stricter so existing named residents keep the same identities.
export function residentTransitGround(p:Point){
 return [[0,0],[18,0],[-18,0],[0,18],[0,-18]].every(([dx,dy])=>walkable(p.x+dx,p.y+dy))
  &&!KIOSK_SITES.some(s=>Math.hypot(p.x-s.npc.x,p.y-s.npc.y)<48)
  &&!LANDMARKS.some(l=>Math.hypot(p.x-l.x,p.y-l.y)<62)
  &&!PARK_SIGNS.some(s=>Math.hypot(p.x-s.x,p.y-s.y)<55)
  &&!(Math.abs(p.x-COCOA_REST.bench.x)<125&&Math.abs(p.y-COCOA_REST.bench.y)<110);
}
export function residentTransitSegment(a:Point,b:Point){const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/10);for(let i=1;i<=n;i++)if(!residentTransitGround({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n}))return false;return true;}
// A moving resident may stop beside a curved road edge. Four cardinal offsets
// can all miss that road; try a bounded fan on the same paved segment instead.
export function residentApproach(from:Point,to:Point):(Point&GuidedRoute)|null{
  const angle=Math.atan2(from.y-to.y,from.x-to.x);
  for(const radius of [72,104,124,40])for(let i=0;i<16;i++){
    const turn=(i%2?-1:1)*Math.ceil(i/2)*Math.PI/8;
    const p={x:to.x+Math.cos(angle+turn)*radius,y:to.y+Math.sin(angle+turn)*radius};
    const n=Math.ceil(radius/2),onPaving=Array.from({length:n+1},(_,j)=>{const x=to.x+(p.x-to.x)*j/n,y=to.y+(p.y-to.y)*j/n;return [[0,0],[6,0],[-6,0],[0,6],[0,-6]].every(([dx,dy])=>walkable(x+dx,y+dy));}).every(Boolean);
    if(onPaving){const plan=planWalk(from,p);if(plan)return {...p,...plan};}
  }
  const plan=planWalk(from,to);return plan?{...to,...plan}:null;
}
// Short road segments are validated once. No A* or per-frame network messages
// are needed for decorative walkers; their identity is stable within the park.
export function residentPatrol(home:Point,seed:number):Point[]{
  const stops:Point[]=[];
  for(let i=0;i<16;i++){
    const angle=(i+seed*.37)*Math.PI/8,length=150+(i%3)*65;
    const p={x:home.x+Math.cos(angle)*length,y:home.y+Math.sin(angle)*length};
    if(residentSegment(home,p))stops.push(p);
    if(stops.length===5)break;
  }
  if(!stops.length)for(let i=0;i<16;i++){
    const angle=i*Math.PI/8,p={x:home.x+Math.cos(angle)*72,y:home.y+Math.sin(angle)*72};
    if(residentSegment(home,p))stops.push(p);
    if(stops.length===3)break;
  }
  return stops;
}
