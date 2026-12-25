import * as THREE from 'three';
import {RunnerStreet} from './runner-street.ts';
import {RunnerProps} from './runner-props.ts';
import {RunnerBoulevard} from './runner-boulevard.ts';
import type {loadRunnerScenery} from './shared.ts';
import {runnerDistance,runnerTrainZ,runnerLevel,RUNNER_LANE_WIDTH,RUNNER_RAMP_MS,runnerState} from '../../../packages/runner.ts';
import {runnerVisualPose} from './runner-presentation.ts';
import {RenderResolution} from '../../../packages/render-timing.ts';
import {contactEnvelope} from './contact-feedback.ts';

type State=ReturnType<typeof runnerState>;
const laneX=(lane:number)=>(lane-1)*RUNNER_LANE_WIDTH;
const UNIT=55;
// Chrome can reuse one empty renderer. WebKit needs a fresh backing canvas after
// re-entry; explicitly lose its old context after disposal to free the GL slot.
let idleRenderer:THREE.WebGLRenderer|null=null;
const reuseRenderer=!(/AppleWebKit/i.test(navigator.userAgent)&&!/(Chrome|Chromium|Edg|OPR|Android)/i.test(navigator.userAgent));

/** Disposable view adapter. Collision, routes and collection never depend on Three objects. */
export class RunnerWorld {
  readonly renderer:THREE.WebGLRenderer;
  private scene=new THREE.Scene();
  private camera=new THREE.PerspectiveCamera(58,1,.1,160);
  private boulevard:RunnerBoulevard;
  private street:RunnerStreet;
  private props=new RunnerProps();
  private geometries=new Set<THREE.BufferGeometry>();
  private textures=new Set<THREE.Texture>();
  private trains:{group:THREE.Group;data:ReturnType<typeof runnerLevel>['trains'][number]}[]=[];
  private obstacles:{group:THREE.Group;distance:number}[]=[];
  private coins:ReturnType<typeof runnerLevel>['stars'];
  private coinMesh:THREE.InstancedMesh;
  private snow:THREE.Points;
  private actor:THREE.Sprite;
  private atlas:THREE.Texture;
  private shadow:THREE.Mesh;
  private contact:THREE.Points;
  private contactAt=-10000;private contactX=0;private contactY=0;
  private dummy=new THREE.Object3D();
  private disposed=false;
  private lastRender=-1;
  private cameraY=5.2;
  private quality=new RenderResolution(window.devicePixelRatio||1);
  private skyline!:THREE.Mesh;

  constructor(host:HTMLElement,seed:number,actorImage:HTMLImageElement,backdropImage:HTMLImageElement,
    images:Awaited<ReturnType<typeof loadRunnerScenery>>={shops:null,pine:null,shrub:null,lamp:null}){

    if(idleRenderer?.getContext().isContextLost()){idleRenderer.dispose();idleRenderer=null;}
    this.renderer=idleRenderer??new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});idleRenderer=null;
    const canvas=this.renderer.domElement;canvas.setAttribute('aria-label','圣诞巡游立体跑酷赛道，左右换道，上滑跳跃，下滑下蹲');host.appendChild(canvas);
    for(const key of Object.keys(canvas.dataset))if(key!=='engine')delete canvas.dataset[key];
    this.renderer.setPixelRatio(this.quality.ratio);
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.setClearColor('#201d50');this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;
    this.scene.fog=new THREE.Fog('#51466b',62,150);
    this.scene.add(new THREE.HemisphereLight('#d2d9ff','#4b435b',1.65));
    const sun=new THREE.DirectionalLight('#ffdcac',2.35);sun.position.set(-10,18,8);this.scene.add(sun);
    const contactGeometry=new THREE.BufferGeometry();contactGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(36),3));this.geometries.add(contactGeometry);
    this.contact=new THREE.Points(contactGeometry,new THREE.PointsMaterial({color:'#edf7ff',size:.075,transparent:true,opacity:0,depthWrite:false}));this.contact.frustumCulled=false;this.scene.add(this.contact);
    this.boulevard=new RunnerBoulevard(this.scene);
    this.street=new RunnerStreet(this.scene,images);
    this.backdrop(backdropImage);
    const level=runnerLevel(seed);
    for(const train of level.trains){
      const group=new THREE.Group();
      const length=-runnerTrainZ(train,train.startAt,true);
      const rampLength=runnerDistance(train.startAt)-runnerDistance(train.startAt-RUNNER_RAMP_MS);
      this.props.train(group,length,train.height/UNIT,train.ramp,train.moving,rampLength);
      group.position.x=laneX(train.lane);
      this.trains.push({group,data:train});
      this.scene.add(group);
    }
    for(const obstacle of level.obstacles){
      const group=new THREE.Group();
      this.props.barrier(group,obstacle.kind);
      group.position.set(laneX(obstacle.lane),obstacle.height/UNIT,0);
      this.obstacles.push({group,distance:runnerDistance(obstacle.hitAt)});
      this.scene.add(group);
    }
    const shape=new THREE.Shape();
    for(let i=0;i<10;i++){const a=i*Math.PI/5+Math.PI/2,r=i%2?.17:.34;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?shape.lineTo(x,y):shape.moveTo(x,y);}shape.closePath();
    const starGeometry=new THREE.ExtrudeGeometry(shape,{depth:.09,bevelEnabled:true,bevelThickness:.065,bevelSize:.047,bevelSegments:2,steps:1});this.geometries.add(starGeometry);
    const vertices=starGeometry.getAttribute('position');
    const gold=new THREE.Color('#ffbd15'), gleam=new THREE.Color('#fff6aa');
    const edge=new THREE.Color('#a14710'), face=new THREE.Color();
    const colors=new Float32Array(vertices.count*3);
    for(let i=0;i<vertices.count;i++){
      const height=vertices.getY(i);
      const front=vertices.getZ(i)>.15;
      if(front)face.copy(gold).lerp(gleam,.48+height*1.25);
      else face.copy(edge).lerp(gold,.42+height);
      face.toArray(colors,i*3);
    }
    starGeometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    const starMat=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
    this.coins=level.stars;this.coinMesh=new THREE.InstancedMesh(starGeometry,starMat,this.coins.length);this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.coinMesh.frustumCulled=false;this.scene.add(this.coinMesh);
    this.atlas=new THREE.Texture(actorImage);this.atlas.colorSpace=THREE.SRGBColorSpace;this.atlas.repeat.set(.25,1/3);this.atlas.needsUpdate=true;this.textures.add(this.atlas);
    this.actor=new THREE.Sprite(new THREE.SpriteMaterial({map:this.atlas,toneMapped:false,transparent:true,depthWrite:false,alphaTest:.04}));this.actor.scale.set(3.1,3.1,1);this.actor.center.set(.5,.07);this.scene.add(this.actor);
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=64;shadowCanvas.height=64;const ctx=shadowCanvas.getContext('2d')!;
    const gradient=ctx.createRadialGradient(32,32,1,32,32,32);gradient.addColorStop(0,'#251630c2');gradient.addColorStop(.46,'#2b203f7f');gradient.addColorStop(1,'#261a4400');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
    const shadowTexture=new THREE.CanvasTexture(shadowCanvas);this.textures.add(shadowTexture);
    const shadowGeometry=new THREE.PlaneGeometry(1,1);this.geometries.add(shadowGeometry);
    this.shadow=new THREE.Mesh(shadowGeometry,new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false}));this.shadow.rotation.x=-Math.PI/2;this.shadow.scale.set(2.1,1.2,1);this.scene.add(this.shadow);
    for(const {group} of this.obstacles){
      const shade=this.shadow.clone();
      shade.position.y=.032;
      shade.scale.set(3.1,2.05,1);
      group.add(shade);
    }
    const positions=new Float32Array(180*3);for(let i=0;i<180;i++){positions[i*3]=(Math.sin(i*91.37)*.5+.5)*30-15;positions[i*3+1]=(i%23)/23*13;positions[i*3+2]=-(i%41)/41*75;}
    const snowGeometry=new THREE.BufferGeometry();snowGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3));this.geometries.add(snowGeometry);
    this.snow=new THREE.Points(snowGeometry,new THREE.PointsMaterial({color:'#d7eaf5',size:.065,transparent:true,opacity:.65,depthWrite:false}));this.scene.add(this.snow);
  }
  private backdrop(image:HTMLImageElement){
    // Keep the painted facade at the 3D ground horizon. A screen-stretched
    // background would hide the castle behind the road and distort it on phones.
    this.scene.background=new THREE.Color('#201d50');
    const texture=new THREE.Texture(image);texture.colorSpace=THREE.SRGBColorSpace;
    texture.repeat.y=.91;texture.offset.y=.09;texture.needsUpdate=true;this.textures.add(texture);
    const geometry=new THREE.PlaneGeometry(1,1);this.geometries.add(geometry);
    this.skyline=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map:texture,fog:false,toneMapped:false,depthWrite:false}));
    this.skyline.position.z=-130;this.skyline.renderOrder=-1;this.scene.add(this.skyline);
  }
  resize(width:number,height:number){
    if(!width||!height||this.disposed)return;
    this.renderer.setSize(width,height,false);this.camera.aspect=width/height;this.camera.updateProjectionMatrix();
    const w=Math.max(210,2*140*Math.tan(61*Math.PI/360)*this.camera.aspect*1.08),h=w/(16/9)*.91;
    this.skyline.scale.set(w,h,1);this.skyline.position.y=h/2-.6;
  }
  render(t:number,state:State,reduced:boolean,active:boolean,now:number){
    if(this.disposed||!active&&this.lastRender>=0&&now-this.lastRender<200)return;
    const delta=Math.min(50,Math.max(0,now-this.lastRender));
    const ratio=this.quality.sample(now,active);if(this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio);
    this.lastRender=now;
    const distance=runnerDistance(t),matrix=this.dummy;
    this.boulevard.update(distance);
    this.street.update(distance);
    for(const train of this.trains){
      const z=runnerTrainZ(train.data,t);train.group.position.z=z;train.group.visible=z> -140&&runnerTrainZ(train.data,t,true)<20;
    }
    for(const o of this.obstacles){o.group.position.z=distance-o.distance;o.group.visible=o.group.position.z> -110&&o.group.position.z<14;}
    const collected=new Set(state.collected);
    let count=0;
    for(const coin of this.coins){
      const z=distance-runnerDistance(coin.at);
      if(z < -100) break;
      if(z > 10 || collected.has(coin.id))continue;
      const phase=t/290+coin.id*.48;
      matrix.position.set(laneX(coin.lane),coin.height/UNIT+.14+(reduced?0:Math.sin(phase)*.055),z);
      matrix.rotation.set(0,reduced?0:Math.sin(phase)*.85,.06);
      matrix.updateMatrix();
      this.coinMesh.setMatrixAt(count++,matrix.matrix);
    }
    this.coinMesh.count=count;
    this.coinMesh.instanceMatrix.needsUpdate=true;
    const x=laneX(state.visualLane),y=Math.max(0,state.height)/UNIT;
    const pose=runnerVisualPose(t,state,reduced,active),frame=pose.frame;
    this.atlas.offset.set(frame%4*.25,1-(Math.floor(frame/4)+1)/3);
    this.actor.position.set(x,y+.09+pose.bob,0);this.actor.scale.set(pose.scaleX,pose.scaleY,1);
    const actorMaterial=this.actor.material as THREE.SpriteMaterial;
    actorMaterial.rotation=pose.lean;
    actorMaterial.opacity=t-state.lastHit<800&&Math.floor(t/85)%2?.35:1;
    this.shadow.position.set(x,state.surface/UNIT+.045,0);this.shadow.scale.set(2.1*(1-Math.min((state.height-state.surface)/260,.4)),1.2,1);
    if(state.lastLand!==this.contactAt){this.contactAt=state.lastLand;this.contactX=x;this.contactY=state.surface/UNIT;}
    const landingAge=t-state.lastLand,contact=reduced||state.lastLand<=0?0:contactEnvelope(landingAge,300);
    this.contact.visible=contact>0;
    if(contact>0){const positions=this.contact.geometry.getAttribute('position') as THREE.BufferAttribute,u=landingAge/300;
      for(let i=0;i<12;i++){const a=i/12*Math.PI*2,r=.28+u*(.55+i%3*.12);positions.setXYZ(i,this.contactX+Math.cos(a)*r,this.contactY+.04+Math.sin(u*Math.PI)*(.12+i%3*.07),Math.sin(a)*r*.55+u*.8);}
      positions.needsUpdate=true;(this.contact.material as THREE.PointsMaterial).opacity=(1-u)*.65;
    }
    this.cameraY+=(5.2+Math.min(y,2.1)*.58-this.cameraY)*(1-Math.exp(-delta/180));
    this.camera.position.set(reduced?0:x*.18,this.cameraY-contact*.065,10);
    this.camera.lookAt(reduced?0:x*.12,1.2+y*.36,-18);
    this.camera.fov=58+(reduced?0:Math.min(t/50000,1)*3);this.camera.updateProjectionMatrix();
    this.snow.visible=!reduced;this.snow.position.y=-(t/1000%3);this.snow.position.z=t/250%8-5;
    this.renderer.render(this.scene,this.camera);
  }
  get stats(){return{calls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,textures:this.renderer.info.memory.textures,geometries:this.renderer.info.memory.geometries,programs:this.renderer.info.programs?.length,pixelRatio:this.renderer.getPixelRatio()};}
  dispose(){
    if(this.disposed)return;
    this.disposed=true;
    this.street.dispose();
    this.boulevard.dispose();
    for(const {group} of [...this.trains,...this.obstacles])group.removeFromParent();
    this.props.dispose();
    const mats=new Set<THREE.Material>();this.scene.traverse(object=>{if('material'in object){const material=(object as THREE.Mesh).material;for(const m of Array.isArray(material)?material:[material])mats.add(m);}});
    for(const m of mats)m.dispose();for(const g of this.geometries)g.dispose();for(const tex of this.textures)tex.dispose();this.coinMesh.dispose();this.scene.clear();
    this.renderer.renderLists.dispose();this.renderer.domElement.remove();
    if(reuseRenderer&&!idleRenderer&&!this.renderer.getContext().isContextLost()){
      this.renderer.setSize(1,1,false);this.renderer.info.reset();idleRenderer=this.renderer;
    }else{this.renderer.domElement.remove();this.renderer.dispose();this.renderer.forceContextLoss();}
  }
}
