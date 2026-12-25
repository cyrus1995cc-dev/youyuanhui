import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {Bell,Gift,Snowflake} from 'lucide-react';
import {snowTargets,snowState,snowTargetPose as rulePose,SNOW_FLIGHT,SNOW_THROW_INTERVAL,type SnowTarget} from '../../../packages/snow.ts';
import {SNOW_IMAGES,snowHands,loadGameImage,type BoardProps} from './shared.ts';
import {SnowEffects,snowHand,snowFeedbackTime,SNOW_RELEASE,SNOW_EFFECT_LIFETIME,type SnowShot} from './snow-motion.ts';
import {playGameSound,setGameIntensity} from '../park-sound.ts';
import './snow.css';

const labels={normal:'红围巾雪人，命中得1分',gold:'金铃雪人，命中得2分',gift:'保护礼盒，击中扣2分'};
const shelfY=[.422,.55,.67];
function FrostedShelves() {
 return <div className="gallery-shelves" aria-hidden="true">
  {shelfY.map((y,row)=><div className="gallery-shelf" key={y} style={{top:y*100+'%'}}>
   {[-1,0,1].map(column=><i key={column} style={{left:(.5+column*[.225,.242,.258][row])*100+'%'}}/>)}
  </div>)}
 </div>;
}

const feedbackText={normal:'+1',gold:'+2',gift:'−2',miss:'落空'};
function ScoreMark({shot}:{shot:SnowShot}){
 return <span className={'gallery-feedback is-'+shot.kind}
   style={{left:'clamp(24px, '+shot.x*100+'%, calc(100% - 24px))',top:shot.y*100+'%'}}
   aria-hidden="true" data-shot={shot.serial}>
   {feedbackText[shot.kind]}
 </span>;
}

// Contact baselines measured from the final v3 plate; scoring and wave timing
// still use the shared rules. Flight endpoints use this same presentation pose.
function snowTargetPose(target:SnowTarget,time:number){
 const pose=rulePose(target,time);
 return {...pose,y:shelfY[target.row],height:[.12,.12,.116][target.row]};
}
export function Snow({challenge,active,time,clock,actions,record,onReady,onUnavailable}:BoardProps){
 const hands=snowHands();
 const targets=snowTargets(challenge.seed),board=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),hand=useRef<HTMLDivElement>(null);
 const nodes=useRef(new Map<number,HTMLButtonElement>()),struck=useRef(new Map<number,SnowShot>()),shots=useRef<SnowShot[]>([]),lastThrow=useRef(-1000),serial=useRef(0);
 const [,redraw]=useState(0),[ready,setReady]=useState(false);
 const visibleTime=snowFeedbackTime(time,challenge.duration);
 const state=snowState(challenge.seed,actions.current,visibleTime),urgent=active&&time>=25000;
 const current=useRef({active,clock,onReady,onUnavailable});current.current={active,clock,onReady,onUnavailable};
 const previousStreak=useRef(0);
 useEffect(()=>{if(state.streak>previousStreak.current&&state.streak>=3&&state.streak%3===0)playGameSound('snow','match');previousStreak.current=state.streak;},[state.streak]);
 useEffect(()=>{setGameIntensity('snow',urgent?1:0);if(urgent)playGameSound('snow','count');return()=>setGameIntensity('snow',0);},[urgent]);
 useEffect(()=>{
  let frame=0,disposed=false,renderer:SnowEffects|null=null,width=0,height=0;
  const media=matchMedia('(prefers-reduced-motion:reduce)');
  const sounds=new Set<string>();
  const resize=()=>{if(disposed||!board.current)return;const r=board.current.getBoundingClientRect();width=r.width;height=r.height;renderer?.resize(width,height);};
  const observer=new ResizeObserver(resize);observer.observe(board.current!);
  const tick=()=>{
   const visualTime=current.current.clock.current,reduced=media.matches;
   if(!current.current.active){renderer?.clear();hand.current?.style.removeProperty('transform');}
   else{
    for(const shot of shots.current){
     const age=visualTime-shot.visualAt;
     for(const [event,at,sound]of [['release',SNOW_RELEASE,'move'],['impact',SNOW_FLIGHT,shot.kind==='gift'?'hurt':shot.kind==='gold'?'coin':shot.kind==='miss'?'miss':'hit']] as const){
      const key=shot.serial+event;if(age>=at&&!sounds.has(key)){sounds.add(key);if(age-at<120)playGameSound('snow',sound);}
     }
    }
    renderer?.draw(shots.current,visualTime,width,height,reduced);
   }
   for(const [id,node]of nodes.current){const item=targets[id],shot=struck.current.get(id),pose=snowTargetPose(item,visualTime);node.style.transform=`translate3d(${((shot?shot.x:pose.x)-.5)*width}px,0,0) translate(-50%,-100%)`;
    if(shot){const elapsed=visualTime-shot.visualAt-SNOW_FLIGHT;node.dataset.motion=elapsed<0?'in-flight':elapsed<52?'contact':'falling';}
   }
   const latest=shots.current.at(-1),age=latest?visualTime-latest.visualAt:-1,pose=snowHand(age,reduced||!current.current.active,height);
   if(hand.current){hand.current.style.transform=`translate3d(${pose.x}px,${pose.y}px,0) rotate(${pose.angle}deg) scale(${pose.scale})`;hand.current.style.setProperty('--empty',String(pose.empty));hand.current.style.setProperty('--loaded',String(pose.loaded));hand.current.dataset.pose=pose.empty>.5?'released':'loaded';}
   // Contact belongs to the struck target. Other moving targets remain stable.
   shots.current=shots.current.filter(s=>visualTime-s.visualAt<SNOW_EFFECT_LIFETIME);
   frame=requestAnimationFrame(tick);
  };
  void loadGameImage(SNOW_IMAGES.ball).then(ball=>{if(disposed)return;renderer=new SnowEffects(canvas.current!,ball);resize();setReady(true);current.current.onReady?.();frame=requestAnimationFrame(tick);}).catch(()=>{if(!disposed)current.current.onUnavailable?.('雪球素材还没加载好，请返回后重试。');});
  return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();renderer?.clear();};
 },[targets]);
 const visible=targets.filter(t=>{const hit=struck.current.get(t.id);return time>=t.born&&(hit?time<hit.at+750:time<t.born+t.duration+230);});
 function throwAt(target:SnowTarget|null,x:number,y:number){
  const now=clock.current;if(!active||!ready||now-lastThrow.current<SNOW_THROW_INTERVAL)return;
  if(target&&(struck.current.has(target.id)||now<target.born||now>=target.born+target.duration))return;
  if(!record(target?'snow':'snow-miss',target?.id))return;
  lastThrow.current=clock.current;
  // All ready sprites place the ball at (33%, 19%). Transform that point
  // about the same wrist pivot as the hand, including in landscape mode.
  const field=board.current!,rig=hand.current!;
  const img=rig.querySelector<HTMLImageElement>('.hand-loaded')!;
  const w=field.clientWidth,h=field.clientHeight;
  const scale=Math.min(rig.clientWidth/img.naturalWidth,rig.clientHeight/img.naturalHeight);
  const pivotX=rig.offsetLeft+rig.clientWidth*.9;
  const pivotY=rig.offsetParent instanceof HTMLElement
    ?rig.offsetParent.offsetTop+rig.offsetTop+rig.clientHeight
    :h;
  const vx=rig.clientWidth*.1-img.naturalWidth*scale*.67;
  const vy=-img.naturalHeight*scale*.81;
  const release=snowHand(SNOW_RELEASE,matchMedia('(prefers-reduced-motion: reduce)').matches,h);
  const angle=release.angle*Math.PI/180;
  const origin={
   x:(pivotX+(vx*Math.cos(angle)-vy*Math.sin(angle))*release.scale+release.x)/w,
   y:(pivotY+(vx*Math.sin(angle)+vy*Math.cos(angle))*release.scale+release.y)/h,
  };
  const shot:SnowShot={origin,serial:serial.current++,target:target?.id??null,x,y,at:clock.current,visualAt:clock.current,baseY:target?snowTargetPose(target,clock.current).y:y,kind:target?.kind??'miss'};
  if(target)struck.current.set(target.id,shot);
  shots.current.push(shot);redraw(n=>n+1);
 }
 function pointerPosition(clientX:number,clientY:number){const r=board.current!.getBoundingClientRect();return{x:Math.max(.05,Math.min(.95,(clientX-r.left)/r.width)),y:Math.max(.18,Math.min(.92,(clientY-r.top)/r.height))};}
 const landed=shots.current.filter(shot=>shot.at<=visibleTime && visibleTime-shot.at<650);
 const last=landed.at(-1);
 const hint=last?.kind==='gift'?'小心，避开礼盒':last?.kind==='miss'?'瞄准雪人再试试':last?'打中了！':'点雪人投雪球';
 const aim=(item:SnowTarget)=>{
   const pose=snowTargetPose(item,clock.current);
   throwAt(item,pose.x,pose.y-pose.height*.48);
 };
 return <div className={`snow-board snow-gallery ${urgent?'is-finale':''}`} ref={board}
   data-snow-version="3" data-motion-version="2" data-motion-ready={ready} data-streak={state.streak}
   onPointerDown={e=>{
    if(e.isPrimary&&e.button===0){
     const p=pointerPosition(e.clientX,e.clientY);
     throwAt(null,p.x,p.y);
    }
   }}>
  <div className="gallery-marquee" aria-hidden="true"><span>冬日雪球靶场</span><small>SNOWBALL GALLERY</small></div>
  <div className="gallery-round"><i/>{!active?'准备投球':time<8000?'热身 · 瞄准雪人':time<25000?'游移双靶 · 留心礼盒':'冲刺 · 双靶齐动'}</div>
  {[0,1].map(side=><div key={side} className={`gallery-combo-lights side-${side}`} aria-hidden="true">
   {Array.from({length:6},(_,i)=><i key={i} className={state.streak>i?'lit':''}/>)}
  </div>)}
  <FrostedShelves/>
  <div className="gallery-targets">
   {visible.map(item=>{
     const pose=snowTargetPose(item,time),shot=struck.current.get(item.id);
     const phase=shot ? (shot.at<=visibleTime?'was-hit has-contact':'was-hit') : time>=item.born+item.duration?'is-retiring':'';
     return <button key={item.id}
       ref={node=>{if(node)nodes.current.set(item.id,node);else nodes.current.delete(item.id);}}
       className={`gallery-target kind-${item.kind} ${phase}`}
       data-target={item.id} data-kind={item.kind} data-moving={item.moving} data-hit={!!shot}
       disabled={!active} tabIndex={shot?-1:0} aria-label={labels[item.kind]}
       style={{
         left:'50%',top:pose.y*100+'%',height:pose.height*100+'%',width:[17,18,19][item.row]+'%',
         '--turn':shot?Math.max(-5,Math.min(5,(shot.x-.5)*14))+'deg':undefined
       } as CSSProperties}
       onPointerDown={e=>{e.stopPropagation();if(e.isPrimary&&e.button===0)aim(item);}}
       onClick={e=>{if(e.detail===0)aim(item);}}>
      <span className="gallery-plaque">
       <img src={SNOW_IMAGES[item.kind]} alt="" draggable={false}/>
       <i className="gallery-target-frost"/><i className="gallery-hit-wash"/>
      </span>
      <span className="gallery-hinge"/>
     </button>;
   })}
  </div>
  <div className="gallery-bottom" aria-hidden="true">
   <div className="gallery-snowballs"><img src={SNOW_IMAGES.tray} alt="" draggable={false}/></div>
   <div ref={hand} className="gallery-hand-rig">
    <img className="hand-loaded" src={hands.ready} alt="" draggable={false}/>
    <img className="hand-released" src={hands.release} alt="" draggable={false}/>
   </div>
  </div>
  <canvas className="gallery-effects" ref={canvas} aria-hidden="true"/>
  {landed.map(shot=><ScoreMark key={shot.serial} shot={shot}/>)}
  <div className="gallery-hud">
   <div className={`gallery-streak ${state.streak>=3?'is-hot':''}`} role="status">
    {last&&<span className="gallery-announcement">{feedbackText[last.kind]}</span>}
    {state.streak>=2?<><b key={state.streak}>{state.streak}</b> 连中<small>{state.streak>=6?'手感火热！':'稳住节奏'}</small></>
     :<><Snowflake size={14}/><span>{hint}</span></>}
   </div>
   <div className="gallery-legend"><span><Snowflake/>+1</span><span><Bell/>+2</span><span><Gift/>−2</span></div>
  </div>
 </div>;
}
