import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ARRIVAL_POINTS,arrivalPoint} from '../apps/server/arrival.ts';
import {WORLD_SPAWN,RIDES} from '../packages/park.ts';
import {walkable,route} from '../packages/navigation.ts';
import {nearbyPlayers,NEARBY_PLAYER_LIMIT} from '../packages/presence.ts';
import {residentHomes} from '../apps/web/resident-distribution.ts';
import {ACTIVE_RESIDENT_IDS} from '../apps/web/resident-roster.ts';
import {residentGround,residentTransitSegment} from '../apps/web/residents.ts';
import {storyMusicPurpose,MUSIC_PREP_SPOTS} from '../apps/web/resident-story-world-plan.ts';
import {residentRoamPlan} from '../apps/web/resident-roaming.ts';
import {parkProgramLights} from '../packages/park-program.ts';

test('300 arrivals spread over safe, connected landing points at the current gate',()=>{
 assert.deepEqual(arrivalPoint([]),WORLD_SPAWN);
 assert.ok(ARRIVAL_POINTS.length>=12);
 const players:{x:number;y:number}[]=[];
 for(let i=0;i<300;i++)players.push(arrivalPoint(players));
 const counts=new Map<string,number>();
 for(const p of players){assert.ok(walkable(p.x,p.y));const key=p.x+','+p.y;counts.set(key,(counts.get(key)||0)+1);}
 assert.equal(counts.size,ARRIVAL_POINTS.length);assert.ok(Math.max(...counts.values())<30);
 for(const p of ARRIVAL_POINTS){
  assert.ok(Math.hypot(p.x-WORLD_SPAWN.x,p.y-WORLD_SPAWN.y)<=301);
  assert.ok([[0,0],[28,0],[-28,0],[0,28],[0,-28]].every(([x,y])=>walkable(p.x+x,p.y+y)));
  assert.ok(route(p,WORLD_SPAWN).length);
 }
 const crowd=players.map((p,i)=>({...p,id:String(i+2)}));
 assert.ok(nearbyPlayers({id:'self',...WORLD_SPAWN},crowd,[]).length<=NEARBY_PLAYER_LIMIT);
});

test('both rehearsal branches are reachable from the actual new resident home',()=>{
 const homes=residentHomes(ACTIVE_RESIDENT_IDS),from=homes.get('ginger-13')!;
 const people=[...homes].filter(([id])=>id!=='ginger-13').map(([id,p])=>({id,...p,home:p}));
 for(const branch of ['count','solo'] as const){
  const plans={music:branch,photo:null,cookies:null};
  const goal=storyMusicPurpose(plans,'ginger-13',from,0,people);
  assert.ok(goal);assert.ok(residentGround(goal));
  assert.equal(storyMusicPurpose(plans,'ginger-13',from,2,people),null);
  assert.equal(storyMusicPurpose(plans,'ginger-13',from,0,[{id:'reserved',...MUSIC_PREP_SPOTS[branch]}]),null);
  const path=residentRoamPlan(from,from,0,0,[],goal,people);assert.ok(path.length);
  let previous=from;for(const point of path){assert.ok(residentTransitSegment(previous,point));previous=point;}
  assert.ok(Math.hypot(previous.x-goal.x,previous.y-goal.y)<85,JSON.stringify({branch,previous,goal}));
  assert.ok(Math.hypot(goal.x-RIDES.stage.x,goal.y-RIDES.stage.y)<400);
 }
});

test('reduced-motion show retains its bounded fireworks cue and steady facade',()=>{
 assert.equal(parkProgramLights(0,true).envelope,1);
 assert.equal(parkProgramLights(4999,true).fireworks,-1);
 assert.equal(parkProgramLights(9000,true).fireworks,4000);
 assert.equal(parkProgramLights(29500,true).fireworks,-1);
});
