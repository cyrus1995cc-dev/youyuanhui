import {KIOSK_SITES,EXHIBIT_SITES} from '../../packages/park.ts';
import type {Facing} from '../../packages/locomotion.ts';
import type {ResidentPurpose} from './resident-purpose.ts';

export const PARK_LIFE_ASSET='/assets/park-life-v14/';
export const STALL_EXHIBITS=EXHIBIT_SITES.map((site,index)=>({
 id:['catch','spot','memory','runner','pack','snow'][index],
 ...site,
 size:[184,168,164,180,172,180][index],
 rx:58,ry:18,near:KIOSK_SITES[index].npc,
}));
export function exhibitFrame(elapsed:number,reduced=false){
 if(reduced)return 0;
 const step=Math.floor(Math.max(0,elapsed)%6400/400);
 return [0,0,1,2,3,3,2,1,0,0,0,0,0,0,0,0][step];
}

export type ResidentLifePose={key:string;frame:number;flip:boolean};
export function residentLifePose(kind:string,purpose:ResidentPurpose['kind']|undefined,facing:Facing,elapsed:number,reduced=false):ResidentLifePose|null{
 if(reduced||elapsed<350)return null;
 const side=facing==='left'||facing==='right',t=elapsed-350;
 let key='',sequence:number[]=[],step=300;
 if(kind==='elf'&&purpose==='friend'&&side){key='elf-wave';sequence=[0,1,2,1,2,3,0];}
 if(kind==='girl'&&purpose==='cocoa'&&facing==='front'){key='girl-cocoa';sequence=[0,0,1,1,2,2,1,3,3];step=400;}
 if(kind==='ginger'&&purpose==='music'&&side){key='ginger-clap';sequence=[0,1,2,1,2,1,2,3,3];}
 if(kind==='reindeer'&&purpose==='view'&&side){key='reindeer-watch';sequence=[0,1,1,2,2,2,3,3,0];step=380;}
 const i=Math.floor(t/step);
 return key&&i<sequence.length?{key,frame:sequence[i],flip:facing==='left'}:null;
}
