import test from 'node:test';
import assert from 'node:assert/strict';
import {STAGE_SHOW_DURATION,STAGE_BEAT_MS,stageScore,stageBandFrame,stageHit,stageCamera} from '../packages/stage-performance.ts';
import {renderStageMusic,STAGE_RATE} from '../packages/stage-music.ts';
import {secretSpot,nearbySecret} from '../apps/web/park-secrets.ts';
import {LANDMARKS,WORLD_SPAWN} from '../packages/park.ts';
import {route,walkable} from '../packages/navigation.ts';
import {parsePassport} from '../apps/web/passport.ts';

test('stage arrival follows the map, is reachable and persists as a discovery',()=>{
 const stage=secretSpot('stage')!,landmark=LANDMARKS.find(p=>p.id==='stage')!;
 assert.equal(stage.x,landmark.x);assert.equal(stage.y,landmark.y);assert.ok(walkable(stage.x,stage.y));
 assert.ok(route(WORLD_SPAWN,stage).length);assert.equal(nearbySecret(stage)?.id,'stage');
 for(const x of [1480,1630,1780]){
  assert.ok(walkable(x,3652));
  assert.equal(nearbySecret({x,y:3652})?.id,'stage');
 }
 assert.notEqual(nearbySecret({x:1630,y:3090})?.id,'stage');
 assert.deepEqual(parsePassport(JSON.stringify({secrets:['stage','invalid','stage']})).secrets,['stage']);
});
test('score has bounded intro, three solos, finale and reduced motion',()=>{
 assert.equal(STAGE_SHOW_DURATION,32*STAGE_BEAT_MS);
 assert.equal(stageScore(0).phase,'intro');assert.equal(stageScore(0).envelope,0);
 for(let i=0;i<3;i++){const age=(4+i*8)*STAGE_BEAT_MS;assert.equal(stageScore(age).solo,i);}
 assert.equal(stageScore(28*STAGE_BEAT_MS).phase,'finale');
 for(const age of [-1,STAGE_SHOW_DURATION,STAGE_SHOW_DURATION+1000])assert.equal(stageScore(age).active,false);
 for(let age=0;age<STAGE_SHOW_DURATION;age+=77){
  for(let index=0;index<3;index++){assert.ok([0,1,2,3].includes(stageBandFrame(age,index)));assert.equal(stageBandFrame(age,index,true),1);}
  assert.equal(stageScore(age,true).pulse,.5);
 }
 assert.ok(new Set([2000,2250,2475,2700].map(t=>stageBandFrame(t,0))).size>1);
});
test('click target includes the visible musicians and excludes distant paving',()=>{
 const s={x:500,top:100,bottom:800,width:940};
 for(const point of [{x:500,y:450},{x:400,y:650},{x:600,y:650}])assert.ok(stageHit(point,s));
 for(const point of [{x:500,y:850},{x:1000,y:500},{x:500,y:50}])assert.equal(stageHit(point,s),false);
});
test('original score fills the show, stays finite and has a soft tail',()=>{
 const pcm=renderStageMusic();assert.equal(pcm.length,STAGE_SHOW_DURATION/1000*STAGE_RATE);
 const energy=(a:number,b:number)=>{let sum=0;for(let i=Math.floor(a*STAGE_RATE);i<Math.floor(b*STAGE_RATE);i++)sum+=pcm[i]**2;return Math.sqrt(sum/((b-a)*STAGE_RATE));};
 let peak=0;for(const sample of pcm){assert.ok(Number.isFinite(sample));peak=Math.max(peak,Math.abs(sample));}assert.ok(peak>.2&&peak<.8);
 for(const [a,b]of [[0,1.4],[2,4.5],[5,8],[8.5,10.8],[11.3,12.1]])assert.ok(energy(a,b)>.004);
 assert.ok(energy(12.68,12.8)<.001);assert.equal(pcm[0],0);
});
test('performance framing keeps the full stage and visitor between the phone controls',()=>{
 const stage={x:1000,top:2500,bottom:3200,width:940},position={x:1295,y:3250};
 for(const [width,height]of [[390,844],[360,640],[844,390],[1440,1000]]){
  const camera=stageCamera(width,height,position,stage,{zoom:.65,offset:100});
  const centerX=position.x-camera.offsetX,centerY=position.y-camera.offset;
  const screen=(x:number,y:number)=>({x:width/2+(x-centerX)*camera.zoom,y:height/2+(y-centerY)*camera.zoom});
  assert.ok(screen(stage.x-stage.width/2,stage.top).x>=17);assert.ok(screen(stage.x+stage.width/2,stage.top).x<=width-17);
  assert.ok(screen(stage.x,stage.top).y>30);assert.ok(screen(position.x,position.y).y<height-100);
  assert.ok(camera.zoom>0&&camera.zoom<=.65);
 }
});
