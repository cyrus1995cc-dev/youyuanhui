import type Phaser from 'phaser';
import type { ParkGesture } from '../../packages/gestures.ts';
import { STAGE_BEAT_MS } from '../../packages/stage-performance.ts';
import { COSTUMES, costumeAsset, costumeTexture } from './costumes.ts';
import type { CostumeId } from '../../packages/costumes.ts';
import type { ActorVisual } from './grounded-actor.ts';
import { onSceneDispose } from './scene-lifetime.ts';

// The prop and the mitten are painted together. Each frame is registered
// to the boots so a raised hand never moves the player's ground position.
const socialPoses = {
  wave:  [0, 1, 2, 2, 1, 2, 2, 1, 3, 0],
  heart: [8, 8, 8, 9, 9, 9, 9, 9, 9, 9, 9, 9],
  clap:  [10, 11, 11, 10, 11, 11, 10, 11, 11, 10],
  cheer: [12, 13, 14, 14, 14, 14, 15, 12, 13, 15, 15],
};
const still = {wave: 2, heart: 9, clap: 11, cheer: 15, wand: 3};
const sweep = [0, 1, 2, 3, 4, 5, 6, 7];
const step = STAGE_BEAT_MS / 4;
const cycle = sweep.length * step;

// Center of the illustrated star in each 256px cel. The glow follows
// the exact grip and pose of each outfit, including the held still pose.
const stars: Record<CostumeId, [number,number][]> = {
  lantern: [[59,149],[62,120],[49,89],[65,56],[83,60],[75,56],[30,98],[31,128]],
  reindeer: [[48,163],[59,131],[56,94],[74,76],[90,66],[78,64],[27,106],[32,138]],
  scholar: [[53,152],[69,121],[52,91],[68,56],[95,72],[79,58],[54,98],[36,128]],
  ribbon: [[52,156],[57,119],[56,94],[70,63],[98,73],[72,56],[44,100],[26,128]],
};

export function lightWand(actor: ActorVisual, costume: number, frame: number) {
  const {body, view} = actor;
  if (!actor.wandGlow) {
    actor.wandGlow = view.scene.add.image(0,0,'rink-lantern-glow')
      .setDisplaySize(42,42).setBlendMode('ADD').setAlpha(.7);
    view.add(actor.wandGlow);
  }
  const [x,y] = stars[COSTUMES[costume].id][frame];
  actor.wandGlow.setVisible(true).setPosition(
    (x-body.displayOriginX)*body.scaleX, (y-body.displayOriginY)*body.scaleY
  );
}

export type VisitorGesture = {
  action: ParkGesture;
  start: number;
  end: number;
};

export function beginGesture(actor: ActorVisual, action: ParkGesture, now: number) {
  actor.pendingGesture=undefined;
  // Repeated taps continue the swing instead of snapping back to the first cel.
  const current = actor.gesture;
  if (action === 'wand' && current?.action === 'wand' && now < current.end) {
    const loops = Math.ceil((now - current.start) / cycle);
    current.end = current.start + (loops + 3) * cycle + step;
    return;
  }
  actor.wandGlow?.setVisible(false);
  const duration = action === 'wand' ? 3 * cycle + step : socialPoses[action].length * 125;
  actor.gesture = { action, start: now, end: now + duration };
  actor.facing = actor.gait.facing = actor.gait.pending = 'front';
}

export function gesturePose(gesture: VisitorGesture, now: number, reduced: boolean) {
  const {action,start,end} = gesture;
  const age = Math.max(0, now - start);
  if (now >= end) return null;
  if (reduced) return {frame: still[action], lift: 0};
  if (action === 'wand') {
    const frame = now >= end-step ? 0 : sweep[Math.floor(age/step)%sweep.length];
    return {frame, lift: 0};
  }
  const frame = socialPoses[action][Math.floor(age/125)];
  // A short ballistic arc follows the crouch. The nameplate and shadow stay grounded.
  const flight = Math.max(0, Math.min(1, (age-170)/610));
  const lift = action === 'cheer' ? 4 * flight * (1-flight) * 22 : 0;
  return {frame, lift};
}

export function endGesture(actor: ActorVisual) {
  actor.pendingGesture=undefined;
  if (!actor.gesture) return;
  actor.gesture = undefined;
  actor.wandGlow?.setVisible(false);
  actor.body.y = 0;
}

// Warm our costume on approaching the stage or opening the social panel.
// Concurrent uses of an outfit share one request per scene.
export class GestureSheets {
  private pending = new Map<number,Promise<boolean>>();
  private disposed = false;

  constructor(private scene: Phaser.Scene) {
    onSceneDispose(scene, () => { this.disposed = true; });
  }

  load(costume: number) {
    const key = costumeTexture(costume, 'gestures');
    if (this.disposed) return Promise.resolve(false);
    if (this.scene.textures.exists(key)) return Promise.resolve(true);
    const existing = this.pending.get(costume);
    if (existing) return existing;
    const image = new Image();
    image.decoding = 'async';
    image.src = costumeAsset(costume, 'gestures');
    const loading = image.decode().then(() => {
      if (this.disposed || image.naturalWidth !== 1024 || image.naturalHeight !== 1024) return false;
      return !!this.scene.textures.addSpriteSheet(key,image,{frameWidth:256,frameHeight:256});
    }).catch(() => false).finally(() => this.pending.delete(costume));
    this.pending.set(costume,loading);
    return loading;
  }
}
