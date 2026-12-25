import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {Client} from '@colyseus/sdk';
import {decodeMotion} from '../packages/network.ts';
import {GAMES} from '../packages/protocol.ts';
import {gameRulesVersion,memoryDeck} from '../packages/rules.ts';
import {questArrival} from '../packages/park.ts';
import {planWalk} from '../apps/web/park-navigation.ts';

// Run with node --import tsx. All players, stock and awards live in a fresh
// local process. No production URLs, secrets, persistent database or UI hacks.
const count=Number(process.env.REWARD_CLIENTS||350),host='127.0.0.1';
assert.ok(Number.isInteger(count)&&count>0&&count<=450);
async function freePort(){
  const server=createServer().listen(0,host);await once(server,'listening');
  const {port}=server.address();await new Promise(done=>server.close(done));return port;
}
const port=await freePort(),roomPort=await freePort(),key='isolated-rewards-only';
const env={...process.env,HOST:host,PORT:String(port),REALTIME_PORT:String(roomPort),NODE_ENV:'test',DATABASE_URL:':memory:',ADMIN_KEY:key};
const backend=spawn(process.execPath,['--import','tsx','apps/server/index.ts'],{env,windowsHide:true,stdio:['ignore','ignore','pipe']});
let log='',requests=0,closed=false,drops=0,errors=0;
backend.stderr.on('data',chunk=>{log=(log+chunk).slice(-1200);});
const api='http://'+host+':'+port+'/api/',durations=new Map(),at=performance.now();
const players=[],paths=new Map(),game=GAMES.find(g=>g.id==='memory'),target=questArrival(game);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const p95=times=>Math.ceil(times.sort((a,b)=>a-b)[Math.ceil(.95*times.length)-1]);
async function call(path,body,token){
  const start=performance.now();
  const auth=token==='admin'?{'x-admin-key':key}:token?{Authorization:'Bearer '+token}:{};
  const res=await fetch(api+path,{method:body?'POST':'GET',headers:{...auth,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  const data=await res.json();requests++;
  if(!res.ok){errors++;throw new Error(path+' '+res.status+' '+data.error);}
  const label=path.startsWith('challenges/')?path.split('/').at(-1):path;
  if(!durations.has(label))durations.set(label,[]);
  durations.get(label).push(performance.now()-start);return data;
}
const admin=(path,body)=>call('admin/'+path,body,'admin');
const batch=async(list,work,size=30)=>{
  for(let i=0;i<list.length;i+=size)await Promise.all(list.slice(i,i+size).map(work));
};
const report=(stage,extra={})=>console.log(JSON.stringify({stage,seconds:+((performance.now()-at)/1000).toFixed(1),requests,errors,drops,...extra}));
try{
  let ready;
  for(let i=0;i<120&&backend.exitCode===null;i++){
    ready=await fetch(api+'health').then(r=>r.json()).catch(()=>null);
    if(ready)break;await delay(130);
  }
  assert.ok(ready?.demo&&ready?.storage.includes('PGlite'),log);
  const initial=await call('event');
  await admin('gifts',{gifts:initial.gifts.map((g,i)=>({...g,total:i?0:count})),paused:false});
  await batch(Array.from({length:count},(_,i)=>i),async i=>{
    const {invite}=await admin('invite',{name:'合作测试'+i});
    const {token}=await call('login',{invite});
    const room=await new Client('ws://'+host+':'+roomPort).joinOrCreate('carnival',{token});
    const p={room,token,position:null,path:null,done:false};
    players.push(p);
    room.onDrop(()=>{if(!closed)drops++;});room.onLeave(()=>{if(!closed)drops++;});
    room.onError(()=>errors++);
    room.onMessage('*',()=>{});
    room.onMessage('positions',bytes=>{
      const {self}=decodeMotion(bytes);p.position=self;
      if(p.done)return;
      if(!p.path){
        const key=self.x+','+self.y;
        if(!paths.has(key))paths.set(key,planWalk(self,target)?.path);
        p.path=[...(paths.get(key)||[])];
      }
      if(distance(self,target)<35){
        p.done=true;room.send('move',{dx:0,dy:0});return;
      }
      while(p.path.length>1&&distance(self,p.path[0])<32)p.path.shift();
      const goal=p.path[0]||target;
      room.send('move',{dx:goal.x-self.x,dy:goal.y-self.y});
    });
    room.send('resync');
  });
  for(let i=0;i<300&&!players.every(p=>p.done);i++)await delay(100);
  report('at stall',{arrived:players.filter(p=>p.done).length});
  assert.ok(players.every(p=>p.done),JSON.stringify(players.filter(p=>!p.done).slice(0,2).map(p=>[p.position,p.path])));
  for(const p of players)p.room.send('busy',true);
  for(let n=1;n<=5;n++){
    await batch(players,async p=>{
      const round=await call('challenges/start',{game:game.id,practice:false,rulesVersion:gameRulesVersion(game.id),resumable:true},p.token);
      await call('challenges/'+round.id+'/clock',{action:'begin'},p.token);
      p.round=round;
    });
    await delay(6750);
    await batch(players,async p=>{
      const {id,seed}=p.round;
      const actions=memoryDeck(seed).map((pair,value)=>({pair,value})).sort((a,b)=>a.pair-b.pair)
        .map(({value},i)=>({type:'flip',value,t:500+i*400}));
      const result=await call('challenges/'+id+'/finish',{actions},p.token);
      assert.equal(result.passed,true);
      const [profile]=await Promise.all([call('me',undefined,p.token),call('event')]);
      p.pieces=profile.pieces.length;
    });
    report('round '+n,{complete:players.filter(p=>p.pieces===4).length});
  }
  assert.ok(players.every(p=>p.pieces===4));
  await batch(players,async p=>{
    const draw=await call('gifts/compose',{},p.token);
    p.code=draw.redemption.code;
    await call('event');
  });
  assert.equal(new Set(players.map(p=>p.code)).size,count);
  await batch(players,async p=>{
    const res=await admin('redeem',{code:p.code});assert.equal(res.alreadyRedeemed,false);
  });
  const repeat=await admin('redeem',{code:players[0].code});
  assert.equal(repeat.alreadyRedeemed,true);
  const {event,people}=await admin('summary');
  assert.equal(event.redeemed,count);assert.equal(event.drawn,count);assert.equal(people.length,count);
  assert.equal(event.gifts.reduce((a,g)=>a+g.remaining,0),0);
  report('redeemed',{players:count,totalRounds:count*5,drawn:event.drawn,redeemed:event.redeemed,duplicateRejected:repeat.alreadyRedeemed,
    p95Ms:Object.fromEntries([...durations].map(([k,t])=>[k,p95(t)]))});
  assert.equal(errors+drops,0);
}finally{
  closed=true;await Promise.allSettled(players.map(p=>p.room.leave()));backend.kill();
}
