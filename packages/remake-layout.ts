import groundPlan from './remake-ground-plan.json';
import paving from './remake-ground-walkability.json';
// Final survey of the new ground painting. All placements use this 1254-unit
// survey; rendered art and the shared paving mask cover the same 5600 world.
export const WORLD_SIZE=5600;
export const MAP_SCALE=WORLD_SIZE/1254;
export const at=(x:number,y:number)=>({x:Math.round(x*MAP_SCALE),y:Math.round(y*MAP_SCALE)});
export const WORLD_SPAWN=at(625,1104);
export const WALK_SPEED=340;
export const WORLD_BOUNDS={left:150,right:WORLD_SIZE-150,top:320,bottom:WORLD_SIZE-100};
export const ENTRY_FORECOURT={...at(625,1102),width:1200,height:650,radius:110};
export const PARK_GATE={...at(625,1077),width:1210,ratio:915/1500};
export type Footprint={x:number;y:number;rx:number;ry:number};
export type ParkObject={id:string;texture:string;x:number;y:number;width:number;kind:'building'|'tree'|'prop';origin?:readonly[number,number];footprint?:Footprint;shadow?:number};
function kiosk(x:number,y:number,nx:number,ny:number,width:number){return{center:at(x,y),threshold:at(x,y),npc:at(nx,ny),arrival:at(nx,ny+28),width,origin:[.5,.99] as const,occupancy:[x,y-15,width/MAP_SCALE*.38,17]};}
export const KIOSK_SITES=[
 kiosk(273,990,273,1014,950),
 kiosk(256,256,256,271,740),
 // Set back on the upper plaza; preserve the roof's clearance to the railway.
 kiosk(990,278,990,299,690),
 kiosk(1025,568,1025,590,960),
 kiosk(265,638,278,661,850),
 kiosk(1015,988,1015,1013,960),
].map((site,i)=>({...site,npc:at(groundPlan.hosts[i].x,groundPlan.hosts[i].y),arrival:at(groundPlan.hosts[i].arrival.x,groundPlan.hosts[i].arrival.y)}));
export const QUEST_POSITIONS=KIOSK_SITES.map(s=>s.npc);
export function questArrival(point:{x:number;y:number}){const i=QUEST_POSITIONS.findIndex(p=>p.x===point.x&&p.y===point.y);return i<0?point:KIOSK_SITES[i].arrival;}
export const RIDES={ferris:{...at(275,492),scale:1},carousel:{...at(900,776),scale:1.1},stage:{...at(365,812),width:940},lake:{...at(945,388),rx:600,ry:260}};
// The deck follows the curved stairs. The shell extends behind the musicians
// up to the planted curb, leaving the footpath behind it open.
export const STAGE_DECK={x:RIDES.stage.x,y:RIDES.stage.y-132,rx:500,ry:150};
export const STAGE_SHELL={x:RIDES.stage.x,y:RIDES.stage.y-261,rx:492,ry:195};
export const PARK_RAIL_STATION={...at(390,110),width:230,arrival:at(390,153)};
export const LANDMARKS=[
 {id:'castle',title:'城堡烟花秀',...at(632,299)},
 {id:'ferris',title:'星空摩天轮',...at(390,505)},
 {id:'carousel',title:'梦幻旋转木马',...at(875,799)},
 {id:'stage',title:'动感音乐台',...at(431,833)},
 {id:'tree',title:'九吨心愿圣诞树',...at(630,638)},
 {id:'rink',title:'溜溜溜冰场',...at(861,464)},
 {id:'market',title:'热可可市集',...at(485,1080)},
 {id:'gate',title:'游乐园大门',...WORLD_SPAWN},
];
export const PARK_BUILDINGS:ParkObject[]=[
 {id:'castle',texture:'castle',...at(635,270),width:1560,origin:[.5,.99],kind:'building',footprint:{...at(635,250),rx:640,ry:90}},
 ...KIOSK_SITES.map((s,i)=>({id:`booth-${i}`,texture:`booth-${i}`,...s.threshold,width:s.width,origin:s.origin,kind:'building' as const,footprint:{...at(s.occupancy[0],s.occupancy[1]),rx:s.occupancy[2]*MAP_SCALE,ry:s.occupancy[3]*MAP_SCALE}})),
 {id:'tree',texture:'tree',...at(625,602),width:690,origin:[.5,.99],kind:'tree',footprint:{...at(625,583),rx:255,ry:95}},
 {id:'stage',texture:'stage',...RIDES.stage,origin:[.5,.99],kind:'building',footprint:STAGE_DECK},
];
export const ENTRY_COCOA_CART=at(455,1068);
export const SNOWMEN={entry:at(715,1097)};
export const PARK_SIGNS=[{...at(745,688),scale:1},{...at(533,1123),scale:.9}];
// Deliberate curbside furniture, kept clear of stall hosts and arrivals.
export const FESTIVE_LAMP_SITES=[[489,1110],[732,1110],[560,1048],[705,1063],[197,1024],[355,1008],[423,1078],[915,1032],[1095,1019],[438,971],[767,977],[1128,905],[114,921],[258,815],[480,812],[212,796],[495,768],[775,829],[1023,807],[1125,737],[172,656],[394,647],[523,660],[718,664],[594,694],[124,534],[409,499],[822,464],[1112,446],[485,306],[770,304],[150,281],[380,314],[889,287]].map(([x,y])=>at(x,y));
export const FESTIVE_STRING_PAIRS=[[4,5],[7,8]] as const;
// The six main buildings and their hosts carry the game identity themselves.
export const EXHIBIT_SITES:{x:number;y:number}[]=[];
export const PARK_PROPS:ParkObject[]=[];
function prop(texture:string,x:number,y:number,width:number){PARK_PROPS.push({id:texture+'-'+PARK_PROPS.length,texture,...at(x,y),width,kind:'prop',origin:[.5,.97]});}
prop('cart',455,1068,158);prop('cart',437,503,150);prop('cart',1090,796,150);
// Two deliberate rest stops: against the planted curb, away from junctions.
// The narrow gift-house bend and carousel junction stay clear of furniture.
prop('bench',449,647,160);prop('bench',871,235,150);
// Effects and interaction arrivals follow these shared snowman anchors.
PARK_PROPS.push({id:'snowman-entry',texture:'snowman',...SNOWMEN.entry,width:110,kind:'prop',origin:[.5,.97]});
export type Road={points:number[][];width:number};
const road=(p:number[][],width=230):Road=>({points:p.map(([x,y])=>[x*MAP_SCALE,y*MAP_SCALE]),width});
export const ROAD_LINES:Road[]=groundPlan.roads.map(r=>road(r.points,r.width*MAP_SCALE));
export const PLAZAS=groundPlan.plazas.map(p=>({...at(p.x,p.y),rx:p.rx*MAP_SCALE,ry:p.ry*MAP_SCALE}));
// This material survey follows the actual new painting, including its curbs.
// The browser and server read the same compact run-length mask.
export function onParkGround(x:number,y:number){const px=Math.floor(x/WORLD_SIZE*paving.width),py=Math.floor(y/WORLD_SIZE*paving.height);if(px<0||px>=paving.width||py<0||py>=paving.height)return false;const row=paving.rows[py];for(let i=0;i<row.length;i+=2)if(px>=row[i]&&px<row[i+1])return true;return false;}
// One continuous periodic spline is shared by the rail renderer and the train.
// Trace the outer blue-paved corridor, away from the north flower beds.
const railNodes=[[330,86],[620,85],[950,89],[1097,117],[1170,201],[1200,350],[1200,600],[1200,910],[1180,1030],[1100,1110],[930,1148],[625,1150],[335,1150],[180,1121],[83,1054],[56,938],[56,690],[56,440],[58,290],[96,182],[181,116]];
const rail:{x:number;y:number;length:number}[]=[];
for(let i=0;i<railNodes.length;i++)for(let s=0;s<24;s++){const t=s/24,tt=t*t,ttt=tt*t,n=railNodes.length,[a,b,c,d]=[-1,0,1,2].map(k=>railNodes[(i+k+n)%n]);const axis=(j:number)=>.5*(2*b[j]+(-a[j]+c[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*tt+(-a[j]+3*b[j]-3*c[j]+d[j])*ttt)*MAP_SCALE;const p={x:axis(0),y:axis(1),length:0},prev=rail.at(-1);p.length=prev?prev.length+Math.hypot(p.x-prev.x,p.y-prev.y):0;rail.push(p);}
rail.push({...rail[0],length:rail.at(-1)!.length+Math.hypot(rail[0].x-rail.at(-1)!.x,rail[0].y-rail.at(-1)!.y)});
export function trainPoint(t:number){const distance=((t%1+1)%1)*rail.at(-1)!.length;let lo=0,hi=rail.length-1;while(lo+1<hi){const m=(lo+hi)>>1;if(rail[m].length<distance)lo=m;else hi=m;}const a=rail[lo],b=rail[hi],u=(distance-a.length)/(b.length-a.length||1);return{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,angle:Math.atan2(b.y-a.y,b.x-a.x)};}
export const OBSTACLES:Footprint[]=[...PARK_SIGNS.map(p=>({x:p.x,y:p.y,rx:22,ry:15})),...FESTIVE_LAMP_SITES.map(p=>({...p,rx:14,ry:8})),...EXHIBIT_SITES.map(p=>({...p,rx:50,ry:18})),...PARK_BUILDINGS.flatMap(b=>b.footprint?[b.footprint]:[]),STAGE_SHELL,...PARK_PROPS.filter(p=>p.texture==='bench').map(p=>({x:p.x,y:p.y-12,rx:p.width*.42,ry:22})),{x:RIDES.ferris.x,y:RIDES.ferris.y-100,rx:390,ry:85},{x:RIDES.carousel.x,y:RIDES.carousel.y-100,rx:430,ry:110},{...RIDES.lake},...[-74,74].map(dx=>({x:PARK_GATE.x+dx*MAP_SCALE,y:PARK_GATE.y,rx:90,ry:70}))];
