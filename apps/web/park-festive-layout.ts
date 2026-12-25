import {FESTIVE_LAMP_SITES} from '../../packages/park.ts';
export type FestiveLampSite={x:number;y:number;glowX:number;glowY:number};
export const FESTIVE_LAMPS:FestiveLampSite[]=FESTIVE_LAMP_SITES.map(p=>({...p,glowX:p.x-22,glowY:p.y+15}));
