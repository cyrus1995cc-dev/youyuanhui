import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import type {Client} from '@colyseus/core';
import {CarnivalRoom} from '../apps/server/room.ts';
import {LANDMARKS} from '../packages/park.ts';
import {GREETING_RADIUS} from '../packages/greetings.ts';
import {GESTURE_COOLDOWN_MS,WAND_COOLDOWN_MS,greetingGesture,isParkGesture} from '../packages/gestures.ts';

test('park actions use a fixed vocabulary and preserve the old greeting presets',()=>{
  for(const value of ['wave','heart','clap','cheer','wand'])assert.ok(isParkGesture(value));
  for(const value of [null,{},'gift','custom','Wave',' wand ',['clap'],0])assert.equal(isParkGesture(value),false);
  assert.deepEqual(['wave','heart','clap','gift','custom'].map(greetingGesture),['wave','heart','clap','cheer','wave']);
});

function fixture(t:TestContext){
  const room=new CarnivalRoom(),handlers=new Map<string,(client:Client,value:unknown)=>void>();
  Object.assign(room,{
    onMessage:(type:string,handler:(client:Client,value:unknown)=>void)=>handlers.set(type,handler),
    setSimulationInterval:()=>{},
  });
  room.onCreate();
  t.after(()=>room.onDispose());
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const messages:{to:string;kind:string;body:unknown}[]=[];
  function join(sessionId:string){
    const client={sessionId,send:(kind:string,body:unknown)=>{
      if(kind!=='welcome')messages.push({to:sessionId,kind,body});
    }} as unknown as Client;
    room.clients.push(client);
    room.onJoin(client,{}, {id:'000'+sessionId,name:sessionId});
    return {client,player:room.walkers.get(sessionId)!};
  }
  const {client,player}=join('a');
  function observer(id:string){
    const peer=join(id).player;
    peer.x=player.x+10;peer.y=player.y;peer.seen.set(player.id,player.rev);
    return peer;
  }
  const send=(action:unknown)=>handlers.get('gesture')!(client,action);
  return {messages,observer,player,send,tick:(ms:number)=>{now+=ms;},
    emote:()=>handlers.get('emote')!(client,'wave')};
}

test('busy panel users can act, only nearby connected observers who see the sender receive it',t=>{
  const {player,messages,observer,send}=fixture(t);
  player.busy=true;player.seen.set(player.id,player.rev);
  observer('b');
  observer('c').seen.clear();
  observer('d').x=player.x+GREETING_RADIUS+1;
  observer('e').connected=false;
  observer('f').skating=true;
  send({id:'spoof',action:'heart'});send('gift');
  player.skating=true;send('clap');player.skating=false;
  player.connected=false;send('clap');player.connected=true;
  send('heart');
  assert.deepEqual(messages,[{to:'b',kind:'gesture',body:{id:player.id,action:'heart'}}]);
});

test('wand is stage-only with a small movement margin and a separate cooldown from gestures and text',t=>{
  const {player,messages,observer,send,tick,emote}=fixture(t);
  const stage=LANDMARKS.find(p=>p.id==='stage')!;
  player.x=stage.x+750;player.y=stage.y;
  const peer=observer('b');
  send('wand');assert.equal(messages.length,0);
  player.x=stage.x+625;
  send('wand');send('wave');send('heart');emote();emote();
  tick(WAND_COOLDOWN_MS-1);send('wand');
  tick(1);send('wand');
  tick(GESTURE_COOLDOWN_MS-WAND_COOLDOWN_MS-1);send('clap');
  tick(1);send('cheer');
  const actions=messages.filter(m=>m.kind==='gesture').map(m=>m.body);
  assert.deepEqual(actions,['wand','wave','wand','cheer'].map(action=>({id:player.id,action})));
  assert.deepEqual(messages.filter(m=>m.kind==='emote').map(m=>m.to),['a','b']);
  player.x=peer.x=stage.x;tick(WAND_COOLDOWN_MS);send('wand');
  assert.deepEqual(messages.at(-1),{to:'b',kind:'gesture',body:{id:player.id,action:'wand'}});
});
