import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import type {RunnerObstacle} from '../../../packages/runner.ts';

type Point = [number, number, number];
type Barrier = RunnerObstacle['kind'];
const gold = 0xffbd52, gilt = 0xffe291, brass = 0xb16b31, ivory = 0xffedcf;
const pine = 0x146354, spruce = 0x0a403f, berry = 0xc92842, ruby = 0x841938;
const wood = 0x663341, walnut = 0x431f2a, ink = 0x292035;
const sides = [-1, 1];
const rightAngle = Math.PI / 2;

// All the lacquer, trim and tiny lights share one indexed draw per prop.
// The templates below only run on the CPU while building the static meshes.
class Parts {
  private positions: number[] = [];
  private colors: number[] = [];
  private normals: number[] = [];
  private indices: number[] = [];
  private point = new THREE.Vector3();
  private tint = new THREE.Color();
  private transform = new THREE.Matrix4();
  private normalMatrix = new THREE.Matrix3();
  private scale = new THREE.Vector3();
  private euler = new THREE.Euler();

  private cube = new THREE.BoxGeometry();
  private ball = new THREE.SphereGeometry(1, 8, 5);
  private bead = new THREE.OctahedronGeometry(1, 0);
  private post = new THREE.CylinderGeometry(1, 1, 1, 10);
  private cone = new THREE.CylinderGeometry(.08, 1, 1, 7);
  private loop = new THREE.TorusGeometry(.68, .23, 4, 10);

  private paint(color: number) {
    this.tint.setHex(color);
    if (color === gilt) this.tint.multiplyScalar(1.35);
  }

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.colors.push(this.tint.r, this.tint.g, this.tint.b);
  }

  private add(geometry: THREE.BufferGeometry, color: number, at: Point, size: Point, rotation: Point) {
    this.paint(color);
    this.transform.makeRotationFromEuler(this.euler.set(...rotation));
    this.transform.scale(this.scale.set(...size)).setPosition(...at);
    this.normalMatrix.getNormalMatrix(this.transform);
    const {position, normal} = geometry.attributes;
    const offset = this.positions.length / 3;
    for (let i = 0; i < position.count; i++) {
      const {x, y, z} = this.point.fromBufferAttribute(position, i).applyMatrix4(this.transform);
      const n = this.point.fromBufferAttribute(normal, i).applyNormalMatrix(this.normalMatrix);
      this.vertex(x, y, z, n.x, n.y, n.z);
    }
    const index = geometry.index;
    if (index) {
      for (let i = 0; i < index.count; i++) this.indices.push(offset + index.getX(i));
    } else {
      for (let i = 0; i < position.count; i++) this.indices.push(offset + i);
    }
  }

  box(color: number, at: Point, size: Point, rotation: Point = [0, 0, 0]) {
    this.add(this.cube, color, at, size, rotation);
  }

  round(color: number, at: Point, size: Point, radius: number) {
    const shape = new RoundedBoxGeometry(...size, 1, radius);
    this.add(shape, color, at, [1, 1, 1], [0, 0, 0]);
    shape.dispose();
  }

  oval(color: number, at: Point, radii: Point, tilt = 0) {
    this.add(this.ball, color, at, radii, [0, 0, tilt]);
  }

  gem(color: number, at: Point, radius: number) {
    this.add(this.bead, color, at, [radius, radius, radius], [0, 0, 0]);
  }

  cylinder(color: number, at: Point, radius: number, height: number, rotation: Point = [0, 0, 0]) {
    this.add(this.post, color, at, [radius, height, radius], rotation);
  }

  taper(color: number, at: Point, radius: number, height: number, tilt: number) {
    this.add(this.cone, color, at, [radius, height, radius], [0, 0, tilt]);
  }

  // A strip of paper, timber or inlaid brass, with the front face wound CCW.
  quad(color: number, a: Point, b: Point, c: Point, d: Point) {
    const index = this.positions.length / 3;
    const edge = this.scale.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
    const normal = this.point.set(c[0]-a[0], c[1]-a[1], c[2]-a[2]).cross(edge).negate().normalize();
    this.paint(color);
    for (const v of [a,b,c,d]) this.vertex(...v, normal.x, normal.y, normal.z);
    this.indices.push(index, index+1, index+2, index, index+2, index+3);
  }

  bow(x: number, y: number, z: number, size: number, ribbon: number, knot: number) {
    for (const side of sides) {
      this.add(this.loop, ribbon, [x+side*.165*size, y+.048*size, z],
        [.208*size, .115*size, .25*size], [-.14, 0, side*.38]);
      this.box(ribbon, [x+side*.115*size, y-.062*size, z-.02*size],
        [.26*size, .048*size, .11*size], [0, 0, -side*.52]);
    }
    this.oval(knot, [x, y, z+.032*size], [.093*size, .09*size, .092*size]);
  }

  finish() {
    for (const part of [this.cube, this.ball, this.bead, this.post, this.cone, this.loop]) part.dispose();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function presents(p: Parts) {
  function gift(x: number, w: number, h: number, color: number, lid: number) {
    p.round(color, [x, h/2, 0], [w, h, .82], .055);
    p.round(lid, [x, h-.025, 0], [w+.048, .16, .87], .033);
    p.box(gold, [x, h/2+.027, 0], [.152, h+.054, .88]);
    p.box(gilt, [x, h+.06, 0], [w+.05, .016, .144]);
    p.box(gilt, [x, h+.065, 0], [.152, .015, .88]);
    p.box(gilt, [x, h-.084, .439], [w+.03, .019, .012]);
    p.bow(x, h+.117, .02, 1, gold, gilt);
    for (const side of sides) {
      p.box(gilt, [x+side*w*.28, h*.41, .412], [.072, .072, .018], [0, 0, Math.PI/4]);
    }
  }
  gift(-.5, .95, .55, 0xba1b3b, 0xe23745);
  gift(.51, .92, .73, 0x086359, 0x14977a);
}

function garland(p: Parts) {
  for (const side of sides) {
    const x = side*.99;
    p.round(spruce, [x,.125,0], [.43,.25,.48], .05);
    p.box(gold, [x,.23,0], [.41,.065,.46]);
    p.cylinder(berry, [x,1.4,0], .104, 2.41);
    for (let i=0; i<7; i++) {
      p.cylinder(ivory, [x,.43+i*.32,0], .114, .152, [0,0,side*.36]);
    }
    p.cylinder(brass, [x,2.56,0], .145, .14);
    p.cylinder(gilt, [x,2.67,0], .163, .09);
    p.oval(gold, [x,2.81,0], [.126,.136,.126]);
  }
  for (let i=-6; i<=6; i++) {
    const x = i*.16, y = 2.27 + x*x*.31;
    p.oval(i%2 ? pine : spruce, [x,y,0], [.215,.174,.167], x*.7);
    p.taper(0x208460, [x,y+.085,.114], .111, .32, -Math.sign(x)*1.03);
    p.gem(i%2 ? berry : gilt, [x,y-.063,.15], i%2 ? .081 : .061);
  }
  p.bow(0,2.44,.205,1.48,berry,gold);
  p.oval(gold,[0,2.20,.224],[.13,.142,.102]);
  p.cylinder(gilt,[0,2.12,.224],.149,.045);
}

// A suspended carousel horse seen broadside from the running lane. The two
// pairs of legs occupy separate depth planes and the far pair is in shadow.
function carousel(p: Parts) {
  p.round(wood, [0,.27,0], [1.98,.23,1.29], .055);
  p.round(berry, [0,.44,0], [1.92,.3,1.25], .046);
  p.box(gold, [0,.32,0], [1.98,.042,1.31]);
  p.box(gilt, [0,.58,0], [2,.053,1.32]);
  for (let i=-4; i<=4; i++) p.gem(i%2 ? gilt : ivory, [i*.203,.452,.63], .052);
  for (const side of sides) {
    for (const z of [-.43,.43]) {
      p.cylinder(ink, [side*.87,.178,z], .177, .2, [0,0,rightAngle]);
      p.cylinder(brass, [side*.975,.178,z], .115, .024, [0,0,rightAngle]);
      p.gem(gilt,[side*.995,.178,z],.06);
    }
  }
  p.cylinder(gold, [-.09,1.62,-.155], .053, 2.1);
  for (let i=0; i<7; i++) {
    p.cylinder(brass, [-.09,.73+i*.28,-.155], .063, .095, [0,0,.55]);
  }
  // Scalloped canopy, cut from alternating cherry and vanilla panels.
  const eave = (i: number): Point => {
    const theta=i*Math.PI/8;
    return [Math.cos(theta)*1.04, 2.585, Math.sin(theta)*.666];
  };
  for (let i=0; i<16; i++) {
    const a=eave(i), b=eave(i+1);
    p.quad(i%2 ? ivory : berry, a, [a[0]*.13,2.92,a[2]*.13], [b[0]*.13,2.92,b[2]*.13], b);
    p.quad(gold, a, b, [b[0],2.51,b[2]], [a[0],2.51,a[2]]);
    if (i%2===0) {
      p.oval(ruby,[a[0]*.91,2.51,a[2]*.9],[.23,.108,.155]);
      p.gem(gilt,[a[0],2.5,a[2]],.064);
    }
  }
  p.cylinder(gold, [0,2.917,0], .14, .066);
  p.oval(gilt, [0,3.013,0], [.081,.082,.081]);

  const coat=0xffdfac, cream=0xffefd6, caramel=0xcb7039;
  p.oval(caramel, [-.706,1.343,.038], [.16,.369,.11], -.62);
  p.oval(0xf19b45, [-.808,1.096,.044], [.101,.258,.093], .32);
  p.oval(brass, [-.69,.926,.026], [.158,.073,.063], -.34);
  for (const side of sides) {
    const z=.1+side*.115, color=side===1 ? coat : 0xc18c68;
    const lift=side===1 ? 0 : .165;
    p.oval(color, [-.411,1.21+lift,z], [.126,.276,.104], -.23);
    p.oval(color, [-.562,1.003+lift,z], [.08,.22,.079], -.78);
    p.cylinder(ink, [-.708,.862+lift,z], .092, .126, [0,0,-.67]);
    p.oval(color, [.281,1.278+lift,z], [.234,.093,.084], .26);
    p.oval(color, [.476,1.161+lift,z], [.077,.197,.064], .24);
    p.cylinder(ink, [.511,1.009+lift,z], .086, .115, [0,0,.23]);
  }
  p.oval(coat,[-.094,1.442,.094],[.546,.296,.23],.105);
  p.oval(caramel,[.197,1.824,.08],[.207,.427,.166],-.414);
  for(let i=0;i<4;i++) {
    p.oval(0xe4903c,[.005+i*.083,1.717+i*.119,.17],[.12,.143,.092],-.48);
  }
  p.oval(cream,[.346,1.747,.13],[.205,.429,.166],-.383);
  p.taper(coat,[.385,2.272,.154],.075,.245,.192);
  p.taper(cream,[.56,2.264,.11],.069,.201,-.33);
  p.oval(cream,[.523,2.069,.135],[.271,.215,.182],-.354);
  p.oval(coat,[.71,1.959,.144],[.225,.154,.153],-.337);
  p.oval(0xfac599,[.847,1.898,.175],[.128,.128,.152],-.16);
  p.oval(ink,[.875,1.929,.313],[.025,.014,.021]);
  p.oval(berry,[.726,1.974,.148],[.046,.154,.157],-.32);
  p.oval(ink,[.553,2.123,.308],[.051,.062,.034]);
  p.gem(ivory,[.565,2.145,.339],.016);
  p.oval(0xed965f,[.522,2.013,.31],[.058,.032,.017]);
  p.oval(pine,[.32,1.695,.122],[.221,.084,.177],.44);
  p.gem(gold,[.316,1.684,.294],.064);
  p.oval(ruby,[-.134,1.581,.167],[.285,.19,.229],.045);
  p.oval(gold,[-.134,1.604,.187],[.276,.18,.223],.045);
  p.oval(pine,[-.134,1.64,.192],[.268,.159,.223],.045);
  p.oval(wood,[-.134,1.773,.186],[.243,.068,.234],.051);
  p.gem(gilt,[-.126,1.586,.411],.075);
}

function deck(p: Parts, length: number, h: number, ramp: boolean) {
  // Local +z runs towards the player. Keep the crest exactly at z=0,
  // following the linear distance-based incline used by the simulation.
  const start=ramp ? 0 : -length;
  const surface=(z:number)=>ramp ? h*(1-z/length) : h;
  function plank(color: number, x1:number, x2:number, z1:number, z2:number, offset:number) {
    const far=surface(z1)+offset, near=surface(z2)+offset;
    p.quad(color,[x1,near,z2],[x2,near,z2],[x2,far,z1],[x1,far,z1]);
  }
  const boards=Math.ceil(length/(ramp ? .67 : .84));
  const tones=ramp ? [0xe99431,0xe48824,0xf09f3a] : [0xb97243,0xc57c46,0xcf8d55];
  plank(ramp ? brass : wood,-1.065,1.065,start,start+length,.001);
  for (let i=0; i<boards; i++) {
    const z=start+i*length/boards, end=start+(i+1)*length/boards;
    plank(tones[i%3],-.947,.947,z+.012,end-.012,.006);
    plank(ramp ? gold : 0xedb46f,-.947,.947,z+.014,z+.044,.009);
    const a=Math.sin(i*413)*.55;
    plank(ramp ? 0xffac42 : 0xd9975e,a-.27,a+.27,z+.14,z+.16,.009);
    plank(ramp ? 0xd77b24 : 0xac6739,-a-.3,-a+.18,end-.164,end-.146,.009);
  }
  for(const side of sides) {
    const x=side*1.006;
    plank(gold,x-.064,x+.064,start,start+length,.018);
    plank(gilt,x-.035,x+.035,start,start+length,.022);
    if(ramp) {
      const edge=side*1.067;
      const lip:Point=[edge,h,0], toe:Point=[edge,.014,length];
      const base:Point=[edge,.001,length], back:Point=[edge,0,0];
      if(side>0)p.quad(wood,lip,toe,base,back);
      else p.quad(wood,back,base,toe,lip);
    }
  }
  if(!ramp)return;
  // Three forward-facing arrowheads on the gold ramp. Their dark lower
  // edges remain legible when the approach is foreshortened.
  for(const fraction of [.19,.49,.79]) {
    const z=length*fraction;
    for(const side of sides) {
      const x=side*.656;
      for(const edge of [true,false]) {
        const y=edge ? .018 : .03;
        const nose=z-.463+(edge ? .096 : 0), tail=nose+.75;
        const point=(x:number,z:number):Point=>[x,surface(z)+y,z];
        const a=point(0,nose+.49), b=point(x,tail+.49), c=point(x,tail), d=point(0,nose);
        const color=edge ? brass : gilt;
        if(side>0)p.quad(color,a,b,c,d);
        else p.quad(color,d,c,b,a);
      }
    }
  }
}

function float(p: Parts, length:number, h:number, ramp:boolean, moving:boolean, rampLength:number) {
  const paint=moving ? berry : pine, shade=moving ? ruby : spruce;
  const z=-length/2;
  p.box(walnut,[0,.23,z],[2.28,.245,length+.064]);
  p.box(shade,[0,(h+.26)/2,z],[2.101,h-.35,length]);
  p.box(brass,[0,.43,z],[2.222,.156,length+.07]);
  p.box(gold,[0,.526,z],[2.265,.051,length+.074]);
  p.box(paint,[0,h-.189,z],[2.16,.269,length+.059]);
  p.box(ivory,[0,h-.055,z],[2.292,.107,length+.08]);
  const count=Math.max(1,Math.round(length/3.7));
  const span=length/count;
  for (let i=0; i<count; i++) {
    const center=-(i+.5)*span;
    for (const side of sides) {
      // Slatted luggage panels, brass moulding and illuminated windows.
      const x=side*1.065;
      p.box(paint,[x,h*.574,center],[.057,h*.576,span-.085]);
      p.box(brass,[x*1.03,h*.59,center],[.067,h*.398,span*.78]);
      p.box(ivory,[x*1.064,h*.59,center],[.031,h*.356,span*.75]);
      p.box(gilt,[x*1.079,h*.61,center],[.014,h*.302,span*.718]);
      p.box(shade,[x*1.09,h*.58,center],[.019,h*.386,.098]);
      p.box(shade,[x*1.09,h*.617,center],[.017,.063,span*.743]);
      p.gem(gold,[x*1.09,h*.613,center],.106);
      p.cylinder(ink,[side*1.062,.3,center],.293,.181,[0,0,rightAngle]);
      p.cylinder(gold,[side*1.155,.3,center],.176,.036,[0,0,rightAngle]);
      p.gem(brass,[side*1.173,.3,center],.085);
      for (const end of sides) p.gem(gilt,[x*1.05,h*.876,center+end*span*.29],.076);
    }
  }
  deck(p,length,h,false);
  if(ramp) {
    deck(p,rampLength,h,true);
    return;
  }
  // The rose-red bow and pair of lamps face approaching runners. Nothing
  // projects above the walkable roof of a passing float.
  p.round(berry,[0,h*.564,.045],[2.093,h*.722,.233],.093);
  p.round(gold,[0,h*.605,.173],[1.67,.912,.116],.055);
  p.round(ruby,[0,h*.605,.203],[1.559,.81,.114],.048);
  p.box(berry,[0,h*.605,.255],[1.53,.19,.036]);
  p.box(berry,[0,h*.605,.256],[.175,.81,.037]);
  p.bow(0,h*.638,.31,1.71,gold,gilt);
  p.round(wood,[0,.314,.175],[2.333,.222,.328],.063);
  for (const side of sides) {
    p.cylinder(brass,[side*.843,.553,.184],.213,.18,[rightAngle,0,0]);
    p.oval(gilt,[side*.843,.553,.254],[.162,.162,.081]);
  }
}

export class RunnerProps {
  private readonly material = new THREE.MeshStandardMaterial({
    name:'runner-props', vertexColors:true, roughness:.5, metalness:.105,
  });
  private readonly geometry = new Map<string, THREE.BufferGeometry>();

  private place(parent: THREE.Group, key: string, build: (parts: Parts)=>void) {
    let shape=this.geometry.get(key);
    if (!shape) {
      const parts=new Parts();
      build(parts);
      shape=parts.finish();
      this.geometry.set(key,shape);
    }
    const mesh=new THREE.Mesh(shape,this.material);
    mesh.name=key;
    parent.add(mesh);
  }

  train(parent: THREE.Group, length:number, h:number, ramp:boolean, moving:boolean, rampLength:number):void {
    const key=['float',length,h,ramp,moving,rampLength].join('-');
    this.place(parent,key,p=>float(p,length,h,ramp,moving,rampLength));
  }

  barrier(parent: THREE.Group, kind:Barrier):void {
    this.place(parent,kind,{sled:carousel, hurdle:presents, arch:garland}[kind]);
  }

  dispose():void {
    for (const shape of this.geometry.values()) shape.dispose();
    this.geometry.clear();
    this.material.dispose();
  }
}
