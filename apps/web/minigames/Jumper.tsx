import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Heart,Music2} from 'lucide-react';
import {jumpPose,jumpState} from '../../../packages/rules.ts';
import {loadGameImage,jumperImages,type BoardProps} from './shared.ts';
import {GameControlButton} from '../GameControlButton.tsx';
import {advanceMelody,snowMelody} from './jumper-melody.ts';
import {gateCue,type GateCue} from './jumper-gate.ts';
import {jumpRim,renderJumper} from './jumper-renderer.ts';
import {typingTarget} from '../park-input.ts';
import {playGameSound} from '../park-sound.ts';
import './jumper.css';
import {onViewportChange} from '../viewport.ts';

const TAP_MS=175;
const BUFFER_MS=125;
const gateMessages={
 go:'↓ 现在点滑行',
 retry:'↓ 再点一次滑行',
 ready:'✓ 已点滑行',
 miss:'撞到拱门了，记得点滑行'
};

export function Jumper({challenge,active,time,clock,begun,actions,stopped,record,onReady,onUnavailable}:BoardProps){
 const canvas=useRef<HTMLCanvasElement>(null),images=useRef<Record<string,HTMLImageElement>>({}),live=useRef(active),held=useRef(false),pointer=useRef<number|null>(null),capture=useRef<HTMLElement|null>(null),lastHit=useRef(-10000);
 const keyRelease=useRef<ReturnType<typeof setTimeout>>(undefined);
 live.current=active;
 const melody=useMemo(()=>snowMelody(challenge.seed),[challenge.id,challenge.seed]);
 const [notes,setNotes]=useState({total:0,streak:0,auroraAt:-10000});
 const [cue,setCue]=useState<GateCue>(null);
 const pending=useRef({queueUntil:-1,releaseAt:-1});
 const currentRecord=useRef(record);
 currentRecord.current=record;

 // Use the same clock as the replay. A very quick tap still produces a
 // small jump, and a press just before touchdown carries into the next step.
 function advanceInput(){
  if(!live.current||stopped.current)return;
  const next=pending.current,now=clock.current;
  if(next.releaseAt>=0&&now>=next.releaseAt){
   currentRecord.current('release');
   next.releaseAt=-1;
  }
  if(next.queueUntil<0)return;
  if(next.queueUntil<now){next.queueUntil=-1;return;}
  const pose=jumpPose(actions.current,now);
  if(pose.height>.1||now-pose.start<=300)return;
  next.queueUntil=-1;
  if(currentRecord.current('jump')){
   if(!held.current)next.releaseAt=clock.current+TAP_MS;
   playGameSound('pack','jump');
  }
 }
 function jump(down:boolean){
  if(!live.current||stopped.current||held.current===down)return;
  held.current=down;
  const next=pending.current;
  if(down){
   next.queueUntil=clock.current+BUFFER_MS;
   advanceInput();
  }else if(next.queueUntil<0){
   const pose=jumpPose(actions.current,clock.current);
   if(pose.start>=0&&pose.release===undefined){
    next.releaseAt=pose.start+TAP_MS;
    advanceInput();
   }
  }
 }
 function slide(){
  if(!live.current||stopped.current)return;
  pending.current.queueUntil=-1;
  const last=actions.current.at(-1);
  if(last?.type==='slide'&&clock.current-last.t<250)return;
  if(currentRecord.current('slide'))playGameSound('pack','slide');
 }
 function releasePointer(){
  const id=pointer.current,target=capture.current;
  pointer.current=null;capture.current=null;
  if(id!==null&&target?.hasPointerCapture(id))target.releasePointerCapture(id);
 }
 function releaseInput(){
  clearTimeout(keyRelease.current);releasePointer();
  const next=pending.current;
  if((held.current||next.releaseAt>=0)&&live.current&&!stopped.current){
   const last=actions.current.findLast(a=>a.type==='jump'||a.type==='release');
   if(last?.type==='jump')currentRecord.current('release');
  }
  held.current=false;
  next.queueUntil=-1;next.releaseAt=-1;
 }
 const callbacks=useRef({onReady,onUnavailable});callbacks.current={onReady,onUnavailable};
 useEffect(()=>{if(!active)releaseInput();},[active]);
 useEffect(()=>{
  const surface=canvas.current!;
  const context=surface.getContext('2d');
  if(!context){
   callbacks.current.onUnavailable?.('雪地画面暂时无法显示，请返回后重新挑战。');
   return;
  }
  let disposed=false,frame=0,last=0,wasAirborne=false;
  let previousCue:GateCue=null;
  let rim:HTMLCanvasElement|undefined;
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const resize=()=>{
   const width=surface.clientWidth,height=surface.clientHeight;
   if(!width||!height)return;
   // Match the visible aspect ratio and cap the backing store near the original
   // 1.2 MP budget. Keep the full 640-unit course on a narrow display.
   const budget=Math.sqrt(1280*960/(width*height));
   const ratio=Math.min(budget,Math.max(2,Math.min(3,window.devicePixelRatio||1)));
   const targetWidth=Math.round(width*ratio),targetHeight=Math.round(height*ratio);
   if(surface.width===targetWidth&&surface.height===targetHeight)return;
   surface.width=targetWidth;
   surface.height=targetHeight;
   last=-Infinity;
  };
  const observer=new ResizeObserver(resize);
  observer.observe(surface);
  resize();
  const assets=Object.entries(jumperImages()).map(async([key,url])=>[key,await loadGameImage(url)] as const);
  void Promise.all(assets).then(entries=>{
   if(disposed)return;
   Object.assign(images.current,Object.fromEntries(entries));
   rim=jumpRim(images.current.jump);
   surface.dataset.assetsReady='true';
   callbacks.current.onReady?.();
  }).catch(()=>{
   if(!disposed)callbacks.current.onUnavailable?.('雪地素材还没加载好，请返回后重新挑战。');
  });
  for(const kind of ['lamp','shrub','pine']){
   void loadGameImage('/assets/winter-environment-v1/'+kind+'.webp').then(image=>{
    if(!disposed)images.current[kind]=image;
   }).catch(()=>{/* Decorative layers can load independently of the playfield. */});
  }
  const draw=(now:number)=>{
   if(live.current||now-last>180){
    last=now;
    advanceInput();
    // Draw at the current display timestamp, independent of the HUD tick
    // and of pointer events that update the input clock between frames.
    const frameTime=live.current&&!stopped.current
     ?Math.max(0,Math.min(now-begun.current,challenge.duration*1000))
     :clock.current;
    const before=melody.cursor,previous=melody.total;
    advanceMelody(melody,actions.current,frameTime);
    if(melody.cursor!==before){
     const {total,streak,auroraAt}=melody;
     setNotes({total,streak,auroraAt});
     if(live.current&&total>previous)playGameSound('pack',streak>0&&streak%3===0?'combo':'coin');
    }
    const state=renderJumper(context,images.current,frameTime,challenge.seed,actions.current,media.matches,rim,melody);
    const prompt=gateCue(challenge.seed,actions.current,frameTime,state);
    if(prompt!==previousCue){
     previousCue=prompt;
     setCue(prompt);
    }
    const airborne=state.height>.1;
    if(live.current&&wasAirborne&&!airborne)playGameSound('pack','land');
    wasAirborne=airborne;
    if(live.current&&state.lastHit>lastHit.current){
     playGameSound('pack','hurt');
     lastHit.current=state.lastHit;
    }
   }
   frame=requestAnimationFrame(draw);
  };
  frame=requestAnimationFrame(draw);
  return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();};
 },[challenge.id]);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   if(!live.current||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||typingTarget(e.target))return;
   if(['ArrowDown','KeyS'].includes(e.code)){
    e.preventDefault();
    if(e.type==='keydown'&&!e.repeat)slide();
    return;
   }
   if(!['ArrowUp','KeyW','Space'].includes(e.code))return;
   e.preventDefault();
   if(!e.repeat&&pointer.current===null){clearTimeout(keyRelease.current);jump(e.type==='keydown');}
  };
  const unwatch=onViewportChange(releaseInput);
  window.addEventListener('keydown',key);window.addEventListener('keyup',key);window.addEventListener('blur',releaseInput);
  return()=>{
   clearTimeout(keyRelease.current);releasePointer();unwatch();
   window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);window.removeEventListener('blur',releaseInput);
  };
 },[]);
 const endPointer=(e:React.PointerEvent<HTMLElement>)=>{
  if(pointer.current!==e.pointerId)return;
  releasePointer();
  jump(false);
 };
 const handlers={
  onPointerDown:(e:React.PointerEvent<HTMLElement>)=>{
   if(!active||(!e.isPrimary&&e.pointerType!=='touch')||e.button!==0||pointer.current!==null)return;
   e.preventDefault();clearTimeout(keyRelease.current);
   pointer.current=e.pointerId;capture.current=e.currentTarget;e.currentTarget.setPointerCapture(e.pointerId);jump(true);
  },
  onPointerUp:endPointer,onPointerCancel:endPointer,onLostPointerCapture:endPointer,
 };
 const state=jumpState(challenge.seed,actions.current,time);
 const singing=time-notes.auroraAt<2000;
 const lit=notes.streak%3||(singing&&notes.streak>0?3:0);
 return <div className="jumper-board action-board">
  <div className="jumper-stage">
   <canvas ref={canvas} width={1280} height={960} aria-label="按住控制吨总跳跃高度的雪地赛道" {...handlers}/>
   <div className="runner-route">
    <span>{singing?'极光连奏':'极光雪谷'}</span>
    <div className="jump-melody" aria-label={`已收集 ${notes.total} 枚音符`}>
     {[0,1,2].map(i=><Music2 key={i} size={16} className={i<lit?'lit':''}/>)}
     <b>{notes.total}</b>
    </div>
   </div>
   <div className="runner-lives" aria-label={`剩余${state.lives}次机会`}>
    {[0,1].map(i=><Heart key={i} fill="currentColor" size={16} className={i>=state.lives?'is-lost':''}/>)}
   </div>
   {cue&&<div className="jump-gate-cue" data-state={cue}>{gateMessages[cue]}</div>}
  </div>
  <div className="jump-pads" data-gate={cue==='go'||cue==='retry'}>
   <GameControlButton allowMultiTouch label="雪橇滑行" onPress={slide}>
    <ArrowDown size={20}/><span>滑行<small><span className="pc-instructions">↓ · </span>穿过拱门</small></span>
   </GameControlButton>
   <button className="jump-control" aria-label="按住跳高，松开落地" {...handlers} onClick={e=>{
    if(e.detail!==0||!active||pointer.current!==null)return;
    clearTimeout(keyRelease.current);jump(true);keyRelease.current=setTimeout(()=>jump(false),230);
   }}>
    <ArrowUp size={20}/><span>跳跃<small><span className="pc-instructions">空格 · </span>按住跳高</small></span>
   </button>
  </div>
  <p className="jump-tip">滑行穿过拱门，跳过倒木和雪坑</p>
 </div>;
}
