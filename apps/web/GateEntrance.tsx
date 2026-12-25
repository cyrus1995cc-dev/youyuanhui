import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Gift,Map,RotateCw,Sparkles,Ticket} from 'lucide-react';
import type {EventInfo,Profile} from '../../packages/protocol.ts';
import {openSession,setToken} from './api.ts';
import {AudioButtons} from './ParkMusic.tsx';
import {useOverlayFocus} from './overlay-focus.ts';

const HERO='/assets/remake-v3/entrance-welcome-v4.webp';
function GateArtwork(){
 return <div className="gate-artwork" aria-hidden="true">
  <img src={HERO} className="gate-art-picture" alt="" fetchPriority="high" decoding="async" draggable={false}/>
  <div className="gate-snow">{Array.from({length:9},(_,i)=><i key={i} style={{left:(i*31%100)+'%',animationDelay:-i*1.7+'s',animationDuration:10+i%4*3+'s'}}/>)}</div>
 </div>;
}
export function GateEntry({event,loading,error:initialError,restoring,onRetry,onLogin}:{event:EventInfo|null;loading:boolean;error:string;restoring:boolean;onRetry():void;onLogin(p:Profile):void}){
 const [name,setName]=useState(''),[invite,setInvite]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const demo=event?.demo===true;
 async function login(){if(!event||busy)return;setBusy(true);setError('');try{const r=await openSession(demo?{name:name||'九吨游园客'}:{invite});setToken(r.token);onLogin(r.profile);}catch(e){setError(e instanceof Error?e.message:'暂时没能进入，请重试');}finally{setBusy(false);}}
 return <main className="phone-shell gate-entry">
  <header className="gate-entry-header"><img className="company-logo" src="/assets/brand/jiudun-logo-2025.svg" width={450.6972} height={84.77} alt="九吨公司标识" decoding="async" fetchPriority="high" draggable={false}/><AudioButtons/></header>
  <GateArtwork/>
  <section className="gate-invitation" aria-labelledby="gate-entry-title">
   <h1 id="gate-entry-title">九吨圣诞游园会</h1>
   <p className="gate-invitation-copy">灯都亮好了，伙伴们在园里等你。</p>
   <div className="gate-journey"><span><Map size={15}/>遇见伙伴</span><i/><span><Ticket size={15}/>六个小游戏</span><i/><span><Gift size={15}/>集图兑礼</span></div>
   {restoring?<div className="gate-recovery"><p>{loading?'正在找回你的入场券…':'入场信息已保留，连接恢复后继续游园。'}</p><button className="primary-button" disabled={loading} onClick={onRetry}><RotateCw size={17}/>{loading?'正在连接…':'重新连接'}</button></div>:<form onSubmit={e=>{e.preventDefault();void login();}}>
    <label htmlFor="gate-entry-name">{demo?'实名登录哟~':'你的员工专属邀请码'}</label>
    <input id="gate-entry-name" aria-describedby={error?'gate-error':undefined} maxLength={demo?12:80} placeholder={demo?'请输入你的姓名':'请输入公司发给你的邀请码'} value={demo?name:invite} onChange={e=>demo?setName(e.target.value):setInvite(e.target.value)} autoComplete={demo?'name':'off'} enterKeyHint="go"/>
    <button className="primary-button gate-enter-button" disabled={busy||loading||!event||(!demo&&!invite.trim())}>{busy||loading?'正在准备你的入场券…':'带上好运，出发'}<ArrowRight size={18}/></button>
   </form>}
   {(error||initialError)&&<p id="gate-error" className="error-text" role="alert">{error||initialError}</p>}
   {!restoring&&initialError&&!loading&&<button className="text-button" onClick={onRetry}><RotateCw size={15}/>重新加载活动</button>}
   <p className="gate-entry-tip">建议使用手机登录游玩，游戏内有音乐。</p>
   <p className="gate-entry-fineprint">通关随机集图 · 四块拼图合成一份双旦礼物</p>
  </section>
  <footer className="gate-entry-footer">2026 双旦限定<Sparkles size={13}/>把心意拼好，把礼物带走</footer>
 </main>;
}
export function GateArrival({ready,progress,onComplete}:{ready:boolean;progress:number;onComplete():void}){
 const done=useRef(onComplete);done.current=onComplete;
 const [slow,setSlow]=useState(false);
 const focus=useOverlayFocus<HTMLDivElement>(()=>{if(ready)done.current();});
 useEffect(()=>{focus.current?.focus({preventScroll:true});},[]);
 useEffect(()=>{if(ready)focus.current?.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true});},[ready]);
 useEffect(()=>{
  let t:ReturnType<typeof setTimeout>|undefined;
  const reset=()=>{clearTimeout(t);setSlow(false);if(!document.hidden&&!ready)t=setTimeout(()=>setSlow(true),14000);};
  reset();document.addEventListener('visibilitychange',reset);
  return()=>{clearTimeout(t);document.removeEventListener('visibilitychange',reset);};
 },[progress,ready]);
 useEffect(()=>{if(!ready)return;const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;const t=setTimeout(()=>done.current(),reduce?100:1800);return()=>clearTimeout(t);},[ready]);
 return <div ref={focus} className={'gate-arrival'+(ready?' is-travelling':'')} role="dialog" aria-modal="true" aria-label="正在进入九吨游乐园" tabIndex={-1} onKeyDown={e=>{if(e.key==='Tab'&&!ready&&!slow)e.preventDefault();}}>
  <GateArtwork/>
  <div className="gate-arrival-note"><Sparkles size={20}/>
   <strong role="status">{ready?'欢迎来到九吨游乐园':slow?'正在等待网络响应…':'正在加载游园地图…'}</strong>
   <span>{ready?'从大门出发，开始游园吧':slow?'入场信息已保留，可以继续等待或重新连接':progress>=100?'素材已就绪，正在连接园区':progress>0?'地图和角色素材已加载 '+progress+'%':'正在准备地图和角色素材'}</span>
   {!ready&&progress>0&&<div className="gate-load-progress" role="progressbar" aria-label="园区素材加载进度" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{width:progress+'%'}}/></div>}
  </div>
  {ready?<button className="gate-skip" onClick={()=>done.current()}>跳过入园动画<ArrowRight size={15}/></button>:slow&&<button className="gate-skip" onClick={()=>location.reload()}><RotateCw size={15}/>重新连接</button>}
 </div>;
}
