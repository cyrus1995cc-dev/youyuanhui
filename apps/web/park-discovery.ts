import { GAMES, GIFT_HOUSE_TITLE, type GameInfo } from '../../packages/protocol.ts';
import { LANDMARKS, PARK_SIGNS, RIDES, questArrival, at } from '../../packages/park.ts';
import { planWalk } from './park-navigation.ts';
import {PARK_BUILDINGS} from '../../packages/park.ts';
import {TREE_STAR,TREE_ART_RATIO} from './park-architecture-art.ts';
import {FERRIS_ZONE_RADIUS} from './photo-composition.ts';

export const ATTRACTIONS = [
  {id:'ferris',title:'星空摩天轮',action:'点亮摩天轮',hint:'灯光秀进行中',message:'星愿灯已亮起，愿下一站遇见好运。'},
  {id:'carousel',title:'梦幻旋转木马',action:'唤醒冬梦灯',hint:'送木马一圈暖暖的灯光',message:'木马的冬梦灯亮了，慢慢逛，也很好。'},
  {id:'tree',title:'九吨心愿圣诞树',action:'许一个双旦心愿',hint:'把心愿交给树顶的星星',message:'心愿已点亮，愿你的双旦有惊喜。'},
].map(item=>({...item,...LANDMARKS.find(p=>p.id===item.id)!,radius:item.id==='ferris'?FERRIS_ZONE_RADIUS:230}));
export type Attraction=typeof ATTRACTIONS[number];
export function nearbyAttraction(point:{x:number;y:number}){return ATTRACTIONS.find(p=>Math.hypot(p.x-point.x,p.y-point.y)<=p.radius)||null;}
export const ATTRACTION_LIGHT_MS=10000;
// Match the visible structures rather than a rectangle of transparent sky.
// These hit shapes are client input only; all walking uses existing arrivals.
export function attractionAt(point:{x:number;y:number}):Attraction|null{
  const ferris=RIDES.ferris,carousel=RIDES.carousel;
  const inside=(x:number,y:number,rx:number,ry:number)=>((point.x-x)/rx)**2+((point.y-y)/ry)**2<=1;
  let id='';
  if(inside(ferris.x,ferris.y-600*ferris.scale,440*ferris.scale,455*ferris.scale)||inside(ferris.x,ferris.y-110,220,130))id='ferris';
  else if(inside(carousel.x,carousel.y-300,360,310)||inside(carousel.x,carousel.y-60,340,110))id='carousel';
  else{
    const tree=PARK_BUILDINGS.find(p=>p.id==='tree')!,height=tree.width*TREE_ART_RATIO,top=tree.y-height*tree.origin![1];
    if(inside(tree.x+(TREE_STAR.u-.5)*tree.width,top+height*TREE_STAR.v,52,52)||inside(tree.x,top+height*.56,Math.max(45,(point.y-top)*.45),height*.38))id='tree';
  }
  return ATTRACTIONS.find(p=>p.id===id)||null;
}

// Solid posts use the shared layout/collision coordinates. Inlaid guides add
// no collision geometry, and each direction starts on the actual road crossing.
export const PARK_JUNCTIONS = [
  {...PARK_SIGNS[1],id:'entrance',title:'迎宾街路口',posted:true,anchor:at(580,1105),games:['catch','pack','snow'],scenic:['carousel']},
  {...PARK_SIGNS[0],id:'plaza',title:'心愿广场路口',posted:true,anchor:at(730,705),games:['catch','memory','runner'],scenic:['tree','ferris']},
  {id:'north',title:'城堡北街路口',...at(635,340),posted:false,anchor:at(635,340),games:['memory','spot'],scenic:['tree','ferris']},
  {id:'west',title:'西侧花园路口',...at(507,807),posted:false,anchor:at(507,807),games:['pack','memory','catch'],scenic:['ferris']},
  {id:'east',title:'东侧雪湖路口',...at(1120,630),posted:false,anchor:at(1120,630),games:['runner','spot','snow'],scenic:['carousel']},
];
export type ParkJunction=typeof PARK_JUNCTIONS[number];
export type GuideDestination={id:string;title:string;subtitle:string;x:number;y:number;game?:GameInfo};
export function signDestinationLabel(destination:GuideDestination){
  return destination.game?.title??destination.title;
}
export function junctionDestinations(junction:ParkJunction):GuideDestination[]{
  return [
    ...junction.games.map(id=>GAMES.find(g=>g.id===id)!).filter(Boolean).map(game=>({id:game.id,title:game.id==='catch'?GIFT_HOUSE_TITLE:game.title,subtitle:'小游戏 · 通关随机掉落拼图碎片',...questArrival(game),game})),
    ...junction.scenic.map(id=>LANDMARKS.find(p=>p.id===id)!).filter(Boolean).map(p=>({...p,subtitle:'景点 · 顺路逛逛'})),
  ];
}
export function directionTo(from:{x:number;y:number},to:{x:number;y:number}){
  const plan=planWalk(from,to);
  if(!plan)return{arrow:'·',text:'暂时无法到达',reachable:false};
  // Read the next short stretch of the actual route. Skipping close waypoints
  // used to jump across an initial bend and point toward a later road instead.
  let previous=from,ahead=from,remaining=96;
  for(const point of plan.path){
    const length=Math.hypot(point.x-previous.x,point.y-previous.y);
    if(length<.01)continue;
    const step=Math.min(remaining,length);
    ahead={x:previous.x+(point.x-previous.x)*step/length,y:previous.y+(point.y-previous.y)*step/length};
    remaining-=step;if(remaining<=0)break;previous=point;
  }
  if(96-remaining<=65)return{arrow:'·',text:'就在附近',reachable:true};
  const dx=ahead.x-from.x,dy=ahead.y-from.y;
  if(Math.abs(dx)>Math.abs(dy)*1.3)return{arrow:dx>0?'→':'←',text:dx>0?'先向右走':'先向左走',reachable:true};
  if(Math.abs(dy)>Math.abs(dx)*1.3)return{arrow:dy>0?'↓':'↑',text:dy>0?'先向下走':'先向上走',reachable:true};
  return{arrow:dy>0?(dx>0?'↘':'↙'):(dx>0?'↗':'↖'),text:dy>0?(dx>0?'先向右下走':'先向左下走'):(dx>0?'先向右上走':'先向左上走'),reachable:true};
}
