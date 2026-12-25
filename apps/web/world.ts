import {drawPhotoNames,photoSpotAt} from './photo-composition.ts';
import {onViewportChange} from './viewport.ts';
import Phaser from 'phaser';
import {PARK_FONT,readyParkFont} from './typography.ts';
import { Client, type Room } from '@colyseus/sdk';
import { GAMES, LANDMARKS, WORLD_SIZE, WORLD_SPAWN, WALK_SPEED, type GameInfo, type Player } from '../../packages/protocol.ts';
import {recoverWalkPoint,walkable,walkStep} from '../../packages/navigation.ts';
import { GUIDE_CORRECTION_RADIUS, GUIDE_SETTLE_MS, guideInput, planWalk, reachedGuideGoal, sendGuideInput, type GuidedRoute } from './park-navigation.ts';
import { questArrival } from '../../packages/park.ts';
import { decodeMotion, type Motion } from '../../packages/network.ts';
import { NPC_TEXTURES } from './assets.ts';
import { STALL_HOSTS } from './stall-hosts.ts';
import { CarnivalScenery } from './scenery.ts';
import { ParkEnvironment, preloadPark } from './park-environment.ts';
import {hasParkPreview} from './park-stream.ts';
import { createGroundedActor,updateGroundedActor,setActorPose,type ActorVisual } from './grounded-actor.ts';
import { ParkActivity } from './park-activity.ts';
import { NEARBY_PLAYER_LIMIT, nearbyPlayers } from '../../packages/presence.ts';
import { bufferPosition, interpolatedPosition, type PositionSample } from '../../packages/locomotion.ts';
import { dressVisitor, visitorPalette } from './visitor-accessories.ts';
import { ATTRACTIONS, nearbyAttraction, attractionAt, ATTRACTION_LIGHT_MS, type Attraction, type ParkJunction } from './park-discovery.ts';
import {STAGE_SHOW_DURATION,stageCamera} from '../../packages/stage-performance.ts';
import {ParkSecrets} from './park-secrets-effects.ts';
import {CASTLE_SHOW_DURATION} from './castle-light-show.ts';
import {TREE_WISH_DURATION} from './tree-wish-effect.ts';
import {beginGesture,endGesture,GestureSheets} from './visitor-gestures.ts';
import {GESTURE_COOLDOWN_MS,WAND_COOLDOWN_MS,greetingGesture,isParkGesture,type ParkGesture,type SocialGesture} from '../../packages/gestures.ts';
import {nearbySecret,secretDistance,secretSpot,type SecretSpot,type SecretId,type Wish} from './park-secrets.ts';
import {residentApproach,type ResidentIdentity} from './residents.ts';
import {FAR_STEP,VIEW_KEY,ParkKeyboard,manualCamera,landmarkCamera,ferrisCamera,savedViewStep} from './park-input.ts';
import {GreetingBubbles} from './greeting-bubbles.ts';
import {greetingText,GREETING_COOLDOWN_MS,type GreetingRequest,type GreetingMessage} from '../../packages/greetings.ts';
import {readCostume,saveCostume,activateCostume,costumeIndex,costumeTexture} from './costumes.ts';
import {frameBlend} from '../../packages/render-timing.ts';
import {onSceneDispose} from './scene-lifetime.ts';
import {ParkAmbience} from './park-ambience.ts';
import {playParkSound} from './park-sound.ts';
import {bufferSkate,ICE_VISITOR_LIMIT,interpolatedSkate,rinkCamera,SKATE_DURATION,visitorSkatePose,type SkateSample} from './ice-skating.ts';
import {ParkProgramClock} from '../../packages/park-program.ts';
import {ParkProgram} from './park-program.ts';
import {ResidentStoryWorld} from './resident-story-world.ts';
import {emptyResidentMemory,type ResidentMemory} from './resident-story.ts';
import {logicalCameraSize,renderBufferSize} from './render-resolution.ts';
import {PARK_SKY_TOP} from './park-night-sky.ts';
import {retryAdmission,transientRoomJoin} from '../../packages/admission-retry.ts';

export type Wayfinding = {title:string;showStatus:boolean;progress:number;seconds:number;points:{x:number;y:number}[]};
export type WorldUI = { onWideView?(wide:boolean):void;onUnavailable?(message:string):void;onMoving?(value:boolean):void;onStatus(value: string): void; onOnline(value: number): void; onNear(value: GameInfo | null): void; onNpc(game: GameInfo): void; onEmote(value: string): void; onArea(value: string): void; onReady():void; onLoadProgress?(percent:number):void; onRoute(value:Wayfinding|null):void; onAttraction(value:Attraction|null):void;onAttractionPlay(id:string,until:number):void;onJunction(value:ParkJunction):void;onSecretNear(value:SecretSpot|null):void;onSecretMessage(value:string):void;onGiftBlessing?():void;onWish():void;onSitting?(value:boolean):void;onSkating?(value:boolean):void;onResidentNear?(value:ResidentIdentity|null):void;onResident?(value:ResidentIdentity):void;onDiscovery?(id:string):void;onPhotoSpot?(value:ReturnType<typeof photoSpotAt>):void };
type Avatar = { view: Phaser.GameObjects.Container; player: Player; actor:ActorVisual; samples:PositionSample[]; label:Phaser.GameObjects.Text; show:boolean; skating:boolean; skateAge:number; skateSamples:SkateSample[] };
export class WorldController {
  game: Phaser.Game | null = null; scene: Village | null = null; room: Room | null = null;
  input = { x: 0, y: 0 }; paused = false; selfId = ''; destroyed = false;
  canSendViewport=false;
  private disconnected=false;
  // The socket can be open before the room has accepted the reconnect.
  // Local inputs and viewports describe this frame and must never queue.
  get activeRoom(){return !this.disconnected&&!this.destroyed&&this.room?.connection.isOpen?this.room:null;}
  private resetConnection(disconnected:boolean){
    this.disconnected=disconnected;
    this.canSendViewport=false;
    this.input={x:0,y:0};
    const scene=this.scene;
    if(!scene)return;
    scene.keyboard?.reset();
    if(disconnected){
      scene.serverPosition=null;
      scene.cancelGesture();
      scene.secrets?.stopStage();
      scene.stopSkate('连接中断，已回到冰场入口。');
      scene.clearPeers();
    }else scene.retryArt();
  }
  greetingAt=0;
  costume=0;
  lastFrame=performance.now();
  programClock=new ParkProgramClock();
  storyMemory=emptyResidentMemory();
  renderScale=1;
  private renderResizeObserver:ResizeObserver|null=null;
  constructor(private root: HTMLElement, public ui: WorldUI, private token: string,public employee='',public playerName='游园客') {this.costume=readCostume(employee);activateCostume(this.costume);}
  logicalViewport(camera=this.scene?.cameras.main){
    if(!camera)return {width:this.root.clientWidth,height:this.root.clientHeight};
    return logicalCameraSize(camera,this.renderScale);
  }
  async connect() {
    const endpoint = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/realtime`;
    try {
      const client = new Client(endpoint);
      const room=await retryAdmission(()=>client.joinOrCreate('carnival',{token:this.token,costume:this.costume}),error=>!this.destroyed&&transientRoomJoin(error));
      // The authenticated seat already supports reconnecting, including a Wi-Fi
      // drop immediately after entry. The SDK otherwise refuses its first 5s.
      room.reconnection.minUptime=0;
      if (this.destroyed) { await room.leave(); return; } this.room = room;
      room.onMessage('welcome', (data: { self: string;viewport?:boolean;serverNow?:number }) => { this.selfId = data.self;this.canSendViewport=data.viewport===true;this.scene?.clearPeers();room.send('costume',this.costume);if(typeof data.serverNow==='number'&&!this.programClock.ready)this.programClock.sync(data.serverNow,performance.now());room.send('program-clock',performance.now()); });
      room.onMessage('program-clock',(data:{serverNow:number;sentAt:number})=>{if(data&&typeof data.serverNow==='number'&&typeof data.sentAt==='number')this.programClock.sync(data.serverNow,performance.now(),data.sentAt);});
      // Ignore any in-flight legacy shadow frame during a rolling update.
      room.onMessage('crowd',()=>{});
      room.onMessage('positions', (bytes: Uint8Array) => { const data = decodeMotion(bytes); this.selfId = data.self.id; this.ui.onOnline(data.online); this.scene?.receiveMotion(data); });
      room.onMessage('presence', (data: { players: Player[]; remove: string[] }) => this.scene?.receive(data));
      room.onMessage('skate-state', (data: {id:string;active:boolean;angle:number;direction:number}) => this.scene?.receiveSkate(data));
      room.onMessage('emote', (data:GreetingMessage) => {
        const message=greetingText(data.text?{text:data.text}:data.value);
        if(message)this.scene?.bubble(data.id,message.text,data.name,greetingGesture(data.value));
      });
      room.onMessage('gesture',({id,action}:{id:string;action:unknown})=>{
        if(id!==this.selfId&&isParkGesture(action))this.scene?.showGesture(id,action);
      });
      room.onError((_code: number, message?: string) => this.ui.onStatus(message || '正在恢复连接'));
      room.onDrop(() => {if(this.destroyed)return;this.resetConnection(true);this.ui.onStatus('正在重新连接…');});
      room.onReconnect(() => {if(this.destroyed)return;this.resetConnection(false);room.send('resync');room.send('busy',this.paused);this.ui.onStatus('已连接');});
      room.onLeave((code: number) => {if(this.destroyed)return;this.resetConnection(true);const message=code === 4001 ? '账号已在另一处进入，请重新载入园区。' : '连接已断开，请检查网络后重新载入园区。';this.ui.onStatus(message);this.ui.onUnavailable?.(message);});
      room.send('resync');room.send('busy', this.paused); this.ui.onStatus('已连接');
    } catch (error) {if(this.destroyed)return;this.ui.onStatus(error instanceof Error ? error.message : '连接失败，请刷新重试');this.ui.onUnavailable?.('暂时连不上网络，请检查网络后重新载入园区。');}
  }
  async boot() {
    await readyParkFont();if(this.destroyed)return;
    const controller = this;
    Object.assign(window, { __carnivalWorld: this });
    const initial=renderBufferSize(this.root);
    this.renderScale=initial.scale;
    // An alpha-enabled context also composites correctly in WebKit. Its opaque
    // context can have valid GL pixels while the page displays a blank layer.
    const game=this.game=new Phaser.Game({ type: Phaser.AUTO, parent: this.root, width: initial.width, height: initial.height, backgroundColor: '#eee5d6', transparent: true, antialias: true, scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.CENTER_BOTH }, fps: { target: 120,limit:0,smoothStep:false },loader:{timeout:15000,maxRetries:1}, scene: class extends Village { constructor() { super(controller); } }, audio: { noAudio: true } });
    let appliedWidth=0,appliedHeight=0,appliedScale=0,observedDensity=window.devicePixelRatio;
    const resizeRenderer=()=>{
      if(this.destroyed||!this.game)return;
      observedDensity=window.devicePixelRatio;
      const next=renderBufferSize(this.root);
      const priorScale=this.renderScale;
      this.renderScale=next.scale;
      if(next.width===appliedWidth&&next.height===appliedHeight&&next.scale===appliedScale&&game.canvas.clientWidth===this.root.clientWidth&&game.canvas.clientHeight===this.root.clientHeight)return;
      appliedWidth=next.width;appliedHeight=next.height;appliedScale=next.scale;
      // Tie the displayed canvas to the viewport; Phaser reads its CSS rect
      // during resize to map clicks into the higher resolution buffer.
      game.canvas.style.width='100%';
      game.canvas.style.height='100%';
      game.scale.resize(next.width,next.height);
      const camera=this.scene?.cameras.main;
      if(camera&&next.scale!==priorScale)camera.setZoom(camera.zoom*next.scale/priorScale);
    };
    resizeRenderer();
    this.renderResizeObserver=new ResizeObserver(resizeRenderer);
    this.renderResizeObserver.observe(this.root);
    window.addEventListener('orientationchange',resizeRenderer,{passive:true});
    const syncProgram=()=>{if(!document.hidden)this.activeRoom?.send('program-clock',performance.now());};
    document.addEventListener('visibilitychange',syncProgram);game.events.once(Phaser.Core.Events.DESTROY,()=>document.removeEventListener('visibilitychange',syncProgram));
    let wakeAt=0,contextLost=false;
    const lost=(event:Event)=>{event.preventDefault();contextLost=true;this.scene?.secrets?.stopStage();this.scene?.stopSkate();this.input={x:0,y:0};this.activeRoom?.send('move',{dx:0,dy:0});this.ui.onUnavailable?.('画面暂时中断，正在等待浏览器恢复。也可以重新载入园区。');};
    const restored=()=>{if(this.destroyed)return;contextLost=false;this.lastFrame=performance.now();wakeAt=0;this.ui.onUnavailable?.('');if(!document.hidden)game.loop.wake();};
    game.canvas.addEventListener('webglcontextlost',lost);game.canvas.addEventListener('webglcontextrestored',restored);
    const watchdog=setInterval(()=>{
      const now=performance.now();
      // Switching monitors can change the density without resizing the world.
      if(!document.hidden&&!contextLost&&!Object.is(observedDensity,window.devicePixelRatio))resizeRenderer();
      if(this.destroyed||document.hidden||this.paused||!this.scene?.self||contextLost){this.lastFrame=now;wakeAt=0;return;}
      if(now-this.lastFrame<6000){wakeAt=0;return;}
      if(!wakeAt){wakeAt=now;game.loop.wake();}
      else if(now-wakeAt>6000)this.ui.onUnavailable?.('画面没有恢复，请重新载入园区继续游玩。');
    },2000);
    game.events.once(Phaser.Core.Events.DESTROY,()=>{clearInterval(watchdog);game.canvas?.removeEventListener('webglcontextlost',lost);game.canvas?.removeEventListener('webglcontextrestored',restored);this.renderResizeObserver?.disconnect();this.renderResizeObserver=null;window.removeEventListener('orientationchange',resizeRenderer);});
    game.scale.on(Phaser.Scale.Events.RESIZE,()=>{
      // Resizing clears WebGL's backbuffer even while a DOM panel pauses the
      // park. Repaint once, then sleep again without allowing player movement.
      if(!this.paused||document.hidden||!this.scene)return;
      game.events.once(Phaser.Core.Events.POST_RENDER,()=>this.sleepIfPaused());
      game.loop.wake();
    });
    void this.connect();
  }
  navigate(game: GameInfo) { this.scene?.navigate(game); }
  setCostume(index:number){
    this.costume=costumeIndex(index);
    saveCostume(this.employee,this.costume);
    const actor=this.scene?.self?.getData('actor') as ActorVisual|undefined;
    if(actor&&this.scene){
      dressVisitor(this.scene,actor,visitorPalette(this.employee),this.costume);
      if(this.scene.secrets.stageAge>=0)this.scene.prepareGestures();
    }
    this.activeRoom?.send('costume',this.costume);
  }
  visit(point: { x: number; y: number;title?:string }) { this.scene?.visit(point); }
  interact(id:string){return this.scene?.interact(id)||false;}
  discover(id:SecretId,guide=false){
    const spot=secretSpot(id);
    if(guide&&spot&&(id==='gift'||id==='snow-entry'||id==='train')){this.visit({...spot,title:id==='train'?'去小火车站台':`去${spot.title}`});return;}
    this.scene?.seekSecret(id);
  }
  waveGlowstick(){this.scene?.waveGlowstick();}
  gesture(action:SocialGesture){return this.scene?.sendGesture(action)??false;}
  talk(id:string){this.scene?.talkResident(id);}
  findResident(id:string,from:string){this.scene?.talkResident(id,true,from);}
  setStory(memory:ResidentMemory){this.storyMemory=memory;this.scene?.storyWorld?.setMemory(memory);}
  endTalk(){this.scene?.endResident();}
  wish(value:Wish){return this.scene?.makeWish(value)||false;}
  cancelRoute(){this.scene?.cancelRoute();}
  setWideView(wide:boolean){this.scene?.changeView(wide?FAR_STEP:0);}
  getPosition() { return this.scene ? { ...this.scene.position } : { ...WORLD_SPAWN }; }
  async snapshot(frame?:{x:number;y:number;width:number;height:number},name=this.playerName):Promise<HTMLCanvasElement>{
    const game=this.game,scene=this.scene;if(!game||!scene||this.destroyed)return Promise.reject(new Error('地图还没准备好，请稍等。'));
    if(document.hidden)return Promise.reject(new Error('请回到游园会页面再拍照。'));
    const view=scene.cameras.main.worldView;
    const capture=frame||{x:view.x,y:view.y,width:view.width,height:view.height};
    const bodies=[(scene.self.getData('actor') as ActorVisual).body];
    for(const {view,actor} of scene.avatars.values()){
      if(view.x>=capture.x&&view.x<=capture.x+capture.width&&view.y>=capture.y&&view.y<=capture.y+capture.height)bodies.push(actor.body);
    }
    const releaseGround=await scene.environment.ground.prepareRegion(capture);
    try{await scene.environment.stream.preparePhoto(photoSpotAt(scene.position)?.id,bodies);}
    catch(error){releaseGround();throw error;}
    if(this.destroyed||scene!==this.scene){releaseGround();throw new Error('地图已经关闭，请重新入园后拍照。');}
    return new Promise<HTMLCanvasElement>((resolve,reject)=>{
      const camera=scene.cameras.main,previous={zoom:camera.zoom,x:camera.scrollX,y:camera.scrollY,width:camera.width,height:camera.height,offset:camera.followOffset.clone(),lerp:camera.lerp.clone(),mapExport:scene.mapExport};
      const region=frame||{x:camera.worldView.x,y:camera.worldView.y,width:camera.worldView.width,height:camera.worldView.height};
      const width=1000,height=Math.round(width*region.height/region.width),zoom=width/region.width;
      const markers=[...scene.self.list.filter(p=>p.name==='photo-hidden'),...[...scene.avatars.values()].map(p=>p.label),scene.scenery.badge,scene.scenery.groundFocus,scene.trail] as (Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible)[];
      const peers=[...scene.avatars.values()].map(a=>({a,visible:a.view.visible}));
      const visibility=markers.map(p=>p.visible);
      let target:Phaser.Textures.DynamicTexture|null=null,restored=false;
      const restore=()=>{if(restored)return;restored=true;markers.forEach((p,i)=>{if(p.scene)p.setVisible(visibility[i]);});
        for(const {a,visible} of peers)if(a.view.scene)a.view.setVisible(visible);
        scene.mapExport=previous.mapExport;camera.setSize(previous.width,previous.height).setZoom(previous.zoom).startFollow(scene.self,false,previous.lerp.x,previous.lerp.y,previous.offset.x,previous.offset.y).setScroll(previous.x,previous.y).setLerp(0,0);
        camera.preRender();scene.environment.lastCull=scene.environment.ground.lastCull=scene.scenery.lastCull=-Infinity;scene.programme.update(scene.position,false,true,scene.secrets.effects.some(e=>e.id==='castle'));scene.environment.update(scene.time.now,scene.position,true);scene.scenery.update(scene.time.now,[scene.position],true);
        game.events.once(Phaser.Core.Events.POST_RENDER,()=>{camera.setLerp(previous.lerp.x,previous.lerp.y);this.sleepIfPaused();});game.loop.wake();
      };
      const timer=setTimeout(()=>{restore();target?.destroy();reject(new Error('照片暂时未生成，请再试一次。'));},4000);
      try{
        // An offscreen framebuffer keeps the real canvas untouched. Resizing
        // WebKit's visible WebGL backbuffer can blank its composited layer.
        scene.mapExport=true;camera.stopFollow().setSize(width,height).setZoom(zoom).centerOn(region.x+region.width/2,region.y+region.height/2);camera.preRender();
        scene.environment.lastCull=scene.environment.ground.lastCull=scene.scenery.lastCull=-Infinity;scene.programme.update(scene.position,false,true,scene.secrets.effects.some(e=>e.id==='castle'));scene.environment.update(scene.time.now,scene.position,true);scene.scenery.update(scene.time.now,[scene.position],true);
        // The portrait can be wider than a phone's live view. Include nearby
        // peers already received from the room who stand inside this framing.
        const group=peers.filter(({a:{view:{x,y}}})=>x>=region.x+34&&x<=region.x+region.width-34&&y>=region.y+132&&y<=region.y+region.height-36);
        group.forEach(({a})=>a.view.setVisible(true));
        const people=[{name,x:scene.self.x,y:scene.self.y},...group.map(({a})=>({name:a.player.name,x:a.view.x,y:a.view.y}))].map(p=>({name:p.name,x:(p.x-region.x)*zoom,y:(p.y-region.y)*zoom}));
        markers.forEach(p=>p.setVisible(false));
        target=scene.textures.addDynamicTexture('keepsake-'+Date.now(),width,height)!;
        target.camera.setZoom(zoom).centerOn(region.x+region.width/2,region.y+region.height/2);
        // The capture list excludes entire NPC containers, including shadows
        // and accessories. Keep their live visibility and real players intact.
        scene.children.depthSort();
        const residents=new Set<Phaser.GameObjects.GameObject>(scene.scenery.residents.map(r=>r.view));
        const photographed=scene.children.getChildren().filter(p=>p.willRender(target!.camera)&&!residents.has(p)&&p!==scene.activity.greeting&&!p.getData('game-host'));
        target.draw(photographed);target.render();
        target.snapshot(image=>{
          clearTimeout(timer);restore();target?.destroy();target=null;
          if(!(image instanceof HTMLImageElement)){reject(new Error('此浏览器暂时无法拍照，请换个浏览器试试。'));return;}
          try{const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);drawPhotoNames(ctx,people,image.width,image.height);
            // PhotoKeepsake draws this into the final souvenir. Avoid an
            // intermediate synchronous PNG encode, base64 copy and decode.
            resolve(canvas);
          }catch(error){reject(error);}
        });
        restore();
      }catch(error){clearTimeout(timer);restore();target?.destroy();reject(error);}
    }).finally(releaseGround);
  }

  // The arrival overlay pauses movement immediately, but the camera still
  // needs to render before the ground loader can determine its first region.
  sleepIfPaused(){
    if(this.paused&&this.scene?.environment?.ground.ready)this.game?.loop.sleep();
  }
  setPaused(value: boolean) {
    this.paused=value;this.input={x:0,y:0};
    if(value){this.ui.onMoving?.(false);this.scene?.cancelGesture();this.scene?.secrets?.stopStage();this.scene?.stopSkate();}
    this.scene?.keyboard?.reset();
    this.activeRoom?.send('busy',value);this.activeRoom?.send('move',{dx:0,dy:0});
    if(this.scene&&this.game&&!document.hidden){
      if(value)this.game.events.once(Phaser.Core.Events.POST_RENDER,()=>this.sleepIfPaused());
      this.game.loop.wake();
    }
  }
  emote(value:GreetingRequest) {const room=this.activeRoom;if(!room||!greetingText(value)||Date.now()-this.greetingAt<GREETING_COOLDOWN_MS)return false;this.greetingAt=Date.now();room.send('emote',value);return true;}
  destroy() { this.destroyed = true; void this.room?.leave();if(this.game){this.game.destroy(true);this.game.loop.wake();}this.game = null; }
}

class Village extends Phaser.Scene {
  position = { ...WORLD_SPAWN }; self!: Phaser.GameObjects.Container;
  avatars = new Map<string, Avatar>(); nearby: GameInfo | null = null;
  path: { x: number; y: number }[] = []; destination: GameInfo | null = null;
  routeTarget: {x:number;y:number}|null=null; routeClearance=48;lastRepath=0; blockedFor=0;
  private routeWaitAt:number|null=null;private routeRetries=0;private routeRecoveryLength=Infinity;
  private lastSentInput={x:0,y:0};
  serverPosition: {x:number;y:number}|null=null;
  lastViewport=0;lastCrowd=0;crowdIds:string[]=[];
  lastSend = 0; lastNear = 0; lastSkateSync=0; keyboard!:ParkKeyboard;keys!:ParkKeyboard['keys'];
  scenery!: CarnivalScenery; environment!: ParkEnvironment; trail!: Phaser.GameObjects.Graphics; area = ''; npcPressed = false; mapExport = false;
  greetings!:GreetingBubbles;
  private gestureSheets!:GestureSheets;
  private lastGesture=-Infinity;
  private lastWand=-Infinity;
  activity!:ParkActivity;routeTitle='';routeLength=0;
  private lastTrail=-Infinity;
  private rippleAt:number|null=null;
  attraction:Attraction|null=null;
  pendingAttraction:Attraction|null=null;
  secrets!:ParkSecrets;pendingSecret:SecretSpot|null=null;secret:SecretSpot|null=null;wasSitting=false;
  private skating:{age:number;angle:number;direction:number;stroke:number}|null=null;
  private trainWasNear=false;
  pendingResident:string|null=null;residentNear='';residentReferral:string|undefined;
  photoSpotId='';
  wasMoving=false;
  ambience=new ParkAmbience();
  programme!:ParkProgram;storyWorld!:ResidentStoryWorld;
  private zoomStep=savedViewStep();
  private viewPlan?:ReturnType<typeof manualCamera>;
  private scenicCameraUntil=0;
  private cameraPlan({width,height}:{width:number;height:number}){
    const plan=this.viewPlan;
    if(plan&&plan.width===width&&plan.height===height&&plan.step===this.zoomStep)return plan;
    return this.viewPlan=manualCamera(width,height,this.zoomStep);
  }
  changeView(step:number,automatic=false){
    if(this.controller.paused||this.mapExport)return;
    if(!automatic&&step===0)this.scenicCameraUntil=0;
    this.zoomStep=Phaser.Math.Clamp(step,FAR_STEP,3);
    this.controller.ui.onWideView?.(this.zoomStep<=FAR_STEP/2);
    try{localStorage.setItem(VIEW_KEY,String(this.zoomStep));}catch{/* Private browsing can disallow storage. */}
  }
  private setScenicCamera(until:number){
    this.scenicCameraUntil=Math.max(this.scenicCameraUntil,until);
    if(!this.controller.paused&&!this.mapExport)this.changeView(FAR_STEP,true);
  }
  private syncScenicCamera(now:number){
    if(this.scenicCameraUntil>now){
      if(this.zoomStep!==FAR_STEP)this.changeView(FAR_STEP,true);
      return;
    }
    if(this.scenicCameraUntil!==0){
      this.scenicCameraUntil=0;
      if(this.zoomStep!==0)this.changeView(0,true);
    }
  }
  reducedMotion=matchMedia('(prefers-reduced-motion:reduce)');
  occupied:{x:number;y:number}[]=[];
  private preloadFailed=false;
  constructor(public controller: WorldController) { super('village'); }
  preload() {
    const onError=(file:Phaser.Loader.File)=>{
      if(this.preloadFailed||hasParkPreview(file.key))return;
      this.preloadFailed=true;
      this.controller.ui.onUnavailable?.('园区素材还没加载好，请检查网络后重新载入园区。');
    };
    preloadPark(this);
    const events=Phaser.Loader.Events;
    const progress=(fraction:number)=>this.controller.ui.onLoadProgress?.(Math.floor(fraction*100));
    this.load.on(events.FILE_LOAD_ERROR,onError);
    this.load.on(events.PROGRESS,progress);
    this.load.once(events.COMPLETE,()=>{
      this.load.off(events.PROGRESS,progress);
      this.load.off(events.FILE_LOAD_ERROR,onError);
    });
  }
  retryArt(){
    this.environment?.ground.retryVisible();
    this.environment?.stream.retryVisible();
  }
  create() {
    // Missing landmark textures also feed masks, bounds and animation anchors.
    // Keep the recovery action usable instead of constructing a partial scene.
    if(this.preloadFailed)return;
    this.controller.scene = this;
    this.gestureSheets=new GestureSheets(this);
    this.events.once('ground-ready',()=>{
      this.environment.stream.warmEntrance(this.position,this.scenery);
      this.controller.ui.onReady();
      if(this.controller.paused)this.game.events.once(Phaser.Core.Events.POST_RENDER,()=>this.controller.sleepIfPaused());
    });
    this.events.on('ground-error',()=>this.controller.ui.onUnavailable?.('地图画面暂时中断，请重新载入园区。'));
    this.controller.activeRoom?.send('resync');
    this.environment = new ParkEnvironment(this);
    const online=()=>this.retryArt();
    window.addEventListener('online',online);
    onSceneDispose(this,()=>window.removeEventListener('online',online));
    this.secrets=new ParkSecrets(this,this.environment,active=>this.controller.ui.onAttractionPlay('stage',active?Date.now()+STAGE_SHOW_DURATION:0),id=>{if(id==='gift'||id==='snow-entry')this.controller.ui.onAttractionPlay(id,0);});
    // A visual snow apron beyond the southern edge lets the camera frame
    // the gate and the player's feet above mobile controls. Walking limits
    // and server-authoritative world coordinates are unchanged.
    this.cameras.main.setBounds(0,PARK_SKY_TOP,WORLD_SIZE,WORLD_SIZE+420-PARK_SKY_TOP); this.cameras.main.setZoom(.6);
    this.scenery = new CarnivalScenery(this,line=>{if(!this.controller.paused)this.controller.ui.onSecretMessage(line);},this.controller.employee);
    this.storyWorld=new ResidentStoryWorld(this,this.environment,line=>{if(!this.controller.paused)this.controller.ui.onSecretMessage(line);});
    this.storyWorld.setMemory(this.controller.storyMemory);this.scenery.story=this.storyWorld;
    this.programme=new ParkProgram(this,this.environment,this.controller.programClock,text=>{if(this.controller.paused||this.mapExport||this.scenery.badge.visible)return false;this.controller.ui.onEmote(text);return true;});
    this.greetings=new GreetingBubbles(this,()=>{this.npcPressed=true;},(text,name)=>this.controller.ui.onEmote(`${name}：${text}`));
    this.activity = new ParkActivity(this,()=>{this.npcPressed=true;},junction=>{
      if(this.controller.paused)return;this.cancelRoute();this.controller.ui.onJunction(junction);
    });
    this.trail = this.add.graphics().setDepth(5);
    for (const [index, game] of GAMES.entries()) {
      const npc = createGroundedActor(this,game.x,game.y,NPC_TEXTURES[index],STALL_HOSTS[index].height).view;
      npc.setData('game-host',game.id);
      npc.setDepth(game.y);
      this.activity.registerHost(index,npc.getData('actor') as ActorVisual);
      // Keep the area below the host walkable by tapping; the previous hitbox
      // reached 80 units below the shoes and could send a road tap to the NPC.
      const height=STALL_HOSTS[index].height,top=game.y-height*.88,bottom=game.y+8;
      const hit = this.add.zone(game.x,(top+bottom)/2,height*.88,bottom-top).setInteractive().setDepth(WORLD_SIZE + 300);
      let press:{id:number;at:number}|null=null;
      hit.on('pointerdown',(pointer:Phaser.Input.Pointer)=>{
        if(pointer.button===0&&pointer.downElement===this.game.canvas){this.npcPressed=true;press={id:pointer.id,at:pointer.downTime};}
      });
      hit.on('pointerup',(pointer:Phaser.Input.Pointer)=>{
        if(press?.id!==pointer.id||press.at!==pointer.downTime)return;
        press=null;
        if(pointer.button!==0||pointer.wasCanceled||pointer.downElement!==this.game.canvas||pointer.upElement!==this.game.canvas||pointer.getDistance()>12||this.controller.paused||this.skating)return;
        this.npcPressed=true;
        if(this.canTalk(game)){this.cancelRoute();this.controller.ui.onNpc(game);}else this.navigate(game);
      });
    }
    this.self = this.avatar(this.position.x, this.position.y, visitorPalette(this.controller.employee), true);
    this.self.setData('self-marker',true);
    const initialViewport=this.controller.logicalViewport(this.cameras.main);
    const initialCamera=this.cameraPlan(initialViewport);
    this.controller.ui.onWideView?.(this.zoomStep<=FAR_STEP/2);
    this.cameras.main.setZoom(initialCamera.zoom*this.controller.renderScale).startFollow(this.self, false, .12, .12, 0,initialCamera.offset);
    this.keyboard=new ParkKeyboard(()=>!this.controller.paused&&!document.hidden);this.keys=this.keyboard.keys;
    onSceneDispose(this,()=>this.keyboard.destroy());
    // Phaser also hit-tests window events from DOM sheets. A released DOM
    // button or cancelled gesture must not consume the next real map tap.
    this.input.on('wheel',(pointer:Phaser.Input.Pointer,_over:unknown,_dx:number,dy:number)=>{
      if(this.controller.logicalViewport(this.cameras.main).width<900||(pointer.event as WheelEvent).ctrlKey||!dy)return;
      this.changeView(this.zoomStep-Math.sign(dy));
    });
    this.input.on('pointerupoutside',()=>{this.npcPressed=false;});
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const npc = this.npcPressed; this.npcPressed = false;
      if (npc || pointer.button!==0 || pointer.wasCanceled || pointer.downElement !== this.game.canvas || this.controller.paused || pointer.getDistance() > 12) return;
      const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y),egg=this.secrets.hit(p),attraction=attractionAt(p);
      if(this.scenery.cueContains(p))return;
      if(this.skating)return;
      if(egg){if(egg==='train')this.whistle('tap');else this.seekSecret(egg);return;}
      const resident=this.scenery.hit(p);
      if(resident?.person){this.talkResident(resident.person.id);return;}
      if(attraction){
        if(!this.interact(attraction.id)&&this.visit({...attraction,title:`去${attraction.title}亮灯`}))this.pendingAttraction=attraction;
        return;
      }
      if (walkable(p.x, p.y)) this.visit(p);
      else this.controller.ui.onEmote('这里走不过去，试试点旁边的小路。');
    });
    onSceneDispose(this, () => { this.controller.scene = null; });
    const stopInput = () => { this.keyboard.reset();this.controller.input = { x: 0, y: 0 }; this.controller.activeRoom?.send('move', { dx: 0, dy: 0 }); };
    const visibility = () => {
      this.controller.lastFrame=performance.now();
      if(document.hidden){this.cancelGesture();this.secrets.stopStage();this.stopSkate();stopInput();this.game.loop.sleep();}
      else if(!this.controller.paused||!this.environment.ground.ready)this.game.loop.wake();
    };
    const hideStage=()=>{this.cancelGesture();this.secrets.stopStage();this.stopSkate();};window.addEventListener('pagehide',hideStage);
    const unwatch=onViewportChange(stopInput);document.addEventListener('visibilitychange', visibility); window.addEventListener('blur', stopInput);onSceneDispose(this, () => { unwatch();window.removeEventListener('pagehide',hideStage); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('blur', stopInput); });
  }
  avatar(x: number, y: number, color: number, self: boolean,costume=self?this.controller.costume:color%4) {
    const actor=createGroundedActor(this,x,y,costumeTexture(costume,'idle'),138),view=actor.view;
    dressVisitor(this,actor,color,costume);
    if(self){
      const ring=this.add.graphics().fillStyle(0xf8e5a8,.16).fillEllipse(0,1,76,25).lineStyle(2.5,0xf5dfa2,.95).strokeEllipse(0,1,70,21);
      ring.setName('photo-hidden');view.addAt(ring,0);
      const label=this.add.text(0,26,this.controller.playerName,{fontFamily:PARK_FONT,fontSize:'16px',fontStyle:'bold',color:'#fff0c8',align:'center',wordWrap:{width:170,useAdvancedWrap:true}}).setOrigin(.5).setName('photo-hidden').setData('self-nickname',true);
      const width=label.width+20,height=label.height+10;
      const plate=this.add.graphics().fillStyle(0x274e54,.95).fillRoundedRect(-width/2,26-height/2,width,height,8).lineStyle(1,0xdcc897,.9).strokeRoundedRect(-width/2,26-height/2,width,height,8);
      view.add([plate.setName('photo-hidden'),label]);
    }
    return view;
  }
  interact(id:string){
    if(id==='stage'){this.seekSecret('stage');return true;}
    if(id==='tree'){this.seekSecret('wish');return true;}
    const attraction=nearbyAttraction(this.position);
    if(this.controller.paused||attraction?.id!==id||!this.serverPosition||Math.hypot(attraction.x-this.serverPosition.x,attraction.y-this.serverPosition.y)>attraction.radius+45)return false;
    // A second tap during the lights is handled here, not a request to walk.
    if(!this.environment.rides.celebrate(id)){
      if(id==='ferris')this.setScenicCamera(performance.now()+ATTRACTION_LIGHT_MS);
      return id==='ferris';
    }
    playParkSound('ride-lights',.82);
    if(id==='ferris')this.setScenicCamera(performance.now()+ATTRACTION_LIGHT_MS);
    this.cancelRoute();this.controller.ui.onAttractionPlay(id,Date.now()+ATTRACTION_LIGHT_MS);return true;
  }
  waveGlowstick(){
    if(this.controller.paused||this.secrets.stageAge<0)return;
    this.sendGesture('wand');
  }
  prepareGestures(){void this.gestureSheets.load(this.controller.costume);}
  sendGesture(action:ParkGesture){
    const room=this.controller.activeRoom;
    const now=performance.now();
    if(!room||!this.self||this.skating||this.secrets.sitting||!this.serverPosition)return false;
    if(action==='wand'){
      if(this.secrets.stageAge<0||now-this.lastWand<WAND_COOLDOWN_MS)return false;
      this.lastWand=now;
    }else{
      if(now-this.lastGesture<GESTURE_COOLDOWN_MS||this.routeTarget)return false;
      this.lastGesture=now;
    }
    this.showGesture(this.controller.selfId,action);
    room.send('gesture',action);
    return true;
  }
  cancelGesture(){
    const actor=this.self?.getData('actor') as ActorVisual|undefined;
    if(actor)endGesture(actor);
  }
  showGesture(id:string,action:ParkGesture){
    const self=id===this.controller.selfId;
    const peer=this.avatars.get(id);
    const actor:ActorVisual|undefined=self?this.self?.getData('actor'):peer?.actor;
    if(!actor||actor.costume===undefined||document.hidden)return;
    if(self?(this.skating||this.secrets.sitting):peer?.skating)return;
    const costume=actor.costume;
    const now=performance.now();
    if(action==='wave'||this.textures.exists(costumeTexture(costume,'gestures'))){
      beginGesture(actor,action,now);
      return;
    }
    const request={action,at:now};
    actor.pendingGesture=request;
    void this.gestureSheets.load(costume).then(ready=>{
      if(!actor.view.scene||actor.pendingGesture!==request)return;
      actor.pendingGesture=undefined;
      if(!ready||performance.now()-now>3500){
        if(self)this.controller.ui.onEmote('动作暂时没加载好，请再试一次。');
        return;
      }
      if(document.hidden||actor.costume!==costume)return;
      if(self&&action==='wand'&&this.secrets.stageAge<0)return;
      beginGesture(actor,action,performance.now());
    });
  }
  canDiscover(p:SecretSpot){
    if(!this.serverPosition)return false;
    const local=secretDistance(p,this.position),server=secretDistance(p,this.serverPosition);
    if(p.id==='stage')return local<145&&server<170;
    if(p.id==='cocoa')return local<18&&server<45;
    if(p.id.startsWith('snow-'))return local<28&&server<65;
    return local<110&&server<140;
  }
  seekSecret(id:SecretId){
    const p=secretSpot(id);if(!p)return;
    if(id==='stage'&&this.secrets.stageAge>=0){this.waveGlowstick();return;}
    if(this.skating&&id==='skate'){this.stopSkate('已回到冰场入口，继续去逛逛。');return;}
    if(this.secrets.sitting&&id==='cocoa'){this.secrets.stand();this.controller.ui.onSecretMessage('热可可喝好了，继续去逛逛。');return;}
    if(id!=='train'&&this.secrets.remaining(id)>0){this.controller.ui.onSecretMessage(id==='stage'?'乐手正在整理乐器，稍等一会儿就可以再点播。':'这份惊喜刚刚送达，过一会儿再来吧。');return;}
    if(!this.controller.paused&&this.canDiscover(p)){this.cancelRoute();this.playSecret(id);return;}
    if(this.visit({...p,title:`去${p.title}`}))this.pendingSecret=p;
  }
  playSecret(id:string){
    if(this.controller.paused)return false;
    const p=secretSpot(id);if(!p||!this.canDiscover(p))return false;
    if(id==='train'){
      if(!this.whistle('station')&&!this.secrets.remaining('train'))this.controller.ui.onSecretMessage('在站台稍等一会儿，小火车靠近就会鸣笛。');
      return true;
    }
    if(id==='skate'||id==='cocoa')this.cancelGesture();
    if(id==='skate'){
      this.skating={age:0,angle:0,direction:1,stroke:-1200};this.controller.input={x:0,y:0};
      this.controller.activeRoom?.send('skate',{active:true,x:this.position.x,y:this.position.y,angle:0,direction:1});
      this.controller.ui.onSkating?.(true);this.controller.ui.onDiscovery?.(id);
      this.controller.ui.onSecretMessage('上冰啦！左右转向，上加速，下减速。');return true;
    }
    if(this.secrets.remaining(id)>0){this.pendingSecret=null;return false;}
    if(id==='wish'){this.cancelRoute();this.controller.ui.onWish();return true;}
    if(!this.secrets.play(id))return false;
    if(id==='snow-entry'||id==='gift')this.controller.ui.onAttractionPlay(id,Date.now()+this.secrets.remaining(id));
    if(id==='gift'){this.controller.ui.onDiscovery?.(id);this.controller.ui.onGiftBlessing?.();return true;}
    // The stage already announces the song on the canvas. Leave the
    // interaction clear so the new glowstick action is immediately visible.
    if(id==='castle'){
      this.setScenicCamera(performance.now()+CASTLE_SHOW_DURATION);
      this.controller.ui.onAttractionPlay(id,Date.now()+CASTLE_SHOW_DURATION);
    }
    const text:Record<string,string>={stage:'','snow-entry':'雪人伸出双手，送你一个暖暖的拥抱！',castle:'城堡星光秀已开启，抬头看烟花吧。',cocoa:'捧一杯热可可，歇一会。推摇杆继续出发。'};
    this.controller.ui.onDiscovery?.(id);this.controller.ui.onSecretMessage(text[id]??'发现一份小惊喜');return true;
  }
  private whistle(trigger:'tap'|'station'|'pass'){
    const head=this.environment.rides.train[0];
    // A direct tap has already hit the on-screen locomotive, even in the
    // wide view. Waiting at the station should still require a nearby train.
    if(this.controller.paused||!head.visible)return false;
    if(trigger==='station'&&Math.hypot(this.position.x-head.x,this.position.y-head.y)>510)return false;
    if(!this.secrets.whistleTrain(trigger==='pass'))return false;
    this.trainWasNear=true;
    this.controller.ui.onDiscovery?.('train');
    this.controller.ui.onSecretMessage('嘟嘟！小火车向你打了个招呼。');return true;
  }
  stopSkate(message?:string){
    if(!this.skating)return;
    // The local player stays anchored at the rink entrance while the visual
    // skating loop moves around the ice. Return the shared avatar there too.
    this.controller.activeRoom?.send('skate',{active:false,x:this.position.x,y:this.position.y});
    this.skating=null;this.controller.input={x:0,y:0};this.keyboard.reset();
    this.self.setPosition(this.position.x,this.position.y).setDepth(this.position.y+1);
    updateGroundedActor(this.self.getData('actor') as ActorVisual,this.time.now,false);
    this.controller.ui.onSkating?.(false);if(message)this.controller.ui.onSecretMessage(message);
  }
  makeWish(value:Wish){
    const p=secretSpot('wish')!;if(!this.canDiscover(p)||!this.secrets.play('wish',value))return false;
    this.setScenicCamera(performance.now()+TREE_WISH_DURATION);
    this.controller.ui.onDiscovery?.('wish');this.controller.ui.onAttractionPlay('tree',Date.now()+ATTRACTION_LIGHT_MS);
    this.controller.ui.onSecretMessage(`愿你${value}，让心愿在九吨的冬夜闪闪发光。`);return true;
  }
  endResident(){this.residentReferral=undefined;this.pendingResident=null;this.scenery.release();}
  openResident(id:string,from?:string){
    this.cancelRoute();const r=this.scenery.hold(id);if(!r?.person)return;
    this.scenery.face(r,this.position);
    try{const key=`carnival-met:${this.controller.employee}:${id}`;r.person.visits=Number(sessionStorage.getItem(key)||0)+1;sessionStorage.setItem(key,String(r.person.visits));}catch{r.person.visits++;}
    this.scenery.greetedResident(id);
    this.controller.ui.onResident?.({...r.person,introducedBy:from});
  }
  talkResident(id:string,fromDialogue=false,from?:string){
    if(this.controller.paused&&!fromDialogue)return;const r=this.scenery.get(id);if(!r?.person)return;
    if(Math.hypot(r.view.x-this.position.x,r.view.y-this.position.y)<145){this.openResident(id,from);return;}
    // Freeze the selected resident before approach. The player never has to
    // chase a moving destination, and joystick/cancel releases that hold.
    const target=residentApproach(this.position,{x:r.view.x,y:r.view.y});
    if(!target){this.controller.ui.onSecretMessage('这位伙伴在小路另一侧，靠近一些再打招呼吧。');return;}
    if(this.visit({...target,title:`去和${r.person.name}聊聊`},target)){
      this.scenery.hold(id);this.pendingResident=id;this.residentReferral=from;
    }
  }
  navigate(game: GameInfo){if(this.visit({...questArrival(game),title:game.title}))this.destination=game;}
  visit(point:{x:number;y:number;title?:string},prepared?:GuidedRoute){
    this.stopSkate();this.cancelRoute();this.secrets.stand();
    const start=recoverWalkPoint(this.position);
    if(start)this.position=start;
    const plan=start&&(prepared??planWalk(start,point));
    if(!plan){this.controller.ui.onSecretMessage('这里暂时走不过去，试试点旁边的小路。');return false;}
    this.routeTarget={x:point.x,y:point.y};this.routeClearance=plan.clearance;this.path=plan.path;
    const stage=secretSpot('stage')!;
    if(secretDistance(stage,point)<145)this.prepareGestures();
    this.lastRepath=-Infinity;this.routeTitle=point.title||'';
    this.routeLength=this.routeDistance();this.updateRouteStatus();this.drawTrail();return true;
  }
  routeDistance(){let total=0,from=this.position;for(const p of this.path){total+=Math.hypot(p.x-from.x,p.y-from.y);from=p;}return total;}
  private updateRouteStatus(){
    const remaining=this.routeDistance();
    this.controller.ui.onRoute({
      title:this.routeTitle||'选中的位置',showStatus:!!this.routeTitle||this.routeLength>2*WALK_SPEED,
      progress:Phaser.Math.Clamp(1-remaining/(this.routeLength||1),0,1),
      seconds:Math.ceil(remaining/WALK_SPEED),points:[{...this.position},...this.path]
    });
  }
  cancelRoute(){
    this.endResident();this.pendingSecret=null;this.pendingAttraction=null;this.path=[];this.destination=null;
    this.routeTarget=null;this.routeWaitAt=null;this.routeRetries=0;this.routeRecoveryLength=Infinity;
    this.blockedFor=0;this.routeTitle='';this.rippleAt=null;this.trail.clear();this.controller.ui.onRoute(null);
  }
  private routeFailed(){
    const message=this.pendingResident?'暂时走不到这位伙伴身边，可以靠近后再试。':'没能到达选中的地点，请重新选择。';
    this.cancelRoute();this.controller.ui.onSecretMessage(message);
  }
  replanRoute(force=false){
    const now=performance.now();
    if(!this.routeTarget||(!force&&now-this.lastRepath<600))return;
    const plan=planWalk(this.position,this.routeTarget,this.routeClearance);
    if(!plan){this.routeFailed();return;}
    this.lastRepath=now;this.blockedFor=0;this.routeWaitAt=null;this.path=plan.path;
    const remaining=this.routeDistance();
    if(remaining+100<this.routeRecoveryLength){this.routeRecoveryLength=remaining;this.routeRetries=0;}
    else if(this.routeRetries++>=3){this.routeFailed();return;}
    this.routeLength=Math.max(this.routeLength,remaining);this.updateRouteStatus();this.drawTrail();
  }
  private settleRoute(time:number){
    const goal=this.routeTarget,server=this.serverPosition;
    if(!goal||this.path.length||!server||this.controller.paused||!this.controller.activeRoom)return;
    const game=this.destination,secret=this.pendingSecret,attraction=this.pendingAttraction,id=this.pendingResident,from=this.residentReferral;
    const person=id?this.scenery.get(id):null;
    if(reachedGuideGoal(goal,this.position,server)
      &&(!game||this.canTalk(game))&&(!secret||this.canDiscover(secret))&&(!id||(person?.person&&Math.hypot(person.view.x-this.position.x,person.view.y-this.position.y)<145))){
      const title=this.routeTitle;
      this.cancelRoute();
      if(game)this.controller.ui.onNpc(game);
      else if(secret)this.playSecret(secret.id);
      else if(attraction){
        // At the wheel show both actions, leaving the choice to the visitor.
        if(attraction.id!=='ferris')this.interact(attraction.id);
      }
      else if(id)this.openResident(id,from);
      else if(title)this.controller.ui.onEmote('已到达'+title.replace(/^去/,''));
      return;
    }
    // Allow the final server tick to settle before correcting the position.
    if(this.routeWaitAt===null){this.routeWaitAt=time;return;}
    if(time-this.routeWaitAt<GUIDE_SETTLE_MS)return;
    this.position={...server};this.replanRoute(true);
  }
  canTalk(game:GameInfo){return Math.hypot(game.x-this.position.x,game.y-this.position.y)<145&&!!this.serverPosition&&Math.hypot(game.x-this.serverPosition.x,game.y-this.serverPosition.y)<170;}
  private drawTrail(){
    const g=this.trail.clear(),goal=this.routeTarget,cam=this.cameras.main;
    const now=this.time.now;
    this.lastTrail=now;
    if(!goal)return;
    // Distances are CSS pixels, independent of the canvas density. Keep
    // effects smaller in the wide view so they don't dwarf the visitor.
    const px=this.controller.renderScale/cam.zoom;
    const unit=px*Phaser.Math.Clamp(.62+.6/px,.70,1);
    const quiet=this.reducedMotion.matches;
    if(cam.worldView.contains(goal.x,goal.y)){
      // Start once, when the destination comes into view. A long journey
      // should never spend its two ripples while the target is offscreen.
      this.rippleAt??=now;
      const age=now-this.rippleAt;
      g.fillStyle(0x6d4726,.24).fillEllipse(goal.x,goal.y,13*unit,8*unit);
      g.fillStyle(0xfff1b4,.96).fillEllipse(goal.x,goal.y,6*unit,4*unit);
      g.lineStyle(1.25*unit,0xffedb1,.85).strokeEllipse(goal.x,goal.y,14*unit,8*unit,24);
      if(!quiet&&age<1120){
        for(let i=0;i<2;i++){
          const t=(age-i*255)/860;
          if(t<0||t>=1)continue;
          const width=(13+30*(1-(1-t)**2))*unit;
          g.lineStyle(1.6*unit,0xfffae1,.86*(1-t)).strokeEllipse(goal.x,goal.y,width,width*.59,36);
        }
      }
    }
    if(this.routeLength<=2*WALK_SPEED||!this.path.length)return;
    // Four dim lights preview just the next few steps. Follow the real
    // polyline through bends without drawing a line through the scenery.
    let from=this.position,count=0;
    const ahead=this.path[0];
    const dy=(ahead.y-from.y)/(Math.hypot(ahead.x-from.x,ahead.y-from.y)||1);
    let step=26*unit+Math.max(0,-dy)*105;
    for(const to of this.path){
      const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
      for(;step<length;step+=16*unit){
        const x=from.x+dx*step/length,y=from.y+dy*step/length;
        if(Math.hypot(x-goal.x,y-goal.y)<20*unit)return;
        const light=quiet ? .78 : .74+.23*Math.cos(now*.006-count*.88);
        const radius=(2.5-count*.23)*unit;
        g.fillStyle(0xffbf4f,.26*light).fillCircle(x,y,2*radius);
        g.fillStyle(0xffefac,light).fillCircle(x,y,radius);
        if(++count===4)return;
      }
      step-=length;from=to;
    }
  }
  receive(data: { players: Player[]; remove: string[] }) {
    if (!this.self) return;
    for (const id of data.remove) { this.avatars.get(id)?.view.destroy(); this.avatars.delete(id); }
    for (const p of data.players) {
      const old = this.avatars.get(p.id);
      if (old) { old.player = p;this.syncRemoteSkate(old,p.skating===true,p.skateAngle,p.skateDirection);const costume=p.costume??p.color%4;if(old.actor.costume!==costume)dressVisitor(this,old.actor,p.color,costume);bufferPosition(old.samples,{x:p.x,y:p.y,at:performance.now()}); }
      else if(p.id!==this.controller.selfId&&this.avatars.size<NEARBY_PLAYER_LIMIT) {
        const view = this.avatar(p.x, p.y, p.color, false,p.costume??p.color%4).setVisible(false);
        const actor=view.getData('actor') as ActorVisual;
        const facing=(['front','left','right','front','back'] as const)[Number(p.id)%5];
        actor.facing=actor.gait.facing=actor.gait.pending=facing;
        const label=this.add.text(0, 26, p.name.length>8?p.name.slice(0,7)+'…':p.name, { fontSize: '16px', fontFamily: PARK_FONT, color: '#3c463c', backgroundColor: '#fff5e5eb', padding: { x: 6, y: 3 } }).setOrigin(.5).setVisible(false);
        view.add(label);
        const avatar:Avatar={view,player:p,actor,samples:[{x:p.x,y:p.y,at:performance.now()}],label,show:false,skating:false,skateAge:0,skateSamples:[]};
        this.avatars.set(p.id,avatar);this.syncRemoteSkate(avatar,p.skating===true,p.skateAngle,p.skateDirection);
      }
    }
    this.lastCrowd=0;
  }
  clearPeers() { for(const a of this.avatars.values())a.view.destroy();this.avatars.clear();this.crowdIds=[];this.lastCrowd=0; }
  private syncRemoteSkate(avatar:Avatar,active:boolean,angle=0,direction=1){
    if(active!==avatar.skating){
      if(active)endGesture(avatar.actor);
      avatar.skating=active;avatar.skateAge=0;avatar.skateSamples.length=0;avatar.samples.length=0;
      this.lastCrowd=0;
    }
    if(active&&Number.isFinite(angle))bufferSkate(avatar.skateSamples,{angle,direction:direction===-1?-1:1,at:performance.now()});
  }
  receiveSkate(data:{id:string;active:boolean;angle:number;direction:number}){
    const avatar=this.avatars.get(data.id);
    // On exit, the position snapshot carries the bank coordinates; switching
    // here would briefly render a walking pose at the last position on ice.
    if(avatar&&data.active)this.syncRemoteSkate(avatar,true,data.angle,data.direction);
  }
  receiveMotion(data: Motion) {
    if (!this.self) return;
    const first=!this.serverPosition,raw={x:data.self.x,y:data.self.y};
    const fixed=this.skating?raw:recoverWalkPoint(raw);
    if(fixed){
      this.serverPosition=fixed;
      const distance=Math.hypot(fixed.x-this.position.x,fixed.y-this.position.y);
      if(first||(!this.skating&&distance>(this.routeTarget?GUIDE_CORRECTION_RADIUS:100))){
        this.position={...fixed};if(first)this.self.setPosition(fixed.x,fixed.y);this.replanRoute();
      }
    }
    for(const [id,x,y,busy,skating] of data.moves){
      const avatar=this.avatars.get(id);if(!avatar)continue;
      Object.assign(avatar.player,{x,y,busy,skating});
      // This frame carries a flag, not a skate pose. Reapplying the join
      // snapshot's angle here would undo each live skate-state update.
      if(avatar.skating!==skating)this.syncRemoteSkate(avatar,skating);
    }
    // Add stationary samples too: the interpolation buffer reaches an exact
    // stop instead of chasing a residual forever and walking on the spot.
    const at=performance.now();for(const avatar of this.avatars.values())bufferPosition(avatar.samples,{x:avatar.player.x,y:avatar.player.y,at});
  }
  bubble(id: string, text: string,name='伙伴',action:SocialGesture='wave') {
    const peer=this.avatars.get(id),target=id===this.controller.selfId?this.self:peer?.show?peer.view:null;
    if(!target)return false;
    this.showGesture(id,action);
    return this.greetings.show(id,text,target,id===this.controller.selfId,name);
  }
  update(time: number, delta: number) {
    this.controller.lastFrame=performance.now();
    if (!this.self) return;
    const dt = Math.min(delta, 60) / 1000; let dx = this.controller.input.x, dy = this.controller.input.y,followingRoute=false;
    const keyboard=this.keyboard.vector();if(keyboard.x||keyboard.y){dx=keyboard.x;dy=keyboard.y;}
    if(this.skating){
      const ride=this.skating;
      if(!this.controller.activeRoom||this.controller.paused)this.stopSkate();
      else {
        if(Math.abs(dx)>.3)ride.direction=dx<0?-1:1;
        ride.age+=dt*1000;ride.angle+=dt*ride.direction*(this.reducedMotion.matches?.56:.89)*(dy<-.35?1.6:dy>.35?.38:1);
        if(time-this.lastSkateSync>100){
          const pose=visitorSkatePose(ride.angle,ride.direction,ride.age,this.reducedMotion.matches);
          this.controller.activeRoom.send('skate',{active:true,x:pose.x,y:pose.y,angle:ride.angle,direction:ride.direction});this.lastSkateSync=time;
        }
        if(dy<.35&&ride.age-ride.stroke>1900){ride.stroke=ride.age;playParkSound('skate',.7);}
        if(ride.age>=SKATE_DURATION)this.stopSkate('滑冰结束，已回到冰场入口。');
      }
      dx=dy=0;
    }
    const canMove=!this.controller.paused&&!!this.controller.activeRoom&&!!this.serverPosition;
    if(!canMove)dx=dy=0;
    else if(dx||dy){this.secrets.stand();if(this.routeTarget)this.cancelRoute();}
    else if(this.path.length){
      const next=guideInput(this.position,this.path,dt);
      if(next){followingRoute=true;dx=next.x;dy=next.y;}
    }
    const size = Math.max(1, Math.hypot(dx, dy)); dx /= size; dy /= size;
    const input={x:dx,y:dy},before=this.position;
    if(canMove&&!this.skating)this.position=dx||dy?walkStep(before,dx*WALK_SPEED*dt,dy*WALK_SPEED*dt):(recoverWalkPoint(before)??before);
    const walking=this.position.x!==before.x||this.position.y!==before.y;
    // An authoritative network correction can put the avatar beside an old
    // waypoint. Recover along the actual road instead of pushing at its edge.
    if(followingRoute&&!walking){this.blockedFor+=dt;if(this.blockedFor>.45)this.replanRoute();}else this.blockedFor=0;
    this.self.setPosition(this.position.x,this.position.y);
    const actor=this.self.getData('actor') as ActorVisual;
    if(actor.gesture?.action==='wand' && this.secrets.stageAge<0)endGesture(actor);
    if(this.skating){
      const {angle,direction,age}=this.skating,pose=visitorSkatePose(angle,direction,age,this.reducedMotion.matches);
      this.self.setPosition(pose.x,pose.y);
      const skateKey=costumeTexture(this.controller.costume,'skate');
      setActorPose(actor.body,skateKey,pose.frame).setFlipX(pose.flip);
    }else updateGroundedActor(actor,time,walking,dx,dy);
    const moving=walking;if(moving!==this.wasMoving){this.wasMoving=moving;this.controller.ui.onMoving?.(moving);}
    this.self.setVisible(!this.secrets.sitting);
    if(this.wasSitting!==this.secrets.sitting){this.wasSitting=this.secrets.sitting;this.controller.ui.onSitting?.(this.wasSitting);}
    const cam = this.cameras.main,viewport=this.controller.logicalViewport(cam),renderScale=this.controller.renderScale;
    if (!this.mapExport&&!this.controller.paused) {
      this.syncScenicCamera(performance.now());
      cam.setLerp(frameBlend(.12,delta),frameBlend(.12,delta));
      const plan=this.cameraPlan(viewport),target=plan.zoom*renderScale;
      const ease=this.reducedMotion.matches?1:frameBlend(.22,delta);
      if(cam.zoom!==target)cam.setZoom(Math.abs(cam.zoom-target)<.0005?target:Phaser.Math.Linear(cam.zoom,target,ease));
      // Framing may move the focus, but never overrides the chosen scale.
      let focus:{offset:number;offsetX?:number}=plan;
      if(this.attraction?.id==='ferris'&&!moving&&!this.routeTarget&&!this.skating&&(this.environment.rides.effects.get('ferris')?.until||0)>performance.now()){
        focus=ferrisCamera(viewport.width,viewport.height,this.position,plan);
      }else if(this.zoomStep===FAR_STEP&&!this.skating){
        focus=this.secrets.stageAge>=0&&!moving&&!this.path.length
          ?stageCamera(viewport.width,viewport.height,this.position,this.secrets.object('stage'),plan)
          :landmarkCamera(viewport.width,viewport.height,this.position,plan);
      }
      const rink=this.skating?rinkCamera(viewport.width,viewport.height,plan.zoom):null;
      if(rink){
        // Keep the full rink steady when it fits. At close range follow
        // enough of the skater's motion to keep them inside the safe area.
        const fit=Math.min(1,rink.zoom/plan.zoom);
        cam.followOffset.x=(this.self.x-rink.x)*fit;
        cam.followOffset.y=(this.self.y-rink.y)*fit;
      }else{
        cam.followOffset.y=Phaser.Math.Linear(cam.followOffset.y,focus.offset,ease);
        cam.followOffset.x=Phaser.Math.Linear(cam.followOffset.x,focus.offsetX||0,ease);
      }
    }
    // A seated player's ground plane is the bench's front edge. Use that
    // depth for occlusion so the chair stays solid while nearby beds stop
    // fading for the hidden standing avatar at the walking arrival point.
    const sightline=this.secrets.sitting?{x:this.secrets.seated.x,y:this.secrets.seated.depth}:this.skating?this.self:this.position;
    this.programme.update(this.position,this.controller.paused,this.mapExport,this.secrets.effects.some(e=>e.id==='castle'));
    this.environment.update(time, sightline,this.controller.paused);this.secrets.update(this.position,this.controller.paused||this.mapExport);
    this.storyWorld.update(time,this.position,this.controller.paused||this.mapExport);
    const anchor=this.skating?this.self:this.position;
    if(!this.controller.paused&&!this.mapExport&&this.environment.ground.ready){
      this.environment.stream.update(time,anchor,this.routeTarget,this.controller.costume,this.scenery,this.avatars.values());
    }
    this.occupied.length=0;this.occupied.push(anchor);for(const a of this.avatars.values())if(a.show)this.occupied.push(a.view);
    this.scenery.stageAge=this.secrets.stageAge;this.scenery.update(time,this.occupied,this.controller.paused);this.activity.update(time,this.position);
    this.ambience.update(time,this.position,this.controller.paused||this.mapExport||!!this.skating);
    const now=performance.now();
    for (const avatar of this.avatars.values()) {
      const {view,actor,samples}=avatar;
      if(avatar.skating){
        const sample=interpolatedSkate(avatar.skateSamples,now);if(!sample)continue;
        avatar.skateAge+=Math.min(delta,80);
        const pose=visitorSkatePose(sample.angle,sample.direction,avatar.skateAge,this.reducedMotion.matches);
        view.setPosition(pose.x,pose.y);if(view.depth!==pose.y)view.setDepth(pose.y);
        const key=costumeTexture(actor.costume??avatar.player.costume??0,'skate');
        setActorPose(actor.body,key,pose.frame).setFlipX(pose.flip);actor.facing=pose.facing;actor.moving=true;actor.lastX=pose.x;actor.lastY=pose.y;actor.lastAt=time;
        continue;
      }
      const p=interpolatedPosition(samples,now),vx=p.x-view.x,vy=p.y-view.y;
      view.setPosition(p.x,p.y);if(view.depth!==p.y)view.setDepth(p.y);
      updateGroundedActor(actor,time,Math.hypot(vx,vy)>.001,vx,vy);
    }
    if(time-this.lastCrowd>180||!this.lastCrowd){
      const peers=[...this.avatars.values()].map(a=>({id:a.player.id,x:a.view.x,y:a.view.y,skating:a.skating}));
      let crowd=nearbyPlayers({id:this.controller.selfId||'0',x:anchor.x,y:anchor.y,skating:!!this.skating},peers,this.crowdIds,{x:cam.worldView.x,y:cam.worldView.y,width:cam.worldView.width,height:cam.worldView.height});
      // The network layer can carry a much larger crowd for the park, but the
      // rink itself is compact. Cap only active skating visitors so the ice
      // remains readable and characters do not stack on the oval track.
      const skatingLimit=Math.max(0,ICE_VISITOR_LIMIT-(this.skating?1:0));
      let skatingSeen=0;
      crowd=crowd.filter(peer=>peer.skating!==true||skatingSeen++<skatingLimit);
      this.crowdIds=crowd.map(p=>p.id);
      let labels=0;const labelAreas:{x:number;y:number;width:number;height:number}[]=[];
      const bodies=[this.self,...[...this.avatars.values()].filter(a=>this.crowdIds.includes(a.player.id)).map(a=>a.view)];
      const distance=(a:Avatar)=>Math.hypot(a.view.x-anchor.x,a.view.y-anchor.y);
      for(const a of [...this.avatars.values()].sort((a,b)=>distance(a)-distance(b))){
        a.show=this.crowdIds.includes(a.player.id);
        const rect={x:a.view.x-a.label.width/2,y:a.view.y+10,width:a.label.width,height:40};
        const clear=!labelAreas.some(r=>rect.x<r.x+r.width+15&&rect.x+rect.width+15>r.x&&rect.y<r.y+r.height+12&&rect.y+rect.height+12>r.y);
        const faceClear=!bodies.some(q=>q!==a.view&&rect.x<q.x+40&&rect.x+rect.width>q.x-40&&rect.y<q.y&&rect.y+rect.height>q.y-120);
        const show=a.show&&labels<3&&distance(a)<400&&clear&&faceClear&&Math.hypot(a.view.x-anchor.x,(a.view.y-anchor.y)*1.5)>110;
        a.label.setVisible(show);if(show){labels++;labelAreas.push(rect);}
      }
      this.lastCrowd=time;
    }
    // At a crowded entrance keep the local player and nameplate readable.
    // On the ice, show the local skater above passing skaters but behind the rail.
    let overlaps=0,front=this.self.y;
    for(const {view,show} of this.avatars.values()){
      if(view.visible!==show)view.setVisible(show);
      if(!show||this.skating||Math.abs(view.x-this.self.x)>72)continue;
      const dy=view.y-this.self.y;
      if(dy>=0&&dy<155){overlaps++;front=Math.max(front,view.y);}
    }
    const depth=this.skating?this.environment.rink.front.depth-1:(overlaps>=2?front:this.self.y)+1;
    if(this.self.depth!==depth)this.self.setDepth(depth);
    this.greetings.update();
    const worldViewport={x:cam.worldView.x,y:cam.worldView.y,width:cam.worldView.width,height:cam.worldView.height};
    if(this.controller.canSendViewport&&time-this.lastViewport>450){this.controller.activeRoom?.send('viewport',{...worldViewport,crowd:false});this.lastViewport=time;}
    const sendElapsed=time-this.lastSend;
    const prior=this.lastSentInput,changed=Math.hypot(input.x-prior.x,input.y-prior.y);
    const manualSend=changed>.35||sendElapsed>80&&changed>.015||sendElapsed>300&&(input.x!==0||input.y!==0);
    if(canMove&&(this.routeTarget?sendGuideInput(prior,input,sendElapsed):manualSend)){
      this.controller.activeRoom?.send('move',{dx,dy});this.lastSentInput=input;this.lastSend=time;
    }
    if(this.routeTarget&&!this.mapExport&&time-this.lastTrail>=32)this.drawTrail();
    if (time - this.lastNear > 200) {
      if(this.routeTarget)this.updateRouteStatus();
      const train=this.environment.rides.train[0],trainDistance=Math.hypot(this.position.x-train.x,this.position.y-train.y);
      if(trainDistance>760)this.trainWasNear=false;
      else if(trainDistance<510&&!this.skating&&!this.mapExport&&!this.controller.paused){
        // The train's culling margin is wider than a phone. Wait until the
        // locomotive can actually be seen before spending this pass's cue.
        const view=cam.worldView,chimney=this.environment.rides.trainAnchor('chimney');
        if(chimney.x>view.x+26&&chimney.x<view.right-26&&chimney.y>view.y+42&&chimney.y<view.bottom-85){
          if(this.trainWasNear)this.secrets.retryWhistle();
          else this.whistle('pass');
        }
      }
      const near=GAMES.find(g=>this.canTalk(g))||null;
      const resident=this.scenery.nearest(this.position),residentId=resident?.person?.id||'';
      if(residentId!==this.residentNear){this.residentNear=residentId;this.controller.ui.onResidentNear?.(resident?.person?{...resident.person}:null);}
      this.scenery.mark(residentId);
      if(near?.id!==this.nearby?.id){this.nearby=near;this.controller.ui.onNear(near);}
      const attraction=nearbyAttraction(this.position);
      if(attraction?.id!==this.attraction?.id){this.attraction=attraction;this.controller.ui.onAttraction(attraction);}
      const photoSpot=photoSpotAt(this.position);
      const spotId=photoSpot?.id||'';
      if(spotId!==this.photoSpotId){this.photoSpotId=spotId;this.controller.ui.onPhotoSpot?.(photoSpot);}
      const secret=nearbySecret(this.position)??(this.secrets.stageAge>=0?secretSpot('stage')??null:null);
      if(secret?.id!==this.secret?.id){
        if(secret?.id==='stage')this.prepareGestures();
        this.secret=secret;this.controller.ui.onSecretNear(secret);
      }
      this.settleRoute(time);
      const closest=[...LANDMARKS].sort((a,b)=>Math.hypot(a.x-this.position.x,a.y-this.position.y)-Math.hypot(b.x-this.position.x,b.y-this.position.y))[0];
      if(closest.title!==this.area){this.area=closest.title;this.controller.ui.onArea(this.area);}this.lastNear=time;
    }
  }
}
