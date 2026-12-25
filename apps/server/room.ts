import { Room, type Client } from '@colyseus/core';
import { WORLD_BOUNDS, WALK_SPEED, gameInfo, type GameId, type Player } from '../../packages/protocol.ts';
import type { CarnivalService } from './service.ts';
import {LANDMARKS,PARK_RAIL_STATION,RIDES} from '../../packages/park.ts';
import { recoverWalkPoint, walkable, walkingSnapshot, walkStep } from '../../packages/navigation.ts';
import { encodeMotion } from '../../packages/network.ts';
import { boundedViewport, nearbyPlayers, type ParkViewport } from '../../packages/presence.ts';
import { arrivalPoint } from './arrival.ts';
import {greetingText,GREETING_COOLDOWN_MS,GREETING_RADIUS} from '../../packages/greetings.ts';
import {GESTURE_COOLDOWN_MS,WAND_COOLDOWN_MS,isParkGesture} from '../../packages/gestures.ts';
import {defaultCostume,validCostume} from '../../packages/costumes.ts';

type Walker = Player & { employee: string; dx: number; dy: number; seen: Map<string, number>; emoteAt: number; gestureAt?:number; wandAt?:number; connected: boolean; inputAt: number; visibleIds: string[]; aoiAt: number; viewport?: ParkViewport; viewportAt?: number; programClockAt?:number;stationAt?:number;skateAngle:number;skateDirection:1|-1;skateEntry?:{x:number;y:number} };
// Match the show's audience point, allowing 250 ms of walking between updates.
const stage=LANDMARKS.find(p=>p.id==='stage')!;
const WAND_RADIUS=600+WALK_SPEED*.25;
let service: CarnivalService;
// Keep membership until the next snapshot can send either the full outfit
// or a removal. Revisions start at one and only increase.
const NEEDS_FULL_PLAYER = -1;
const rooms = new Set<CarnivalRoom>();
export function configureRoom(value: CarnivalService) { service = value; }
export function revokeEmployeeSeats(employee:string,exceptSession?:string){
  // A dropped seat is absent from clients while its reconnect window is open.
  // Retire it too, even if the new HTTP session hasn't joined a room yet.
  for(const room of rooms)for(const [sessionId,p] of room.walkers){
    if(p.employee!==employee||sessionId===exceptSession)continue;
    room.walkers.delete(sessionId);room.byId.delete(p.id);
    room.clients.get(sessionId)?.leave(4001,'账号已在另一台设备进入');
  }
}
export function nearNpc(employee: string, game: GameId) { const npc = gameInfo(game); for (const room of rooms) for (const p of room.walkers.values()) if (p.employee === employee && p.connected && Math.hypot(p.x - npc.x, p.y - npc.y) <= 190) return true; return false; }

// Only an AOI-filtered snapshot is sent to each connection. This deliberately
// avoids putting all 350 avatars into a shared, globally broadcast schema.
export class CarnivalRoom extends Room {
  maxClients = 650;
  autoDispose = false;
  walkers = new Map<string, Walker>();
  byId = new Map<string, Walker>();
  nextId = 1;
  onCreate() {
    rooms.add(this);
    this.onMessage('resync', client => { const p=this.walkers.get(client.sessionId);if(p){p.seen.clear();p.aoiAt=0;client.send('welcome',{self:p.id,viewport:true,crowd:false,stationVisit:true,costume:p.costume,serverNow:Date.now()});} });
    this.onMessage('program-clock',(client,sentAt)=>{const p=this.walkers.get(client.sessionId),now=Date.now();if(!p?.connected||typeof sentAt!=='number'||!Number.isFinite(sentAt)||sentAt<0||now-(p.programClockAt||0)<2000)return;p.programClockAt=now;client.send('program-clock',{serverNow:now,sentAt});});
    this.onMessage('costume',(client,value)=>{
      const p=this.walkers.get(client.sessionId);
      if(!p||!validCostume(value)||p.costume===value)return;
      p.costume=value;p.rev++;
      for(const other of this.walkers.values())if(other.seen.has(p.id))other.seen.set(p.id,NEEDS_FULL_PLAYER);
    });
    this.onMessage('viewport', (client, value) => { const p = this.walkers.get(client.sessionId); if (!p || Date.now() - (p.viewportAt || 0) < 300) return; const viewport = boundedViewport(p, value); if (viewport) { const old = p.viewport;p.viewport = viewport; p.viewportAt = Date.now(); if (!old || Math.abs(old.x - viewport.x) > 180 || Math.abs(old.y - viewport.y) > 180 || Math.abs(old.width - viewport.width) > 100 || Math.abs(old.height - viewport.height) > 100) p.aoiAt = 0; } });
    this.onMessage('ping', (client, value) => { if (typeof value === 'number' && Number.isFinite(value)) client.send('pong', value); });
    this.onMessage('move', (client, data) => { const p = this.walkers.get(client.sessionId); if (!p || !data || !Number.isFinite(data.dx) || !Number.isFinite(data.dy)) return; const size = Math.max(1, Math.hypot(data.dx, data.dy)); p.dx = data.dx / size; p.dy = data.dy / size; p.inputAt = Date.now(); });
    this.onMessage('skate', (client, value) => {
      const p = this.walkers.get(client.sessionId), active=value?.active===true;
      if (!p?.connected) return;
      if (active) {
        const lake=RIDES.lake;
        if (!Number.isFinite(value.x)||!Number.isFinite(value.y)||!Number.isFinite(value.angle)||!Number.isFinite(value.direction)||Math.hypot(p.x-lake.x,p.y-lake.y)>900||Math.hypot(value.x-lake.x,value.y-lake.y)>900) return;
        const wasSkating=p.skating===true;
        if(!wasSkating)p.skateEntry={x:p.x,y:p.y};
        p.skating=true;p.x=Math.round(value.x*10)/10;p.y=Math.round(value.y*10)/10;p.skateAngle=value.angle;p.skateDirection=value.direction<0?-1:1;p.dx=p.dy=0;p.inputAt=Date.now();p.rev++;
        if(!wasSkating)p.aoiAt=0;
      } else {
        if(!p.skating)return;
        if(Number.isFinite(value?.x)&&Number.isFinite(value?.y)){p.x=Math.max(WORLD_BOUNDS.left,Math.min(WORLD_BOUNDS.right,Number(value.x)));p.y=Math.max(WORLD_BOUNDS.top,Math.min(WORLD_BOUNDS.bottom,Number(value.y)));}
        p.skating=false;p.skateEntry=undefined;p.dx=p.dy=0;p.inputAt=Date.now();p.rev++;
      }
      const state={id:p.id,active:p.skating===true,angle:p.skateAngle,direction:p.skateDirection};
      for(const other of this.clients){const q=this.walkers.get(other.sessionId);if(q?.connected&&(q.id===p.id||q.seen.has(p.id)))other.send('skate-state',state);}
    });
    this.onMessage('visit-station',client=>{
      const p=this.walkers.get(client.sessionId),now=Date.now(),target=PARK_RAIL_STATION.arrival;
      if(!p?.connected||p.busy||now-(p.stationAt||0)<3000||!walkable(target.x,target.y))return;
      p.stationAt=now;p.x=target.x;p.y=target.y;p.dx=p.dy=0;p.rev++;p.aoiAt=0;
      client.send('station-arrival',target);
    });
    this.onMessage('busy', (client, value) => { const p = this.walkers.get(client.sessionId); if (p) { p.busy = value === true; p.rev++; } });
    this.onMessage('gesture',(client,action)=>{
      const p=this.walkers.get(client.sessionId);
      // The action panel may still have marked the sender busy.
      if(!p?.connected||p.skating||!isParkGesture(action))return;
      const now=Date.now();
      if(action==='wand'){
        if(p.wandAt!==undefined&&now-p.wandAt<WAND_COOLDOWN_MS)return;
        if(Math.hypot(p.x-stage.x,p.y-stage.y)>WAND_RADIUS)return;
        p.wandAt=now;
      }else{
        if(p.gestureAt!==undefined&&now-p.gestureAt<GESTURE_COOLDOWN_MS)return;
        p.gestureAt=now;
      }
      const message={id:p.id,action};
      for(const other of this.clients){
        const q=this.walkers.get(other.sessionId);
        if(!q?.connected||q===p||q.skating||!q.seen.has(p.id))continue;
        if(Math.hypot(q.x-p.x,q.y-p.y)<GREETING_RADIUS)other.send('gesture',message);
      }
    });
    this.onMessage('emote', (client, value) => {const p=this.walkers.get(client.sessionId);if(!p?.connected||Date.now()-p.emoteAt<GREETING_COOLDOWN_MS)return;const message=greetingText(value);if(!message)return;p.emoteAt=Date.now();for(const other of this.clients){const q=this.walkers.get(other.sessionId);if(q?.connected&&(q.id===p.id||q.seen.has(p.id))&&Math.hypot(q.x-p.x,q.y-p.y)<GREETING_RADIUS)other.send('emote',{id:p.id,name:p.name,...message});}});
    // Stagger deliveries across two 50ms ticks. Each browser still receives
    // fresh positions about every 100ms, and there is no catch-up burst.
    let lastStep=performance.now(),cohort=0;
    this.setSimulationInterval(()=>{
      const now=performance.now();
      this.step(Math.min(now-lastStep,100)/1000);lastStep=now;
      this.snapshots(cohort);cohort^=1;
    },50);
    this.patchRate=null; // This room uses explicit binary snapshots, no schema patches.
  }
  async onAuth(_client: Client, options: { token: string }) { return service.sessionIdentity(options.token); }
  onJoin(client: Client, options: {costume?:unknown}, auth: { id: string; name: string }) {
    revokeEmployeeSeats(auth.id,client.sessionId);
    const spawn = arrivalPoint([...this.walkers.values()].filter(p => p.connected));
    const p: Walker = { id: String(this.nextId++), employee: auth.id, name: auth.name, ...spawn, color: parseInt(auth.id.replace(/-/g, '').slice(0, 4), 16) % 6, costume:validCostume(options?.costume)?options.costume:defaultCostume(auth.id), busy: false, skating:false, skateAngle:0, skateDirection:1, rev: 1, dx: 0, dy: 0, seen: new Map(), emoteAt: 0, connected: true, inputAt: Date.now(), visibleIds: [], aoiAt: 0 };
    this.walkers.set(client.sessionId, p); this.byId.set(p.id, p); client.send('welcome', { self: p.id, viewport: true, crowd:false,stationVisit:true,costume:p.costume,serverNow:Date.now() });
  }
  onDrop(client: Client) {
    const p=this.walkers.get(client.sessionId);
    if(!p)return;
    p.connected=false;p.dx=p.dy=0;
    // A lost socket cannot deliver the final off-ice message. The last
    // server-side walking point stays on the bank even during a long lap.
    if(p.skateEntry){
      p.x=p.skateEntry.x;p.y=p.skateEntry.y;p.skating=false;p.skateEntry=undefined;p.rev++;
    }
    this.allowReconnection(client,60).catch(()=>{});
  }
  onReconnect(client: Client) {
    const p=this.walkers.get(client.sessionId);
    if(!p){client.leave(4001,'账号已在另一台设备进入');return;}
    p.connected=true;p.seen.clear();p.aoiAt=0;
  }
  onLeave(client: Client) { const p = this.walkers.get(client.sessionId); if (p) this.byId.delete(p.id); this.walkers.delete(client.sessionId); }
  onDispose() { rooms.delete(this); }
  step(dt: number) {
    const now=Date.now();
    for(const p of this.walkers.values()){
      if(!p.connected||p.busy||p.skating)continue;
      const q=now-p.inputAt<=1000&&(p.dx||p.dy)?walkStep(p,p.dx*WALK_SPEED*dt,p.dy*WALK_SPEED*dt):recoverWalkPoint(p);
      if(q&&(q.x!==p.x||q.y!==p.y)){p.x=q.x;p.y=q.y;p.rev++;}
    }
  }
  snapshots(cohort:number) {
    const all = [...this.walkers.values()].filter(p => p.connected), now = Date.now();
    for (const client of this.clients) {
      const self = this.walkers.get(client.sessionId); if (!self?.connected || (Number(self.id)&1)!==cohort) continue;
      // AOI membership changes at a lower rate than positions, with staggered
      // refreshes. Sorting 350 entities for every client at every tick wastes
      // the single room thread and produces unnecessary avatar churn.
      if (now >= self.aoiAt) {
        const viewport = self.viewport && { ...self.viewport };
        // A sleeping browser's last camera must not pin its AOI elsewhere.
        const validView = viewport && now - (self.viewportAt || 0) < 2500 ? viewport : undefined;
        const full=nearbyPlayers(self, all, self.visibleIds, validView);
        self.visibleIds = full.map(p => p.id);
        self.aoiAt = now + 700 + self.color * 53;
      }
      const nearby = self.visibleIds.map(id => this.byId.get(id)).filter((p): p is Walker => !!p && p.connected && Math.abs(p.x - self.x) < 1200 && Math.abs(p.y - self.y) < 1650);
      const current = new Set(nearby.map(p => p.id)), remove = [...self.seen.keys()].filter(id => !current.has(id));
      const changed: Player[] = [], moves: [string, number, number, boolean, boolean][] = [];
      for (const p of nearby) {
        const seen = self.seen.get(p.id);
        if (seen === p.rev) continue;
        if (seen === undefined || seen === NEEDS_FULL_PLAYER) {
          changed.push({ id: p.id, name: p.name, x: Math.round(p.x), y: Math.round(p.y), color: p.color,costume:p.costume, busy: p.busy, skating:p.skating===true, skateAngle:p.skateAngle, skateDirection:p.skateDirection, rev: p.rev });
        } else moves.push([p.id, Math.round(p.x), Math.round(p.y), p.busy,p.skating===true]);
        self.seen.set(p.id, p.rev);
      }
      for (const id of remove) self.seen.delete(id);
      if (changed.length || remove.length) client.send('presence', { players: changed, remove });
      const position=self.skating?self:{...walkingSnapshot(self),id:self.id};
      client.sendBytes('positions', encodeMotion(all.length, position, moves));
    }
  }
}
