// Street appearances are independent of the dialogue archive. Every
// participant in the four main conversations and their shared follow-ups stays.
export const RESIDENT_ART_GROUPS={
 elves:['elf-0','elf-1','elf-3','elf-5'],
 cookies:['ginger-0','ginger-1','ginger-7','ginger-8'],
 town:['ginger-11','ginger-13','girl-0','girl-2'],
 winter:['girl-3','skater-0','reindeer-1','reindeer-5'],
} as const;
export const RESIDENT_ART_FRAME=160;
export const RESIDENT_ART_PATH='/assets/resident-cast-v2/';
const sizes:Record<string,number>={
 'elf-0':161,'elf-1':153,'elf-3':155,'elf-5':144,'ginger-0':151,'ginger-1':157,
 'ginger-7':152,'ginger-8':154,'ginger-11':147,'ginger-13':154,'girl-0':157,
 'girl-2':157,'girl-3':162,'skater-0':157,'reindeer-1':165,'reindeer-5':151,
};
const art=Object.fromEntries(Object.values(RESIDENT_ART_GROUPS).flat().map(id=>[id,{
 key:'resident-cast-'+id,first:0,size:sizes[id],portrait:RESIDENT_ART_PATH+id+'.webp',
}]));
export const ACTIVE_RESIDENT_IDS=Object.keys(art);
export const isActiveResident=(id:string)=>Object.hasOwn(art,id);
export const residentArt=(id:string)=>isActiveResident(id)?art[id]:undefined;
