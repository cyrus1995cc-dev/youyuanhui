import {useEffect,useRef,useState,type RefObject} from 'react';
import type {Challenge} from '../../packages/protocol.ts';
import {CHALLENGE_PAUSE_MS,type ChallengeClockAction,type ChallengeClockReply} from '../../packages/challenge-clock.ts';
import {ApiError,fetchJson,getToken} from './api.ts';
import './challenge-resume.css';

export type ChallengePhase='loading'|'countdown'|'resume-countdown'|'starting'|'playing'|'paused'|'settling'|'error'|'interrupted';
type Options={challenge:Challenge;phase:RefObject<ChallengePhase>;elapsed:RefObject<number>;begun:RefObject<number>;transition(value:ChallengePhase):void;resetCount():void;canStart():boolean;freeze(time:number):void;onRun():void};
async function clockRequest(id:string,action:ChallengeClockAction):Promise<ChallengeClockReply>{
 const token=getToken();let result;
 try{result=await fetchJson(`/api/challenges/${id}/clock`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action}),keepalive:action==='pause'},8000);}catch{throw new Error('暂未确认暂停进度，恢复网络后可以重试。');}
 const {response,value}=result;
 if(!response.ok)throw new ApiError(response.status,value?.error||'本局进度暂时无法恢复，请返回后重新挑战。');
 if(!value||!Number.isFinite(value.elapsed)||!Number.isFinite(value.remainingMs))throw new Error('暂停进度暂未确认，恢复网络后可以重试。');
 return value;
}

// Refs and seeded actions stay mounted during a short interruption. Reloading
// or closing the page still starts a new round; this is not a saved-game slot.
export function useChallengeRecovery(options:Options){
 const current=useRef(options);current.current=options;
 const alive=useRef(true),terminal=useRef(false),started=useRef(false),pendingPause=useRef(false),hasPaused=useRef(false);
 const queue=useRef<Promise<unknown>>(Promise.resolve()),allowance=useRef({remaining:CHALLENGE_PAUSE_MS,at:null as number|null});
 const [message,setMessage]=useState(''),[remainingSeconds,setRemainingSeconds]=useState(60),[confirming,setConfirming]=useState(false);
 const remaining=()=>Math.max(0,allowance.current.remaining-(allowance.current.at===null?0:Date.now()-allowance.current.at));
 const enqueue=<T,>(work:()=>Promise<T>):Promise<T>=>{const next=queue.current.then(work,work);queue.current=next.catch(()=>{});return next;};
 const expired=(text='本局累计休息已满60秒，请返回后重新挑战。')=>{if(!alive.current)return;terminal.current=true;pendingPause.current=false;setConfirming(false);setMessage(text);current.current.transition('interrupted');};
 const accept=(reply:ChallengeClockReply)=>{started.current=reply.started;allowance.current={remaining:reply.remainingMs,at:reply.paused?Date.now():null};setRemainingSeconds(Math.ceil(reply.remainingMs/1000));};
 const pauseOnServer=async()=>{
  if(!alive.current||terminal.current)return false;
  // An in-flight begin/resume may have already confirmed the pause before
  // the visibility event's queued request reaches this point.
  if(!pendingPause.current)return true;
  const reply=await clockRequest(current.current.challenge.id,'pause');if(!alive.current||terminal.current)return false;
  // A request delivered much later than the visibility event cannot safely
  // restore an action game: unseen obstacles may already have been replayed.
  if(reply.elapsed-current.current.elapsed.current>2000){expired('切出时未能及时保存进度，本局已停止。请返回后重新挑战。');return false;}
  current.current.elapsed.current=Math.max(current.current.elapsed.current,reply.elapsed);accept(reply);pendingPause.current=false;setConfirming(false);setMessage('本局进度已保留。准备好后继续，本局休息累计最多60秒。');return true;
 };
 const recoverError=(error:unknown)=>{
  if(!alive.current||terminal.current)return;
  // A gateway timeout or short rate limit does not end the server round.
  if(error instanceof ApiError&&error.status>=400&&error.status<500&&![408,425,429].includes(error.status)){expired(error.message);return;}
  // The server may have accepted begin/resume before its reply was lost.
  // Treat that uncertainty as a real interruption, and require a confirmed
  // pause before the next countdown instead of adopting unseen running time.
  pendingPause.current=true;hasPaused.current=true;if(allowance.current.at===null)allowance.current.at=Date.now();
  setConfirming(false);setMessage(error instanceof Error?error.message:'暂停进度暂未确认，请恢复网络后重试。');current.current.transition('paused');
 };
 const begin=()=>{
  const opt=current.current;if(!['countdown','resume-countdown'].includes(opt.phase.current)||terminal.current)return;
  if(document.hidden){pause();return;}
  opt.transition('starting');
  if(!opt.challenge.resumable){opt.begun.current=performance.now()-opt.elapsed.current;opt.onRun();opt.transition('playing');return;}
  void enqueue(async()=>{
   if(pendingPause.current&&!await pauseOnServer())return;
   const reply=await clockRequest(opt.challenge.id,started.current?'resume':'begin');
   if(!alive.current||terminal.current)return;
   accept(reply);opt.elapsed.current=Math.max(opt.elapsed.current,reply.elapsed);
   if(document.hidden||opt.phase.current==='paused'){
    pendingPause.current=true;setConfirming(true);opt.transition('paused');await pauseOnServer();return;
   }
   if(opt.phase.current!=='starting')return;
   setMessage('');opt.begun.current=performance.now()-opt.elapsed.current;opt.onRun();opt.transition('playing');
  }).catch(recoverError);
 };
 const pause=()=>{
  const opt=current.current;if(!['loading','countdown','resume-countdown','starting','playing'].includes(opt.phase.current)||terminal.current)return;
  const alreadyPaused=opt.phase.current==='resume-countdown'&&!pendingPause.current;
  const time=opt.phase.current==='playing'?Math.min(opt.challenge.duration*1000,Math.max(opt.elapsed.current,performance.now()-opt.begun.current)):opt.elapsed.current;
  opt.freeze(time);opt.elapsed.current=time;
  if(!opt.challenge.resumable){expired('离开页面后本局已中止，返回游园会可以重新挑战。');return;}
  if(alreadyPaused){opt.transition('paused');return;}
  hasPaused.current=true;pendingPause.current=true;if(allowance.current.at===null)allowance.current.at=Date.now();
  setMessage('正在确认本局进度…');setConfirming(true);opt.transition('paused');
  void enqueue(pauseOnServer).catch(recoverError);
 };
 const resume=()=>{
  const opt=current.current;if(opt.phase.current!=='paused'||document.hidden||terminal.current)return;
  if(remaining()<=0){expired();return;}
  if(!opt.canStart()){setMessage('摊位素材仍在准备，加载完成后再继续。');return;}
  const countdown=()=>{if(!alive.current||terminal.current||document.hidden||opt.phase.current!=='paused')return;if(remaining()<=0){expired();return;}opt.resetCount();opt.transition('resume-countdown');};
  if(pendingPause.current){setConfirming(true);void enqueue(pauseOnServer).then(saved=>{if(saved)countdown();}).catch(recoverError);}
  else countdown();
 };
 useEffect(()=>{
  alive.current=true;const visibility=()=>{if(document.hidden)pause();};
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',pause);
  if(document.hidden)pause();
  const timer=setInterval(()=>{
   if(!alive.current||terminal.current||!hasPaused.current)return;
   const phase=current.current.phase.current;if(!['paused','resume-countdown','starting'].includes(phase))return;
   const left=remaining();setRemainingSeconds(Math.ceil(left/1000));if(left<=0)expired();
  },250);
  return()=>{alive.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pause);};
 },[options.challenge.id]);
 return{begin,pause,resume,message,remainingSeconds,confirming};
}
