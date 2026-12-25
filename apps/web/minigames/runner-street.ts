import * as THREE from 'three';

type StreetImages = Record<'shops' | 'pine' | 'shrub' | 'lamp', HTMLImageElement | null>;
type Area = [x: number, y: number, width: number, height: number];
type Point = [x: number, y: number, z: number];

// Artwork coordinates in pixels from the top left. Gutters prevent adjacent
// tiles from bleeding into small, distant windows as the mip level changes.
const WIDTH = 2048, HEIGHT = 1536;
const shopTile = (i: number): Area => [6 + (i % 2) * 610, 6 + (i >> 1) * 610, 598, 598];
const pine: Area = [1228, 6, 436, 560];
const lamp: Area = [1680, 6, 188, 560];
const shrub: Area = [1228, 578, 420, 298];
const gable: Area = [1228, 888, 804, 312];
const swag: Area = [6, 1228, 744, 104];
const snow: Area = [768, 1228, 444, 300];
const halo: Area = [1230, 1228, 296, 296];
const shade: Area = [1540, 1228, 488, 276];
const plain: Area = [6, 1350, 120, 120];

const colors = ['#644235', '#46556c', '#356056', '#8d3e43'];

function makeAtlas(images: StreetImages) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';

  function paint([x, y, w, h]: Area, draw: () => void) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    ctx.beginPath();
    ctx.rect(0, 0, 1, 1);
    ctx.clip();
    draw();
    ctx.restore();
  }
  function fill(color: string | CanvasGradient, x = 0, y = 0, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function oval(color: string, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function wash(top: string, bottom: string) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 1);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    fill(gradient);
  }
  function timber() {
    wash('#58353a', '#a96848');
    for (let i = 0; i < 18; i++) {
      fill('#51263766', i / 18, 0, .004, 1);
      fill('#ffe8ac36', i / 18 + .004, 0, .003, 1);
    }
  }
  function windowPane(x: number, y: number, w: number, h: number) {
    fill('#442a36', x - .024, y - .026, w + .048, h + .052);
    fill('#f1b967', x - .011, y - .012, w + .022, h + .024);
    fill('#ffebac', x, y, w, h);
    fill('#744038', x + w / 2 - .008, y, .016, h);
    fill('#744038', x, y + h * .42, w, .016);
    fill('#e5edf8', x - .03, y + h + .008, w + .06, .024);
  }
  function fallbackShop(index: number) {
    timber();
    fill(colors[index] + 'a8');
    for (const x of [.1, .41, .72]) windowPane(x, .12, .18, .23);
    fill('#d9a969', 0, .44, 1, .04);
    fill('#5b3334', .38, .55, .24, .45);
    windowPane(.08, .58, .22, .25);
    windowPane(.70, .58, .22, .25);
    windowPane(.43, .59, .14, .17);
    oval('#ffdc79', .57, .84, .014, .014);
  }

  for (let i = 0; i < 4; i++) {
    paint(shopTile(i), () => {
      const sheet = images.shops;
      if (sheet?.naturalWidth) {
        const w = sheet.naturalWidth / 2, h = sheet.naturalHeight / 2;
        fill('#745447');
        ctx.drawImage(sheet, (i % 2) * w + 2, (i >> 1) * h + 2, w - 4, h - 4, 0, 0, 1, 1);
      } else {
        fallbackShop(i);
      }
      const shadow = ctx.createLinearGradient(0, 0, 0, .22);
      shadow.addColorStop(0, '#22163288');
      shadow.addColorStop(1, '#22163200');
      fill(shadow, 0, 0, 1, .22);
    });
  }
  paint(plain, () => fill('#fff'));
  paint(gable, () => {
    timber();
    for (const x of [.26, .35, .63, .72]) {
      fill('#4a2630', x, 0, .018, 1);
      fill('#bd7644', x, 0, .005, 1);
    }
    fill('#49242b', 0, .91, 1, .09);
    fill('#eda856', 0, .9, 1, .025);
    oval('#472734', .5, .58, .119, .3);
    oval('#efab55', .5, .58, .099, .25);
    oval('#ffe6a2', .5, .58, .083, .21);
    fill('#874730', .494, .35, .012, .46);
    fill('#874730', .414, .563, .172, .034);
  });
  paint(snow, () => {
    wash('#fffdf7', '#b6c4ea');
    for (let i = 0; i < 47; i++) {
      const x = (i * .61803) % 1;
      oval('#ffffff26', x, ((i * 19) % 47) / 47, .035, .02);
    }
    for (let j = 0; j < 18; j++) {
      oval('#f3f7ff', j / 17, .965, .055, .045 + .03 * Math.sin(j * 4));
    }
  });
  paint(swag, () => {
    for (let i = 0; i <= 80; i++) {
      const x = i / 80, y = .21 + .38 * Math.abs(Math.sin(Math.PI * x * 3));
      oval(i % 2 ? '#315745' : '#204443', x, y, .022, .15);
      oval('#75947a', x, y - .08, .015, .07);
      if (i % 4 === 0) {
        oval('#ffae4990', x, y + .14, .022, .15);
        oval('#fff4ac', x, y + .14, .009, .066);
      }
    }
    for (const x of [1 / 3, 2 / 3]) {
      oval('#a81836', x - .022, .24, .028, .17);
      oval('#cb3143', x + .022, .24, .028, .17);
      oval('#ffc369', x, .24, .012, .09);
    }
  });
  paint(pine, () => {
    if (images.pine?.naturalWidth) return ctx.drawImage(images.pine, 0, 0, 1, 1);
    fill('#684531', .46, .8, .08, .2);
    for (let i = 0; i < 4; i++) {
      const y = .88 - i * .17, r = .48 - i * .08;
      ctx.fillStyle = '#27584e';
      ctx.beginPath();
      ctx.moveTo(.5 - r, y);
      ctx.lineTo(.5, y - .36);
      ctx.lineTo(.5 + r, y);
      ctx.fill();
      oval('#e7efff', .5, y - .025, r, .05);
    }
  });
  paint(shrub, () => {
    if (images.shrub?.naturalWidth) return ctx.drawImage(images.shrub, 0, 0, 1, 1);
    oval('#294e42', .5, .66, .5, .33);
    oval('#e0ebff', .5, .43, .45, .17);
  });
  paint(lamp, () => {
    if (images.lamp?.naturalWidth) return ctx.drawImage(images.lamp, 0, 0, 1, 1);
    fill('#213640', .44, .24, .12, .76);
    fill('#213640', .23, .05, .54, .26);
    fill('#ffde8a', .29, .10, .42, .16);
    fill('#204539', .16, .06, .68, .044);
  });
  paint(halo, () => {
    const light = ctx.createRadialGradient(.5, .5, 0, .5, .5, .5);
    light.addColorStop(0, '#fff2c9d6');
    light.addColorStop(.26, '#ffb54e55');
    light.addColorStop(1, '#ff902800');
    fill(light);
  });
  paint(shade, () => {
    const shadow = ctx.createRadialGradient(.5, .5, 0, .5, .5, .5);
    shadow.addColorStop(0, '#28213b9f');
    shadow.addColorStop(.56, '#35254460');
    shadow.addColorStop(1, '#44256000');
    fill(shadow);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// All coordinates are authored once in street space. Index the four corners
// directly so constructing a block never allocates a Mesh for every ornament.
class Surfaces {
  private positions: number[] = [];
  private uvs: number[] = [];
  private tints: number[] = [];
  private indices: number[] = [];
  private color = new THREE.Color();

  face(a: Point, b: Point, c: Point, d: Point, tile: Area = plain, tint = '#ffffff') {
    const base = this.positions.length / 3;
    const [x, y, w, h] = tile;
    const u = (x + 1) / WIDTH, v = 1 - (y + 1) / HEIGHT;
    const right = (x + w - 1) / WIDTH, bottom = 1 - (y + h - 1) / HEIGHT;
    this.positions.push(...a, ...b, ...c, ...d);
    const peak = (u + right) / 2;
    this.uvs.push(u, bottom, right, bottom, c === d ? peak : right, v, c === d ? peak : u, v);
    this.color.set(tint);
    for (let i = 0; i < 4; i++) this.tints.push(this.color.r, this.color.g, this.color.b);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  plane(x: number, y: number, z: number, w: number, h: number, tile: Area, yaw = 0) {
    const dx = Math.cos(yaw) * w / 2, dz = Math.sin(yaw) * w / 2;
    this.face([x-dx, y, z-dz], [x+dx, y, z+dz], [x+dx, y+h, z+dz], [x-dx, y+h, z-dz], tile);
  }
  ground(x: number, z: number, w: number, d: number, tile: Area) {
    const l = x - w / 2, r = x + w / 2, a = z + d / 2, b = z - d / 2;
    this.face([l, .035, a], [r, .035, a], [r, .035, b], [l, .035, b], tile);
  }
  build(material: THREE.MeshBasicMaterial) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.tints, 3));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return new THREE.Mesh(geometry, material);
  }
}

type Local = (u: number, y: number, depth: number) => Point;

// Every shop has two façades. Local +u runs across the shop, +depth goes
// into it. Swapping those axes puts the gable on the other street frontage.
function shop(mesh: Surfaces, light: Surfaces, side: number, z: number, variant: number) {
  const tile = variant % 4;
  const edge = 7.05 + (variant % 3) * .23;
  const span = [6.6, 6.95, 6.35, 7.25][tile];
  const height = [5.5, 5.95, 6.6, 5.1][tile];
  const rise = [2.15, 1.92, 2.66, 2.16][tile];
  const front: Local = (u, y, d) => [side * (edge + u), y, z - d];
  const inward: Local = (u, y, d) => front(d, y, u);
  const panel = shopTile(tile);
  const trim = colors[tile];

  for (const point of [front, inward]) {
    const facade = (left: number, base: number, right: number, top: number, d: number, area: Area, tint?: string) =>
      mesh.face(point(left, base, d), point(right, base, d), point(right, top, d), point(left, top, d), area, tint);
    facade(0, -.08, span, height, 0, panel, point === front ? '#fff9f0' : '#e5e9ff');
    // Put the same painted awnings and snowy sills on projecting geometry.
    for (const start of [.024, .615]) {
      const end = start + .36;
      const x = span * start, x2 = span * end;
      const y = height * .56;
      const flap: Area = [panel[0] + panel[2]*start, panel[1] + panel[3]*.445, panel[2]*.36, panel[3]*.069];
      mesh.face(point(x, y, -.34), point(x2, y, -.34), point(x2, y+.21, 0), point(x, y+.21, 0), snow);
      facade(x, y-.38, x2, y, -.34, flap);
      for (const u of [x, x2]) {
        mesh.face(point(u, y-.38, -.34), point(u, y-.38, 0), point(u, y+.21, 0), point(u, y, -.34), plain, trim);
      }
      const sill = height * .705;
      const left = x + .26, right = x2 - .26;
      facade(left, sill-.09, right, sill, -.16, plain, '#784b38');
      facade(left, sill, right, sill+.075, -.16, plain, '#d7e5ff');
      mesh.face(point(left, sill+.075, -.16), point(right, sill+.075, -.16),
        point(right, sill+.075, 0), point(left, sill+.075, 0), snow);
    }
    facade(-.04, height-.07, span+.04, height+.11, -.06, plain, '#583638');
    facade(-.04, height-.068, span+.04, height-.03, -.073, plain, '#d7a85b');
    facade(.04, height-.62, span-.04, height-.02, -.18, swag);
    const corner = point(0, 0, 0);
    const end = point(span, 0, 0);
    light.ground((corner[0]+end[0])/2, (corner[2]+end[2])/2, point === front ? span+3 : 3,
      point === front ? 3 : span+3, shade);
  }

  const p = variant % 3 === 1 ? inward : front;
  const mid = span / 2;
  const ridge = height + rise;
  const peak = p(mid, ridge, -.01);
  mesh.face(p(0, height, -.01), p(span, height, -.01), peak, peak, gable);
  for (const outer of [-.42, span+.42]) {
    const near = -.36, far = span+.36;
    const eave = height - rise * .42 / mid;
    // A sloping timber fascia, gold keyline and thick layer of snow.
    for (const [low, high, paint] of [[0,.24,trim],[.24,.29,'#e6b56e'],[.29,.47,'#c2d2f2']] as const) {
      mesh.face(p(outer,eave+low,near),p(mid,ridge+low,near),p(mid,ridge+high,near),p(outer,eave+high,near),plain,paint);
      mesh.face(p(outer,eave+low,near),p(outer,eave+low,far),p(outer,eave+high,far),p(outer,eave+high,near),plain,paint);
    }
    mesh.face(p(outer,eave,near),p(outer,eave,far),p(mid,ridge,far),p(mid,ridge,near),plain,'#4b2b30');
    mesh.face(p(outer,eave+.47,near),p(outer,eave+.47,far),p(mid,ridge+.47,far),p(mid,ridge+.47,near),snow);
  }

  // Chimneys sit through the roof instead of floating above its lower edge.
  const cx = span * .72, cz = span * .57;
  function chimney(y: number, top: number, r: number, face: string, sideColor: string) {
    const a = cx-r, b = cx+r, l = cz-r, h = cz+r;
    mesh.face(p(a,y,l),p(b,y,l),p(b,top,l),p(a,top,l),plain,face);
    mesh.face(p(a,y,l),p(a,y,h),p(a,top,h),p(a,top,l),plain,sideColor);
    mesh.face(p(a,top,l),p(b,top,l),p(b,top,h),p(a,top,h),snow);
  }
  chimney(height, ridge+.76, .32, '#9d5745', '#6f3f42');
  chimney(ridge+.65, ridge+.87, .41, '#75433b', '#542f30');
  chimney(ridge+.87, ridge+1.03, .44, '#f7f3ff', '#cdd9ed');
}

function marketStand(mesh: Surfaces, light: Surfaces, side: number, z: number, variant: number) {
  const p: Local = (u, y, d) => [side * (6.3 + u), y, z - d];
  const span = 3.18, height = 2.53;
  // Wrap the two painted windows of a single shop around the corner.
  const panel = shopTile(variant % 4);
  const windowAt = (u: number): Area => [
    panel[0] + panel[2] * u, panel[1] + panel[3] * .405, panel[2] * .405, panel[3] * .557,
  ];
  mesh.face(p(0,-.04,0),p(span,-.04,0),p(span,height,0),p(0,height,0),windowAt(0));
  mesh.face(p(0,-.04,0),p(0,-.04,span),p(0,height,span),p(0,height,0),windowAt(.595));
  mesh.face(p(-.05,.68,-.05),p(span,.68,-.05),p(span,1.03,-.05),p(-.05,1.03,-.05),swag);
  mesh.face(p(-.05,.04,-.05),p(span,.04,-.05),p(span,.16,-.05),p(-.05,.16,-.05),plain,'#734132');
  const peak = p(span/2, 3.56, -.02);
  mesh.face(p(0,height,-.02),p(span,height,-.02),peak,peak,gable);
  for (const edge of [-.22, span+.22]) {
    const ridge = span/2, near = -.21, far = span+.21;
    mesh.face(p(edge,2.63,near),p(edge,2.63,far),p(ridge,3.77,far),p(ridge,3.77,near),snow);
    mesh.face(p(edge,2.39,near),p(edge,2.39,far),p(ridge,3.53,far),p(ridge,3.53,near),plain,'#522b2a');
    mesh.face(p(edge,2.39,near),p(ridge,3.53,near),p(ridge,3.77,near),p(edge,2.63,near),plain,'#bf4c42');
    mesh.face(p(edge,2.39,near),p(edge,2.39,far),p(edge,2.63,far),p(edge,2.63,near),plain,'#743235');
  }
  light.ground(side*7.89,z-1.59,5.6,5.6,shade);
}

function snowbank(mesh: Surfaces, x: number, z: number, radius: number) {
  const ring = (i: number, h: number, k: number): Point => {
    const angle = 2*Math.PI*i/7;
    return [x + Math.cos(angle)*radius*k, h*radius, z + Math.sin(angle)*radius*k*1.55];
  };
  for (let i = 0; i < 7; i++) {
    mesh.face(ring(i,-.08,1),ring(i+1,-.08,1),ring(i+1,.28,.73),ring(i,.28,.73),plain,'#bfceec');
    mesh.face(ring(i,.28,.73),ring(i+1,.28,.73),ring(i+1,.43,.22),ring(i,.43,.22),plain,'#e5ebfb');
    mesh.face(ring(i,.43,.22),ring(i+1,.43,.22),[x,radius*.48,z],[x,radius*.48,z],plain,'#fffaff');
  }
}

function frontage(mesh: Surfaces, light: Surfaces, side: number, z: number, variant: number) {
  shop(mesh, light, side, z, variant);
  const treeHeight = 4.55 + (variant % 5) * .52;
  const treeX = side * (variant % 3 === 1 ? 10.7 : 8.7);
  mesh.plane(treeX, -.06, z+2.58, treeHeight*.778, treeHeight, pine, side*.2);
  light.ground(treeX, z+2.58, 4.25, 2.5, shade);
  if (variant % 3 === 1) marketStand(mesh, light, side, z+4.65, variant);
  else mesh.plane(side*6.68, .05, z+4.28, 2.42, 1.72, shrub, side*.26);

  const pole = side * 5.49, station = z-2.35;
  mesh.plane(pole, .025, station, 1.39, 4.14, lamp, side*.22);
  light.plane(pole, 2.45, station+.25, 2.26, 2.26, halo, side*.22);
  light.ground(pole, station, 2.28, 1.34, shade);
  light.ground(side*6.03, station-1.1, 2.45, 4.3, halo);
  snowbank(mesh, side*5.94, z-4.65, .99);
  snowbank(mesh, side*5.71, z-5.7, .68);
  mesh.plane(side*6.08, .02, z-5.34, 1.74, 1.24, shrub, side*.18);
}

const BLOCK = 52;
const BLOCKS = 4;
const LENGTH = BLOCK * BLOCKS;
const FIRST = -186;

/** Static blocks share one atlas. Each block recycles only after its last
 * roof has cleared the chase camera, reappearing beyond the fog line. */
export class RunnerStreet {
  private readonly blocks: THREE.Group[] = [];
  private readonly map: THREE.CanvasTexture;
  private readonly solids: THREE.MeshBasicMaterial;
  private readonly lights: THREE.MeshBasicMaterial;
  private readonly geometry: THREE.BufferGeometry[] = [];

  constructor(scene: THREE.Scene, images: StreetImages) {
    this.map = makeAtlas(images);
    const options = {map:this.map, vertexColors:true, side:THREE.DoubleSide, toneMapped:false};
    this.solids = new THREE.MeshBasicMaterial({...options,alphaTest:.36});
    this.lights = new THREE.MeshBasicMaterial({...options,transparent:true,depthWrite:false});
    this.lights.forceSinglePass = true;
    for (let i = 0; i < BLOCKS; i++) {
      const block = new THREE.Group();
      const walls = new Surfaces(), glow = new Surfaces();
      for (let n = 0; n < 4; n++) {
        const index = 4*i+n;
        frontage(walls,glow,-1,n*13,index);
        frontage(walls,glow,1,n*13+2,7*index+5);
      }
      const solid = walls.build(this.solids), light = glow.build(this.lights);
      this.geometry.push(solid.geometry,light.geometry);
      block.add(solid,light);
      scene.add(block);
      this.blocks.push(block);
    }
    this.update(0);
  }

  update(distance: number) {
    for (let i = 0; i < BLOCKS; i++) {
      const block = this.blocks[i];
      const z = FIRST + (distance + i*BLOCK) % LENGTH;
      block.position.z = z;
      block.visible = z < 20;
    }
  }

  dispose() {
    for (const block of this.blocks) block.removeFromParent();
    for (const geometry of this.geometry) geometry.dispose();
    this.solids.dispose();
    this.lights.dispose();
    this.map.dispose();
  }
}
