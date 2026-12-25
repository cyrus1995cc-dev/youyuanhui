import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ACTIVE_RESIDENT_IDS,isActiveResident} from '../apps/web/resident-roster.ts';
import {STORY_ARCS,STORY_BEATS} from '../apps/web/resident-story-data.ts';
import {advanceResidentStory,emptyResidentMemory,parseResidentMemory,residentBeats,storyPlan} from '../apps/web/resident-story.ts';
import {knownResidents,parsePassport,PASSPORT_RESIDENTS} from '../apps/web/passport.ts';

test('every main conversation and the shared ending can play from a clean save with just the live cast',()=>{
 const arcs=Object.entries(STORY_ARCS);
 for(let variant=0;variant<2**arcs.length;variant++){
  let memory=emptyResidentMemory();
  for(let i=0;i<STORY_BEATS.length;i++){
   const before=memory;
   for(const npc of ACTIVE_RESIDENT_IDS)for(const beat of residentBeats(npc,memory)){
    memory=advanceResidentStory(memory,{type:'read',id:beat.id});
    if(beat.choices){
     const branch=arcs.findIndex(([arc])=>arc===beat.arc);
     const choice=beat.choices[(variant>>branch)&1];
     memory=advanceResidentStory(memory,{type:'choose',id:beat.id,choice:choice.id});
    }
   }
   if(before===memory)break;
  }
  for(const [arc,info] of arcs){
   assert.ok(memory.read.includes(info.ending),`${arc} cannot finish with the current resident roster`);
   const beat=STORY_BEATS.find(b=>b.id===info.ending)!;
   assert.ok(storyPlan(beat.arc,memory));
  }
  assert.ok(memory.read.includes('encore'),'the four plans unlock the shared ending');
  const reopened=parseResidentMemory(JSON.stringify(memory));
  assert.deepEqual(new Set(reopened.read),new Set(memory.read),'all read facts survive reopening');
  assert.deepEqual(reopened.choices,memory.choices,'all choices survive reopening');
 }
});

test('old paper-tray progress is still valid after the change of speaker',()=>{
 const saved=parseResidentMemory(JSON.stringify({version:1,read:['cookies-cookie','cookies-neat','cookies-ribbon','cookies-choice','cookies-plan'],choices:{'cookies-choice':'blind'}}));
 assert.equal(saved.choices['cookies-choice'],'blind');
 assert.ok(saved.read.includes('cookies-plan'));
 const passport=parsePassport(JSON.stringify({met:['elf-4','ginger-1'],secrets:[]}));
 assert.ok(passport.met.includes('elf-4'),'archived meetings stay in storage');
 assert.ok(PASSPORT_RESIDENTS.every(([id])=>isActiveResident(id)));
 const known=knownResidents(passport,saved);
 assert.ok(known.every(isActiveResident));
 assert.ok(!known.includes('ginger-11'),'old meetings with Mint do not mark Frosting as met');
});
