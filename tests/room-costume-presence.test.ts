import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import type {Client} from '@colyseus/core';
import {CarnivalRoom} from '../apps/server/room.ts';
import {decodeMotion,type Motion} from '../packages/network.ts';
import type {Player} from '../packages/protocol.ts';

function observers(t:TestContext){
  const room=new CarnivalRoom();
  const presence:{players:Player[];remove:string[]}[]=[],motion:Motion[]=[];
  const handlers=new Map<string,(client:Client,value:unknown)=>void>();
  // Run real room handlers and snapshots on demand, with no sockets or timers.
  Object.assign(room,{
    onMessage:(type:string,handler:(client:Client,value:unknown)=>void)=>handlers.set(type,handler),
    setSimulationInterval:()=>{},
  });
  room.onCreate();
  t.after(()=>room.onDispose());
  const observer={sessionId:'a',
    send:(event:string,message:typeof presence[number])=>{if(event==='presence')presence.push(message);},
    sendBytes:(_event:string,bytes:Uint8Array)=>motion.push(decodeMotion(bytes)),
  } as unknown as Client;
  const peer={sessionId:'b',send(){},sendBytes(){}} as unknown as Client;
  for(const client of [observer,peer]){
    room.clients.push(client);
    room.onJoin(client,{costume:0},{id:'000'+client.sessionId,name:client.sessionId});
  }
  const snapshot=()=>room.snapshots(1);
  snapshot();
  assert.equal(presence[0].players[0].id,'2');
  presence.length=motion.length=0;
  return {room,peer,presence,motion,snapshot,change:()=>handlers.get('costume')!(peer,3)};
}

test('changing costume then leaving before the next snapshot still removes the peer',t=>{
  const {room,peer,presence,snapshot,change}=observers(t);
  change();
  room.onLeave(peer);
  snapshot();snapshot();
  assert.deepEqual(presence,[{players:[],remove:['2']}]);
});

test('an outfit refresh sends one full player and resumes movement deltas',t=>{
  const {room,peer,presence,motion,snapshot,change}=observers(t);
  const p=room.walkers.get(peer.sessionId)!;
  change();
  p.x+=10;p.rev++;
  snapshot();
  p.x+=10;p.rev++;
  snapshot();
  assert.equal(presence.length,1);
  assert.equal(presence[0].players[0].costume,3);
  assert.deepEqual(presence[0].remove,[]);
  assert.deepEqual(motion[0].moves,[]);
  assert.deepEqual(motion[1].moves,[['2',Math.round(p.x),Math.round(p.y),false,false]]);
});

test('leaving the view during an outfit refresh sends a removal and re-entry sends the new look',t=>{
  const {room,peer,presence,snapshot,change}=observers(t);
  const p=room.walkers.get(peer.sessionId)!,x=p.x;
  change();
  p.x+=1600;snapshot();
  assert.deepEqual(presence[0],{players:[],remove:['2']});
  p.x=x;
  room.walkers.get('a')!.aoiAt=0;
  snapshot();
  assert.equal(presence[1].players[0].costume,3);
});
