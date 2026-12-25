import {RESIDENT_CAST} from './resident-cast.ts';
import {isActiveResident} from './resident-roster.ts';
import {STORY_BEATS} from './resident-story-data.ts';
import type {ResidentMemory} from './resident-story.ts';
import {SECRET_SPOTS} from './park-secrets.ts';

export const PASSPORT_RESIDENTS=Object.entries(RESIDENT_CAST).filter(([id])=>isActiveResident(id));
// Preserve the existing footprint numbers when adding a new discovery.
export const DISCOVERIES=SECRET_SPOTS.map(({id,title})=>({id,title}));
export type PassportMemory={version:1;met:string[];secrets:string[]};
export const passportKey=(employee:string)=>`jiudun-passport-v1:${encodeURIComponent(employee)}`;
export function parsePassport(raw:string|null):PassportMemory{
 try{const v=JSON.parse(raw||'null');return{version:1,met:[...new Set<string>(Array.isArray(v?.met)?v.met:[])].filter(id=>typeof id==='string'&&Object.hasOwn(RESIDENT_CAST,id)),secrets:[...new Set<string>(Array.isArray(v?.secrets)?v.secrets.map((id:unknown)=>id==='snow-lake'?'skate':id):[])].filter(id=>DISCOVERIES.some(p=>p.id===id))};}catch{return{version:1,met:[],secrets:[]};}
}
export function knownResidents(memory:PassportMemory,story:ResidentMemory){
 const owners=STORY_BEATS.filter(b=>story.read.includes(b.id)).map(b=>b.previousSpeaker??b.npc);
 return PASSPORT_RESIDENTS.filter(([id])=>memory.met.includes(id)||owners.includes(id)).map(([id])=>id);
}
