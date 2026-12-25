// The generated modules share a painterly storybook direction, while measured
// effect anchors follow the new artwork rather than the old sprite geometry.
const modules=new Set(['castle','tree','stage','cart','bench','wayfinding','compass','ferris-wheel','ferris-stand','ferris-cabin','carousel-canopy','carousel-base','carousel-horse','carousel-column',...Array.from({length:6},(_,i)=>`booth-${i}`)]);
export const parkAsset=(key:string)=>key==='cart'?'/assets/remake-v3/cocoa-cart-v3.webp':modules.has(key)?`/assets/remake-v2/${key}.webp`:`/assets/park-v9/${key==='gifts'?'gift-red':key==='snowman'?'actor-snow':key}.webp`;
export const CASTLE_STAR={u:.5,v:.64};
export const CASTLE_WINDOWS=[[.12,.60,18,38],[.19,.60,20,38],[.26,.61,16,35],[.28,.42,12,27],[.31,.42,18,27],[.345,.42,12,27],[.42,.47,24,44],[.5,.43,34,62],[.58,.48,25,44],[.636,.46,12,25],[.662,.47,17,27],[.69,.47,12,25],[.76,.25,12,24],[.76,.43,12,23],[.75,.60,15,32],[.81,.61,21,38],[.88,.61,19,38],[.5,.81,24,39]] as const;
export const CASTLE_LAMPS=[[.27,.58],[.33,.68],[.36,.77],[.43,.67],[.57,.67],[.64,.77],[.66,.68],[.71,.58],[.10,.72],[.19,.72],[.80,.72],[.89,.72],[.245,.85],[.76,.85],[.41,.51],[.46,.53],[.54,.53],[.59,.51],[.50,.29]] as const;
export const CASTLE_FINIALS=[[.31,.18],[.50,.07],[.76,.14]] as const;
export const TREE_STAR={u:.51,v:.075};
export const TREE_ART_RATIO=1360/998;
export const CASTLE_ART_RATIO=814/1500;
