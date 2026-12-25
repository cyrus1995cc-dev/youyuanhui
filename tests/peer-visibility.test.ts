import assert from 'node:assert/strict';
import test from 'node:test';
import { nearbyPlayers } from '../packages/presence.ts';
import { arrivalPoint } from '../apps/server/arrival.ts';

test('stationary walking peers stay selected when approached or overlapped', () => {
  const peers = [{ id: '2', x: 0, y: 0 }, { id: '3', x: 8, y: 0 }];
  const view = { x: -250, y: -350, width: 500, height: 700 };
  for (const x of [176, 44, 0, -44, -176]) {
    const visible = nearbyPlayers({ id: '1', x, y: 0 }, peers, ['2', '3'], view);
    assert.deepEqual(visible.map(p => p.id).sort(), ['2', '3']);
  }
});

test('overlapping peers still obey the mobile and desktop display budgets', () => {
  const peers = Array.from({ length: 50 }, (_, i) => ({ id: String(i + 2), x: 0, y: 0 }));
  const self = { id: '1', x: 0, y: 0 };
  assert.equal(nearbyPlayers(self, peers, []).length, 39);
  assert.equal(nearbyPlayers(self, peers, [], { x: -250, y: -350, width: 500, height: 700 }).length, 31);
});

test('a crowded opening shows distinct positions and keeps the same stationary peers',()=>{
  const arrivals:{id:string;x:number;y:number}[]=[];
  for(let i=0;i<350;i++)arrivals.push({...arrivalPoint(arrivals),id:String(i+1)});
  const self=arrivals[0];
  for(const [width,height,limit] of [[642,1256,39],[500,1000,31]]){
    const view={x:self.x-width/2,y:self.y-height/2,width,height};
    const visible=nearbyPlayers(self,arrivals,[],view);
    assert.equal(visible.length,limit);
    assert.equal(new Set(visible.map(p=>p.x+','+p.y)).size,limit);
    const ids=visible.map(p=>p.id);
    const next=nearbyPlayers(self,arrivals,ids,view);
    assert.deepEqual(new Set(next.map(p=>p.id)),new Set(ids));
    const crossing=arrivals.map(p=>p.id===ids[1]?{...p,x:visible[0].x,y:visible[0].y}:p);
    const during=nearbyPlayers(self,crossing,ids,view);
    assert.ok(during.some(p=>p.id===ids[0])&&during.some(p=>p.id===ids[1]));
  }
});
