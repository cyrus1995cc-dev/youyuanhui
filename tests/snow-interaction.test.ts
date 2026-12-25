import test from 'node:test';
import assert from 'node:assert/strict';
import {SNOWMEN,PARK_PROPS,FESTIVE_LAMP_SITES,WORLD_SPAWN} from '../packages/park.ts';
import {secretSpot,nearbySecret} from '../apps/web/park-secrets.ts';
import {walkable,route} from '../packages/navigation.ts';

test('the entrance greeting is reachable beside the intact snowman',()=>{
  const id='snow-entry',snow=SNOWMEN.entry,arrival=secretSpot(id)!;
  assert.ok(walkable(arrival.x,arrival.y));assert.equal(nearbySecret(arrival)?.id,id);
  assert.ok(snow.x-arrival.x>=100,'visitor stands beside the full 110px snowman');
  for(const from of [WORLD_SPAWN,{x:snow.x,y:snow.y+30}]){
   const path=route(from,arrival);assert.ok(path.length);assert.equal(path.at(-1)!.x,arrival.x);assert.equal(path.at(-1)!.y,arrival.y);
  }
});

test('foreground lamp poles stay outside the remaining snowman silhouette',()=>{
 for(const snow of Object.values(SNOWMEN))for(const lamp of FESTIVE_LAMP_SITES){
  if(lamp.y>snow.y&&lamp.y-snow.y<300)assert.ok(Math.abs(lamp.x-snow.x)>55+18,'lamp pole obscures a snowman');
 }
});

test('skating replaces the duplicate snowman with a reachable rink entrance',()=>{
 assert.equal(PARK_PROPS.filter(p=>p.texture==='snowman').length,1);
 const entry=secretSpot('skate')!;
 assert.ok(walkable(entry.x,entry.y));
 assert.equal(nearbySecret(entry)?.id,'skate');
 const end=route(WORLD_SPAWN,entry).at(-1);assert.deepEqual([end?.x,end?.y],[entry.x,entry.y]);
});
