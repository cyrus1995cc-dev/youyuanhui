import {CUE_RATE,renderAudioCue} from '../../packages/audio-cues.ts';
import {useEffect,useRef,useSyncExternalStore} from 'react';
import {Music2,VolumeX,Volume2,AudioLines} from 'lucide-react';
import type {GameId} from '../../packages/protocol.ts';
import {bindParkChime,bindParkSound,bindGameSound,bindGameIntensity,bindParkPerformance,type SoundEvent} from './park-sound.ts';
import {STAGE_MUSIC_URL,STAGE_SHOW_DURATION} from '../../packages/stage-performance.ts';
import './park-music.css';
function preferred(key:string){try{return localStorage.getItem(key)!=='off';}catch{return true;}}
let status={music:preferred('carnival-music'),sfx:preferred('carnival-sfx'),playing:false,retry:null as 'gesture'|'media'|null};
const listeners=new Set<()=>void>();let toggleMusic=()=>{},toggleSfx=()=>{};
function publish(change:Partial<typeof status>){status={...status,...change};for(const l of listeners)l();}
function subscribe(l:()=>void){listeners.add(l);return()=>{listeners.delete(l);};}
export function AudioButtons({game=false}:{game?:boolean}){const s=useSyncExternalStore(subscribe,()=>status);return <div className={game?'game-audio-buttons':'park-audio-buttons'} data-audio-controls><button type="button" className="round-button" data-music-toggle aria-label={s.retry?'重试背景音乐':s.music?'关闭背景音乐':'开启背景音乐'} aria-pressed={s.music} title={s.retry?'轻点重新播放':s.playing?'背景音乐播放中':'轻点播放音乐'} onClick={()=>toggleMusic()}>{s.music?<Music2 size={16}/>:<VolumeX size={16}/>}</button><button type="button" className="round-button" aria-label={s.sfx?'关闭游戏音效':'开启游戏音效'} aria-pressed={s.sfx} onClick={()=>toggleSfx()}>{s.sfx?<Volume2 size={16}/>:<AudioLines size={16}/>}</button></div>;}
export function ParkMusic({game,controls=true}:{game:GameId|null;controls?:boolean}){
 const element=useRef<HTMLAudioElement>(null),switchTrack=useRef<(track:string)=>void>(()=>{});
 useEffect(()=>{switchTrack.current(game||'park');},[game]);
 useEffect(()=>{
  const audio=element.current!;let disposed=false,unlocked=false,pending=false,attempt=0,track=game||'park',transition:ReturnType<typeof setTimeout>|undefined,loop:ReturnType<typeof setTimeout>|undefined;
  let context:AudioContext|null=null,bgm:GainNode|null=null,sfx:GainNode|null=null,source:MediaElementAudioSourceNode|null=null;const voices=new Set<AudioScheduledSourceNode>(),nativeVoices=new Set<HTMLAudioElement>(),last=new Map<string,number>();
  const buffers=new Map<string,AudioBuffer>(),resultTails=new WeakSet<object>();let voiceEpoch=0;
  let intensity=0,beat=0,stageAt:number|null=null,parkTime=0,pageInactive=false;
  const level=()=>track==='park'?(stageAt!==null?.52:.43):.37;
  function save(key:string,on:boolean){try{localStorage.setItem(key,on?'on':'off');}catch{}}
  function graph(){
   if(context)return context;
   const C=window.AudioContext||(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
   if(!C)return null;
   context=new C();
   sfx=context.createGain();
   sfx.gain.value=.5;
   sfx.connect(context.destination);
   // A webview may support synthesized effects but not media element routing.
   try{
    source=context.createMediaElementSource(audio);
   }catch{
    return context;
   }
   bgm=context.createGain();
   bgm.gain.value=0;
   source.connect(bgm);
   bgm.connect(context.destination);
   return context;
  }
  let fireworkRequested=false;
  function prepareFirework(){
   const ctx=context;
   if(fireworkRequested||!ctx||!unlocked||!status.sfx||track!=='park'||disposed||pageInactive||document.hidden)return;
   fireworkRequested=true;
   void fetch('/audio/carnival-v6/sfx/park-firework-burst.mp3')
    .then(response=>{
     if(!response.ok)throw new Error(`audio ${response.status}`);
     return response.arrayBuffer();
    })
    .then(data=>ctx.decodeAudioData(data))
    .then(buffer=>{if(!disposed)buffers.set('parkfirework-burst',buffer);})
    .catch(()=>{/* Keep the locally synthesized burst if the sample is unavailable. */});
  }
  function stopVoices(keepResults=false){++voiceEpoch;for(const osc of voices){if(keepResults&&resultTails.has(osc))continue;try{osc.stop();}catch{}voices.delete(osc);}for(const a of nativeVoices){if(keepResults&&resultTails.has(a))continue;a.pause();nativeVoices.delete(a);}}
  async function start(){
   if(disposed||!status.music||document.hidden||pageInactive||pending||transition!==undefined)return;
   pending=true;
   const id=++attempt;
   try{
    if(audio.error)audio.load();
    if(stageAt!==null)audio.currentTime=Math.min(STAGE_SHOW_DURATION/1000-.05,(performance.now()-stageAt)/1000);
    const ctx=graph();
    if(bgm&&ctx){
     bgm.gain.cancelScheduledValues(ctx.currentTime);
     bgm.gain.setTargetAtTime(level(),ctx.currentTime,.22);
    }else audio.volume=level();
    // Both calls must run inside the gesture, before the first await.
    await Promise.all([bgm&&ctx?.resume(),audio.play()]);
    if(disposed||id!==attempt)return;
    pending=false;
    if(!status.music||document.hidden||pageInactive){audio.pause();return;}
    unlocked=true;
    publish({playing:true,retry:null});
   }catch(error){
    if(disposed||id!==attempt)return;
    pending=false;
    audio.pause();
    const name=error instanceof Error||error instanceof DOMException?error.name:'';
    const blocked=!audio.error&&['NotAllowedError','SecurityError','AbortError'].includes(name);
    publish({playing:false,retry:blocked?'gesture':'media'});
   }
  }
  function pauseMusic(){++attempt;pending=false;clearTimeout(loop);audio.pause();publish({playing:false});}
  function pause(){setStage(false,false);pauseMusic();stopVoices();}
  function setStage(active:boolean,restart=true){
   if(disposed||track!=='park'||active===(stageAt!==null))return;
   if(active)parkTime=audio.currentTime||0;
   stageAt=active?performance.now():null;
   clearTimeout(transition);transition=undefined;clearTimeout(loop);++attempt;pending=false;audio.pause();publish({playing:false});
   // Explicit load() bypasses preload="none" even when music is muted.
   // Changing src resets the media element; only start() requests playback.
   audio.src=active?STAGE_MUSIC_URL:'/audio/carnival-v2/park.mp3';audio.playbackRate=1;audio.loop=!active&&!!(window.AudioContext||(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext);
   if(!active)audio.currentTime=parkTime;
   if(restart&&status.music&&unlocked&&!document.hidden)start();
  }
  audio.loop=!!(window.AudioContext||(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext);
  audio.src='/audio/carnival-v2/'+track+'.mp3';
  switchTrack.current=next=>{
   if(next===track)return;
   stageAt=null;track=next;intensity=0;stopVoices(true);
   audio.loop=!!(window.AudioContext||(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext);
   audio.playbackRate=1;clearTimeout(transition);clearTimeout(loop);++attempt;pending=false;
   if(context&&bgm)bgm.gain.setTargetAtTime(0,context.currentTime,.07);else audio.volume=0;
   // Gestures and the music switch can only play after the new source is installed.
   transition=setTimeout(()=>{
    audio.pause();audio.src='/audio/carnival-v2/'+track+'.mp3';transition=undefined;
    if(status.music&&unlocked)start();else publish({playing:false});
   },220);
  };
  toggleMusic=()=>{if(status.music&&!status.retry){publish({music:false,retry:null});save('carnival-music',false);pauseMusic();}else{publish({music:true,retry:null});save('carnival-music',true);start();}};
  toggleSfx=()=>{publish({sfx:!status.sfx});save('carnival-sfx',status.sfx);if(!status.sfx)stopVoices();else{const c=graph();void c?.resume().catch(()=>{});unlocked=true;}};
  function sound(gameName:string,event:SoundEvent,gain=1,pan=0,result=false){if(disposed||!status.sfx||!unlocked||document.hidden||pageInactive)return false;const ctx=graph();
   // A resumed context may still be suspended during this first click. Keep
   // this short cue until resume resolves, without replaying stale game input.
   if(ctx&&ctx.state!=='running'){if(ctx.state==='closed')return false;const at=performance.now(),epoch=voiceEpoch;void ctx.resume().then(()=>{if((result||epoch===voiceEpoch)&&performance.now()-at<300&&ctx.state==='running')sound(gameName,event,gain,pan,result);}).catch(()=>{});return true;}
   const key=gameName+event,now=performance.now();if(now-(last.get(key)||-10000)<(event==='coin'?110:45))return false;last.set(key,now);
   if(!ctx){
    if(nativeVoices.size>=4){const oldest=nativeVoices.values().next().value!;oldest.pause();nativeVoices.delete(oldest);}
    const v6=gameName==='park'&&['train','wish-sparkler','firework-burst','ride-lights'].includes(event)||gameName==='pack'&&event==='jump'||gameName==='snow'&&event==='miss';
    const a=new Audio(`/audio/${v6?'carnival-v6':'carnival-v4'}/sfx/${gameName}-${event}.mp3${event==='train'?'?v=2':''}`);
    a.volume=.42*Math.max(0,Math.min(1,gain));nativeVoices.add(a);if(result)resultTails.add(a);
    const clear=()=>nativeVoices.delete(a);a.addEventListener('ended',clear,{once:true});a.addEventListener('error',clear,{once:true});
    void a.play().catch(clear);return true;
   }
   if(!sfx||ctx.state!=='running')return false;
   if(voices.size>=10){const oldest=voices.values().next().value;try{oldest?.stop();}catch{}if(oldest)voices.delete(oldest);}
   let buffer=buffers.get(key);if(!buffer){
    // A first burst can precede the download after a jump straight to the castle.
    if(gameName==='park'&&event==='firework-burst')prepareFirework();
    const pcm=renderAudioCue(gameName,event);
    buffer=ctx.createBuffer(1,pcm.length,CUE_RATE);
    buffer.copyToChannel(pcm,0);
    buffers.set(key,buffer);
   }
   const voice=ctx.createBufferSource(),volume=ctx.createGain();volume.gain.value=Math.max(0,Math.min(1,gain));voice.buffer=buffer;voice.connect(volume);
   const panner=pan&&ctx.createStereoPanner?ctx.createStereoPanner():null;
   if(panner){panner.pan.value=Math.max(-1,Math.min(1,pan));volume.connect(panner);panner.connect(sfx);}else volume.connect(sfx);
   voices.add(voice);if(result)resultTails.add(voice);voice.onended=()=>{voices.delete(voice);voice.disconnect();volume.disconnect();panner?.disconnect();};voice.start();return true;}
  const unbindPerformance=bindParkPerformance(active=>setStage(active));
  const unbindIntensity=bindGameIntensity((gameName,value)=>{if(gameName!==track)return;intensity=Math.max(0,Math.min(1,value));audio.playbackRate=intensity?1.05:1;});
  const beatTimer=setInterval(()=>{if(!intensity||track!=='snow'||!status.music||audio.paused||document.hidden||pageInactive||!unlocked||!context||context.state!=='running'||!bgm)return;const at=context.currentTime,o=context.createOscillator(),g=context.createGain();o.frequency.setValueAtTime(beat++%2?145:95,at);o.frequency.exponentialRampToValueAtTime(45,at+.12);g.gain.setValueAtTime(.045*intensity,at);g.gain.exponentialRampToValueAtTime(.001,at+.14);o.connect(g);g.connect(bgm);voices.add(o);o.start();o.stop(at+.15);o.onended=()=>{voices.delete(o);o.disconnect();g.disconnect();};},300);
  const unbind=bindGameSound((g,e,result)=>sound(g,e,1,0,result));
  const unbindAmbient=bindParkSound((event,gain,pan)=>track==='park'&&sound('park',event,gain,pan),prepareFirework);
  const unbindChime=bindParkChime(()=>{if(performance.now()-(last.get('train')||-10000)<3000)return false;last.set('train',performance.now());return sound('park','train',.7);});
  function gesture(e:Event){
   if(e instanceof KeyboardEvent&&e.repeat)return;
   // Mark the gesture synchronously so the very first tap can queue its
   // sound via sound()'s resume path, even if the music is still loading.
   unlocked=true;
   const c=graph();
   if(c&&c.state!=='running')void c.resume().catch(()=>{});
   if(!status.music||!audio.paused||status.retry==='media')return;
   if((e.target as Element)?.closest?.('[data-audio-controls]'))return;
   // On touch devices the press can unlock effects before media playback
   // is allowed. Prefer touchend, with pointerup for pointer-only devices.
   if(e.type==='pointerdown'&&(e as PointerEvent).pointerType!=='mouse')return;
   if(e.type==='pointerup'&&(e as PointerEvent).pointerType==='touch'&&'ontouchend' in window)return;
   void start();
  }
  function visibility(){if(document.hidden||pageInactive)pause();else if(unlocked){void context?.resume().catch(()=>{});if(status.music)start();}}
  function pagehide(){pageInactive=true;pause();}
  function pageshow(){pageInactive=false;visibility();}
  function playing(){if(disposed||!status.music||document.hidden||pageInactive)audio.pause();}
  function ended(){if(stageAt!==null){setStage(false);return;}if(!disposed&&status.music&&!document.hidden&&!pageInactive){audio.currentTime=0;clearTimeout(loop);loop=setTimeout(start,60);}}
  function failed(){
   ++attempt;
   pending=false;
   publish({playing:false,retry:status.music?'media':null});
  }
  const gestures=['pointerdown','pointerup','touchend','click','keydown'];
  for(const type of gestures)document.addEventListener(type,gesture,true);
  document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',pagehide);window.addEventListener('pageshow',pageshow);audio.addEventListener('playing',playing);audio.addEventListener('ended',ended);audio.addEventListener('error',failed);
  return()=>{disposed=true;++attempt;clearTimeout(transition);clearTimeout(loop);unbind();unbindAmbient();unbindChime();unbindIntensity();unbindPerformance();clearInterval(beatTimer);audio.pause();stopVoices();source?.disconnect();bgm?.disconnect();sfx?.disconnect();void context?.close();toggleMusic=()=>{};toggleSfx=()=>{};switchTrack.current=()=>{};for(const type of gestures)document.removeEventListener(type,gesture,true);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pagehide);window.removeEventListener('pageshow',pageshow);audio.removeEventListener('playing',playing);audio.removeEventListener('ended',ended);audio.removeEventListener('error',failed);};
 },[]);
 return <><audio ref={element} preload="none" playsInline data-park-music data-level={game||'park'}/>{controls&&!game&&<AudioButtons/>}</>;
}
