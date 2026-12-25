import {after,before,test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';

let api:typeof import('../apps/web/api.ts');
const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
before(async()=>{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('blocked','SecurityError');}});
  api=await import('../apps/web/api.ts');
});
after(()=>{
  if(storage)Object.defineProperty(globalThis,'localStorage',storage);
  else Reflect.deleteProperty(globalThis,'localStorage');
});

function legacyBrowser(t:TestContext){
  const timeout=Object.getOwnPropertyDescriptor(AbortSignal,'timeout')!;
  Reflect.deleteProperty(AbortSignal,'timeout');
  t.after(()=>{Object.defineProperty(AbortSignal,'timeout',timeout);});
}

test('a blocked storage getter leaves the in-memory session usable for login and logout',async t=>{
  assert.equal(api.getToken(),'');
  const auth:(string|null)[]=[];
  t.mock.method(globalThis,'fetch',async(_url:string,init:RequestInit)=>{
    auth.push(new Headers(init.headers).get('Authorization'));
    return Response.json({demo:true});
  });
  api.setToken('test-token');
  assert.equal(api.getToken(),'test-token');
  await api.getEvent();
  api.setToken('');
  await api.getEvent();
  assert.deepEqual(auth,['Bearer test-token',null]);
});

test('an expired page cannot remove the session written by a newer login',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')!;
  let saved:string|null=null;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:()=>saved,setItem:(_key:string,value:string)=>{saved=value;},removeItem:()=>{saved=null;},
  }});
  t.after(()=>Object.defineProperty(globalThis,'localStorage',original));
  api.setToken('older');
  saved='new-login';
  api.setToken('');
  assert.equal(saved,'new-login');
  assert.equal(api.getToken(),'');
  api.setToken('current');
  api.setToken('');
  assert.equal(saved,null);
});

test('admission still reaches the network without AbortSignal.timeout',async t=>{
  legacyBrowser(t);
  const request=t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
    assert.equal(url,'/api/event');
    assert.ok(init.signal instanceof AbortSignal);
    return Response.json({demo:true});
  });
  assert.deepEqual(await api.getEvent(),{demo:true});
  assert.equal(request.mock.callCount(),1);
});

test('the fallback also aborts a stalled response body after the headers',async t=>{
  legacyBrowser(t);
  t.mock.method(globalThis,'fetch',async(_url:string,init:RequestInit)=>{
    assert.equal(init.keepalive,true);
    return new Response(new ReadableStream({
      start(controller){
        init.signal!.addEventListener('abort',()=>controller.error(new DOMException('aborted','AbortError')));
      },
    }));
  });
  await assert.rejects(api.fetchJson('/clock',{keepalive:true},20),{name:'TimeoutError'});
});

test('an empty gateway response retains its status for admission retry',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json(null,{status:503}));
  await assert.rejects(api.api('/event'),{name:'ApiError',status:503});
});
