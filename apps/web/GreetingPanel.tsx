import {useEffect,useId,useRef,useState} from 'react';
import {ChevronDown,Gift,Heart,MessageCircle,PenLine,Send,Sparkles,Users,X} from 'lucide-react';
import {GREETINGS,GREETING_MAX_LENGTH,GREETING_COOLDOWN_MS,greetingLength,greetingText,type GreetingRequest} from '../../packages/greetings.ts';
import {GESTURE_COOLDOWN_MS,type SocialGesture} from '../../packages/gestures.ts';
import {costumeAsset} from './costumes.ts';
import {useOverlayFocus} from './overlay-focus.ts';
import './greetings.css';

const actions:readonly [SocialGesture,string][]=[
  ['wave','挥手'],['heart','比心'],['clap','鼓掌'],['cheer','欢呼'],
];
const icons=[Users,Heart,Sparkles,Gift];

type GreetingPanelProps={
  onClose():void;
  onSend(value:GreetingRequest):boolean;
  lastSent:number;
  connected:boolean;
  costume:number;
  gesturesEnabled:boolean;
  onGesture(action:SocialGesture):boolean;
};

export function GreetingPanel({onClose,onSend,lastSent,connected,costume,gesturesEnabled,onGesture}:GreetingPanelProps){
  const element=useOverlayFocus<HTMLElement>(onClose),input=useRef<HTMLInputElement>(null),heading=useId();
  const [custom,setCustom]=useState(false),[text,setText]=useState(''),[now,setNow]=useState(Date.now);
  const [gestureWaiting,setGestureWaiting]=useState(false);
  const count=greetingLength(text),message=greetingText({text});
  const remaining=Math.max(0,Math.ceil((lastSent+GREETING_COOLDOWN_MS-now)/1000));
  const disabled=!connected||remaining>0;
  const previews=costumeAsset(costume,'gestures-preview');

  useEffect(()=>{
    if(!remaining)return;
    const timer=setTimeout(()=>setNow(Date.now()),lastSent+GREETING_COOLDOWN_MS-Date.now()-(remaining-1)*1000);
    return()=>clearTimeout(timer);
  },[lastSent,remaining,now]);
  useEffect(()=>{
    if(!gestureWaiting)return;
    const timer=setTimeout(()=>setGestureWaiting(false),GESTURE_COOLDOWN_MS);
    return()=>clearTimeout(timer);
  },[gestureWaiting]);
  useEffect(()=>{
    const viewport=window.visualViewport;
    if(!viewport)return;
    let frame=0;
    const update=()=>{
      const overlay=element.current?.parentElement;
      if(!overlay)return;
      overlay.style.setProperty('--greeting-vh',viewport.height+'px');
      overlay.style.setProperty('--greeting-top',viewport.offsetTop+'px');
      cancelAnimationFrame(frame);
      if(document.activeElement===input.current)frame=requestAnimationFrame(()=>input.current?.scrollIntoView({block:'nearest'}));
    };
    update();
    viewport.addEventListener('resize',update);
    viewport.addEventListener('scroll',update);
    return()=>{
      cancelAnimationFrame(frame);
      viewport.removeEventListener('resize',update);
      viewport.removeEventListener('scroll',update);
    };
  },[element]);

  function send(value:GreetingRequest){
    if(!disabled&&onSend(value))onClose();
  }

  function gesture(action:SocialGesture){
    if(!connected||!gesturesEnabled)return;
    if(onGesture(action))onClose();
    else setGestureWaiting(true);
  }

  return <div className="overlay greetings-overlay" onPointerDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section ref={element} className="greeting-card" role="dialog" aria-modal="true" aria-labelledby={heading}>
      <button type="button" className="icon-button greeting-close" onClick={onClose} aria-label="关闭遇见伙伴" title="关闭"><X size={20}/></button>
      <div className="greeting-header">
        <h2 id={heading}><MessageCircle size={21} aria-hidden="true"/>遇见伙伴</h2>
      </div>
      <div className="greeting-gestures" role="group" aria-label="做个动作">
        <h3>做个动作</h3>
        <div className="greeting-gesture-row">
          {actions.map(([action,label],index)=><button type="button" key={action} data-gesture={action}
            disabled={!connected||!gesturesEnabled} onClick={()=>gesture(action)}>
            <span aria-hidden="true" style={{backgroundImage:`url("${previews}")`,backgroundPosition:`${index*100/3}% center`}}/>
            {label}
          </button>)}
        </div>
        {connected&&(!gesturesEnabled||gestureWaiting)&&<p role="status">
          {!gesturesEnabled?'请先结束带路、起身或下冰，再做动作。':'稍等一下，再做个动作吧。'}
        </p>}
      </div>
      <div className="greeting-presets" role="group" aria-label="送上祝福">
        <h3>送上祝福</h3>
        {GREETINGS.map((g,i)=>{
          const Icon=icons[i];
          return <button type="button" key={g.id} data-greeting={g.id} disabled={disabled} onClick={()=>send(g.id)}>
            <Icon size={18} aria-hidden="true"/><strong>{g.label}</strong>
          </button>;
        })}
      </div>
      <button type="button" className="greeting-compose-toggle" onClick={()=>{
        setCustom(value=>!value);
        if(!custom)requestAnimationFrame(()=>input.current?.focus());
      }} aria-expanded={custom}>
        <PenLine size={17} aria-hidden="true"/>写一句自己的祝福<ChevronDown size={17} aria-hidden="true"/>
      </button>
      {custom&&<form className="greeting-compose" onSubmit={e=>{e.preventDefault();if(message)send({text});}}>
        <label htmlFor={heading+'-text'}>想对附近伙伴说什么？</label>
        <div className="greeting-input-row">
          <input ref={input} id={heading+'-text'} value={text} maxLength={256} onChange={e=>setText(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter'&&(e.nativeEvent.isComposing||e.keyCode===229))e.preventDefault();}}
            placeholder="比如：一起去看烟花吧" autoComplete="off" enterKeyHint="send"/>
          <button type="submit" disabled={disabled||!message} aria-label="发送自定义祝福" title="发送祝福"><Send size={18}/></button>
        </div>
        <div className="greeting-input-meta" aria-live="polite">
          <span>{count>GREETING_MAX_LENGTH?'请缩短一点再发送':''}</span>
          <span className={count>GREETING_MAX_LENGTH?'over-limit':''}>{count}/{GREETING_MAX_LENGTH}</span>
        </div>
      </form>}
      <p className="greeting-footnote" role="status">
        {!connected?'正在连接，连上后就能打招呼':remaining?`${remaining} 秒后可以再送祝福`:`附近的伙伴可见 · 每 ${GREETING_COOLDOWN_MS/1000} 秒可送一句祝福`}
      </p>
    </section>
  </div>;
}
