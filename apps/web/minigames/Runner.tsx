import {onViewportChange} from '../viewport.ts';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,ArrowUp,ArrowDown,Heart,Star,FerrisWheel} from 'lucide-react';
import {runnerState,runnerCanAct,runnerTrains,RUNNER_ROOF} from '../../../packages/runner.ts';
import {GameControlButton} from '../GameControlButton.tsx';
import {GAME_ENVIRONMENTS,loadGameImage,loadRunnerScenery,type BoardProps,tonzongActions} from './shared.ts';
import {typingTarget} from '../park-input.ts';
import {playGameSound} from '../park-sound.ts';
import type {RunnerWorld} from './runner-world.ts';
import './runner.css';

export function Runner({challenge,active,time,clock,actions,stopped,record,onReady,onUnavailable}:BoardProps){
  const surface=useRef<HTMLDivElement>(null),world=useRef<RunnerWorld|null>(null),live=useRef(active),input=useRef<(type:string,value?:number)=>void>(()=>{});
  const queue=useRef<{direction:number;until:number}|null>(null),lastHit=useRef(-10000),stars=useRef(0),land=useRef(-10000);
  const [failure,setFailure]=useState(''),[attempt,setAttempt]=useState(0),[ready,setReady]=useState(false);
  useEffect(()=>{
    if(!/AppleWebKit/i.test(navigator.userAgent)||/(Chrome|Chromium|Edg|OPR|Android)/i.test(navigator.userAgent))return;
    // WebKit may keep drawing into a valid GL buffer while its resized canvas
    // disappears from the composited page. Renew only the view, retaining the
    // challenge clock, actions, score and player state in their existing refs.
    let timer:ReturnType<typeof setTimeout>|undefined,last=`${innerWidth}:${innerHeight}`;
    const unwatch=onViewportChange(()=>{const size=`${innerWidth}:${innerHeight}`;if(size===last)return;last=size;clearTimeout(timer);timer=setTimeout(()=>setAttempt(n=>n+1),100);});
    return()=>{clearTimeout(timer);unwatch();};
  },[]);
  live.current=active;
  const callbacks=useRef({onReady,onUnavailable});callbacks.current={onReady,onUnavailable};
  const state=runnerState(challenge.seed,actions.current,time);
  input.current=(type,value)=>{
    if(!live.current||stopped.current||failure||!ready)return;
    const current=runnerState(challenge.seed,actions.current,clock.current);
    if(type==='lane'){
      const next=Math.max(0,Math.min(2,current.lane+value!));if(next===current.lane){queue.current=null;return;}
      if(clock.current-current.laneAt<80){queue.current={direction:value!,until:clock.current+200};return;}
      if(record('lane',next))playGameSound('runner','move');
    }else if(runnerCanAct(current,type)&&record(type))playGameSound('runner',type==='jump'?'jump':'slide');
  };
  useEffect(()=>{
    let disposed=false,frame=0,lastStats=0,resize:ResizeObserver|undefined;
    const host=surface.current!;let c:HTMLCanvasElement|undefined;setReady(false);setFailure('');
    const contextLost=(e:Event)=>{e.preventDefault();setFailure('画面暂时中断，请返回游园会重新挑战。');callbacks.current.onUnavailable?.('立体画面暂时中断，本局已停止，请返回游园会重新挑战。');};
    void Promise.all([import('./runner-world.ts'),loadGameImage(tonzongActions()),loadGameImage(GAME_ENVIRONMENTS.runner),loadRunnerScenery()]).then(([{RunnerWorld},image,backdrop,images])=>{
      if(disposed)return;
      const view=new RunnerWorld(host,challenge.seed,image,backdrop,images);world.current=view;c=view.renderer.domElement;c.addEventListener('webglcontextlost',contextLost);
      const output=c;
      resize=new ResizeObserver(entries=>{const r=entries[0].contentRect;view.resize(r.width,r.height);});resize.observe(host);view.resize(host.clientWidth,host.clientHeight);
      setReady(true);
      callbacks.current.onReady?.();
      const reduced=matchMedia('(prefers-reduced-motion: reduce)');
      const draw=(now:number)=>{
        if(disposed)return;
        if(queue.current&&live.current){const request=queue.current;queue.current=null;if(clock.current<=request.until)input.current('lane',request.direction);}
        const s=runnerState(challenge.seed,actions.current,clock.current);view.render(clock.current,s,reduced.matches,live.current,now);
        if(live.current){
          if(s.lastHit>lastHit.current){playGameSound('runner','hurt');lastHit.current=s.lastHit;}
          if(s.stars>stars.current){playGameSound('runner','coin');stars.current=s.stars;}
          if(s.lastLand>land.current){if(s.lastLand>0)playGameSound('runner','land');land.current=s.lastLand;}
        }
        const data={lane:String(s.lane),height:String(Math.round(s.height)),sliding:String(s.sliding),roof:String(s.onTrain!==null),renderer:'three'};
        for(const [key,value]of Object.entries(data))if(output.dataset[key]!==value)output.dataset[key]=value;
        if(now-lastStats>=1000){output.dataset.stats=JSON.stringify(view.stats);lastStats=now;}
        frame=requestAnimationFrame(draw);
      };frame=requestAnimationFrame(draw);
    }).catch(e=>{if(!disposed){console.error('Runner scene could not start',e);setFailure('暂时无法启动立体画面，请重试或更换浏览器。');callbacks.current.onUnavailable?.('暂时无法启动立体画面，请返回后重试，或使用 Safari、Chrome 浏览器打开。');}});
    return()=>{disposed=true;queue.current=null;cancelAnimationFrame(frame);resize?.disconnect();c?.removeEventListener('webglcontextlost',contextLost);world.current?.dispose();world.current=null;};
  },[challenge.id,attempt]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(!live.current||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||typingTarget(e.target))return;
      if(['ArrowLeft','KeyA','ArrowRight','KeyD','ArrowUp','KeyW','Space','ArrowDown','KeyS'].includes(e.code)){
        e.preventDefault();if(e.repeat)return;
        input.current(['ArrowLeft','KeyA','ArrowRight','KeyD'].includes(e.code)?'lane':['ArrowDown','KeyS'].includes(e.code)?'slide':'jump',['ArrowLeft','KeyA'].includes(e.code)?-1:1);
      }
    };window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[]);
  const pointer=useRef<{id:number;x:number;y:number;used:boolean}|null>(null);
  const releaseSwipe=()=>{
    const id=pointer.current?.id;pointer.current=null;
    if(id!==undefined&&surface.current?.hasPointerCapture(id))surface.current.releasePointerCapture(id);
  };
  useEffect(()=>{if(!active){releaseSwipe();queue.current=null;}},[active]);
  useEffect(()=>onViewportChange(releaseSwipe),[]);
  const cancelSwipe=(e:React.PointerEvent<HTMLDivElement>)=>{if(pointer.current?.id===e.pointerId)releaseSwipe();};
  const swipe=(x:number,y:number)=>{
    const p=pointer.current;if(!p||p.used)return;const dx=x-p.x,dy=y-p.y;
    if(Math.max(Math.abs(dx),Math.abs(dy))<20)return;
    p.used=true;if(Math.abs(dx)>Math.abs(dy))input.current('lane',dx>0?1:-1);else input.current(dy>0?'slide':'jump');
  };
  const phase=time<15000?'灯火小镇':time<33000?'礼物巡游街':'城堡冲刺';
  const nearby=runnerTrains(challenge.seed).find(tr=>tr.ramp&&tr.lane===state.lane&&tr.startAt-time<2200&&tr.startAt-time>0);
  const cue=state.onTrain!==null?(state.height>=RUNNER_ROOF?'花车顶相邻时可直接换道':'正在沿坡道登上花车'):state.sliding?'下蹲穿过花环门':!state.grounded?'空中也可以左右换道':nearby?'沿金色坡道登上花车':time<7000?'跳过礼物 · 下蹲过花环 · 避开道具车':'';
  return <div className="action-board courier-board runner-rebuilt">
    <div className="runner-stage">
      <div ref={surface} className="runner-surface"
        onPointerDown={e=>{if(active&&e.isPrimary&&e.button===0&&!pointer.current){pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,used:false};e.currentTarget.setPointerCapture(e.pointerId);}}}
        onPointerMove={e=>{if(pointer.current?.id===e.pointerId)swipe(e.clientX,e.clientY);}}
        onPointerUp={e=>{if(pointer.current?.id!==e.pointerId)return;swipe(e.clientX,e.clientY);releaseSwipe();}}
        onPointerCancel={cancelSwipe} onLostPointerCapture={cancelSwipe}/>
      <div className="runner-hud"><span className="runner-chapter"><FerrisWheel size={14}/>{phase}</span><span className="runner-stars"><Star size={15} fill="currentColor"/>{state.stars}</span></div>
      <div className="runner-health" aria-label={`剩余${state.lives}次机会`}>{[0,1,2].map(i=><Heart key={i} size={17} fill="currentColor" className={i>=state.lives?'is-lost':''}/>)}</div>
      <div className="runner-journey"><i style={{height:`${Math.min(100,time/500)}%`}}/><b>终</b><span>起</span></div>
      {cue&&<div className="runner-cue" key={state.onTrain!==null?'roof':nearby?'ramp':state.sliding?'slide':!state.grounded?'jump':'start'}>{cue}</div>}
      {time-state.lastHit<700&&<div className="runner-impact" aria-live="polite">{state.lives?'碰到障碍 · 还有机会':'本次跑酷结束'}</div>}
      {!ready&&!failure&&<div className="runner-unavailable">正在点亮圣诞巡游街…</div>}
      {failure&&<div className="runner-unavailable" role="alert"><p>{failure}</p><button onClick={()=>setAttempt(n=>n+1)}>重新加载画面</button></div>}
    </div>
    <div className="action-buttons runner-four-controls">
      <GameControlButton allowMultiTouch label="向左移动" onPress={()=>input.current('lane',-1)}><ArrowLeft size={21}/><small>左移</small></GameControlButton>
      <GameControlButton allowMultiTouch label="跳跃" onPress={()=>input.current('jump')}><ArrowUp size={21}/><small>跳跃</small></GameControlButton>
      <GameControlButton allowMultiTouch label="下蹲" onPress={()=>input.current('slide')}><ArrowDown size={21}/><small>下蹲</small></GameControlButton>
      <GameControlButton allowMultiTouch label="向右移动" onPress={()=>input.current('lane',1)}><ArrowRight size={21}/><small>右移</small></GameControlButton>
    </div>
  </div>;
}
