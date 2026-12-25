import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bufferSkate, interpolatedSkate, iceSkaterPose, visitorSkatePose, RINK_ART, ICE_SKATER_COUNT, type SkateSample } from '../apps/web/ice-skating.ts';
import { RIDES } from '../packages/park.ts';
import { nearbyPlayers } from '../packages/presence.ts';

test('both resident lanes and the shared player lane keep blades inside the painted ice',()=>{
 const scale=RINK_ART.width/RINK_ART.displayWidth;
 const check=(p:{x:number;y:number})=>{
  // Screen-art coordinates, including the protruding crystal at (720,500)
  // and the two outer ornaments. Allow room for a skate at full extension.
  const u=750+(p.x-RIDES.lake.x)*scale;
  const v=770*.62+(p.y-RIDES.lake.y)*scale;
  assert.ok(((u-711)/575)**2+((v-421)/145)**2<1,'inner ice');
  assert.ok(v<490,'front crystal and rope');
  assert.ok(u>230&&u<1200,'side pillars');
  assert.ok(p.y>RIDES.lake.y-190,'above the rear bench layer');
 };
 for(let i=0;i<1440;i++){
  const angle=i*Math.PI/720;
  for(let j=0;j<ICE_SKATER_COUNT;j++)check(iceSkaterPose(angle*6900,j));
  for(const sign of [-1,1]){
   const player=visitorSkatePose(angle,sign,i*33);
   check(player);
   assert.ok(770*.62+(player.y+44-RIDES.lake.y)*scale<500,'player nameplate clears the crystal');
  }
 }
});

test('a remote skater crosses the angle seam and changes heading with the rendered movement',()=>{
 const samples:SkateSample[]=[];
 bufferSkate(samples,{angle:3.10,direction:1,at:100});
 bufferSkate(samples,{angle:-3.08,direction:1,at:200});
 bufferSkate(samples,{angle:3.04,direction:-1,at:300});
 const across=interpolatedSkate(samples,300);
 assert.ok(across.angle>Math.PI&&across.angle<3.18);
 assert.equal(across.direction,1);
 const reversal=interpolatedSkate(samples,400);
 assert.equal(reversal.direction,-1);
 assert.ok(reversal.angle< -3.08);
 bufferSkate(samples,{angle:1,direction:1,at:1200});
 assert.equal(interpolatedSkate(samples,1200).angle,1,'Do not animate someone along an old path after a long delay');
});

test('two skaters remain in each other’s presence during brief camera clipping',()=>{
 const self={id:'1',x:0,y:0,skating:true},peer={id:'2',x:700,y:0,skating:true};
 const view={x:-250,y:-450,width:500,height:900};
 assert.deepEqual(nearbyPlayers(self,[peer],[],view),[peer]);
 assert.deepEqual(nearbyPlayers({...self,skating:false},[peer],[],view),[]);
});
