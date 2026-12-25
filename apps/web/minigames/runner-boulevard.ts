import * as THREE from 'three';
import { RUNNER_LANE_WIDTH } from '../../../packages/runner.ts';

const width = 8.8;
const period = 13;
const span = 16 * period;
const depth = -138 + span / 2;

function surface(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d')!;
}

function textureOf(ctx: CanvasRenderingContext2D) {
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Bake light pools, the bevels of the frost-covered paving and the lane inlays
// once. One repeating surface follows the same distance curve as the obstacles.
function paving() {
  const ctx = surface(768, 1024);
  let seed = 103;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const {width: w, height: h} = ctx.canvas;
  ctx.fillStyle = '#565679';
  ctx.fillRect(0, 0, w, h);
  const tones = ['#918db2','#9995b8','#9491b6','#a29bb9','#9092b9','#979abe'];
  for (let row = 0; row < 20; row++) {
    for (let col = -1; col < 8; col++) {
      const x = (col + .5 * (row % 2)) * 96, y = row * h / 20;
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, 94, h / 20 - 2, 6);
      ctx.fillStyle = '#c5c6df';
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 3, 94, h / 20 - 4, 6);
      ctx.fillStyle = tones[Math.floor(random() * tones.length)];
      ctx.fill();
    }
  }
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = i % 3 ? '#f5f9ff2a' : '#35376528';
    ctx.fillRect(random() * w, random() * h, 1 + random() * 5, 1.4);
  }
  const shade = ctx.createLinearGradient(0, 0, w, 0);
  shade.addColorStop(0, '#393564aa');
  shade.addColorStop(.24, '#4a46752c');
  shade.addColorStop(.5, '#ffffff08');
  shade.addColorStop(.76, '#4a46752c');
  shade.addColorStop(1, '#393564aa');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  for (const side of [-1, 1]) {
    const lane = w * (.5 + side * RUNNER_LANE_WIDTH / (2 * width));
    ctx.fillStyle = '#5645679e';
    ctx.fillRect(lane - 4.5, 0, 9, h);
    ctx.fillStyle = '#ffe2a5';
    ctx.fillRect(lane - 2, 0, 4, h);
    const edge = side < 0 ? 0 : w;
    ctx.fillStyle = '#eab673';
    ctx.fillRect(edge - side * 12, 0, 4, h);
    for (let n = 0; n < 4; n++) {
      ctx.save();
      ctx.translate(lane, (n + .5) * h / 4);
      ctx.scale(.74, 1.35);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#654b69';
      ctx.fillRect(-10, -10, 20, 20);
      ctx.fillStyle = '#ffdf93';
      ctx.fillRect(-7.5, -7.5, 15, 15);
      ctx.restore();
    }
    const pool = ctx.createRadialGradient(edge, h * .5, 0, edge, h * .5, 400);
    pool.addColorStop(0, '#ffd592c9');
    pool.addColorStop(.4, '#ffb27758');
    pool.addColorStop(1, '#f8a46300');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, w, h);
  }
  const map = textureOf(ctx);
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.y = span / period;
  map.anisotropy = 4;
  return map;
}

function festoon() {
  const ctx = surface(1024, 256);
  // Each end is fastened to a brass finial on the roof below it.
  for (const x of [14, 1010]) {
    ctx.fillStyle = '#5b3638';
    ctx.fillRect(x - 5, 22, 10, 234);
    ctx.fillStyle = '#ffc66d';
    ctx.fillRect(x - 2, 19, 4, 237);
    ctx.fillRect(x - 9, 34, 18, 4);
    ctx.beginPath();
    ctx.arc(x, 13, 10, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#8c451a';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const drop = (u: number) => 26 + 100 * Math.sin(u * Math.PI);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#4d3643';
  ctx.beginPath();
  for (let i = 0; i <= 100; i++) ctx.lineTo(14 + i * 9.96, drop(i / 100));
  ctx.stroke();
  for (let i = 1; i < 30; i++) {
    const x = 14 + i * 996 / 30, y = drop(i / 30);
    const tint = ['#ffb74d','#ffe5a1','#ff8f64','#fdf2b2'][i % 4];
    ctx.fillStyle = '#472b3d';
    ctx.fillRect(x - 3, y - 1, 6, 8);
    const halo = ctx.createRadialGradient(x, y + 12, 2, x, y + 12, 37);
    halo.addColorStop(0, tint);
    halo.addColorStop(.27, tint + '95');
    halo.addColorStop(1, tint + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(x - 37, y - 25, 74, 74);
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 5.2, 7.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fffad8';
    ctx.fill();
  }
  return textureOf(ctx);
}

export class RunnerBoulevard {
  private group = new THREE.Group();
  private road = paving();
  private lights = festoon();
  private spans: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private edge = new THREE.BoxGeometry(.35, .18, span);
  private plane = new THREE.PlaneGeometry(1, 1);
  private snow = new THREE.MeshBasicMaterial({color: '#b3bedb', toneMapped: false});
  private curb = new THREE.MeshBasicMaterial({color: '#ebf4ff', toneMapped: false});
  private bricks = new THREE.MeshBasicMaterial({map: this.road, toneMapped: false});

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    for (const material of [this.snow, this.bricks]) {
      const isRoad = material === this.bricks;
      const floor = new THREE.Mesh(this.plane, material);
      floor.rotation.x = -Math.PI / 2;
      floor.scale.set(isRoad ? width : 120, span, 1);
      floor.position.set(0, isRoad ? .01 : -.025, depth);
      this.group.add(floor);
    }
    for (const side of [-1, 1]) {
      const border = new THREE.Mesh(this.edge, this.curb);
      border.position.set(side * 4.54, .025, depth);
      this.group.add(border);
    }
    for (let i = 0; i < 5; i++) {
      const light = new THREE.Mesh(this.plane, new THREE.MeshBasicMaterial({
        map: this.lights, transparent: true, depthWrite: false, toneMapped: false,
      }));
      light.scale.set(18, 4.5, 1);
      this.group.add(light);
      this.spans.push(light);
    }
  }

  update(distance: number) {
    this.road.offset.y = (distance % period) / period;
    for (let i = 0; i < this.spans.length; i++) {
      const cord = this.spans[i];
      // Both rows of rooftops overlap in depth from z=5 to 9
      // in each 13 m row. Keep the anchors within that interval as rows recycle.
      const z = (distance + i * 26) % 130 - 123;
      cord.position.set(0, 6.55, z);
      cord.material.opacity = THREE.MathUtils.clamp((3 - z) / 9, 0, 1)
        * THREE.MathUtils.clamp((z + 120) / 35, 0, 1);
      cord.visible = cord.material.opacity > .01;
    }
  }

  dispose() {
    this.group.removeFromParent();
    for (const cord of this.spans) cord.material.dispose();
    for (const resource of [this.plane, this.edge, this.snow, this.curb, this.bricks, this.road, this.lights]) resource.dispose();
  }
}
