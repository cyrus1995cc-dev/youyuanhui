import {Clock3, Sparkles} from 'lucide-react';
import type {ChallengePhase, useChallengeRecovery} from '../use-challenge-recovery.ts';

type ReadyProps={
  phase:ChallengePhase; count:number; cue:string; goal:string; skip?:()=>void;
};

export function ChallengeReady({phase,count,cue,goal,skip}:ReadyProps){
  if(!['loading','countdown','resume-countdown','starting'].includes(phase))return null;
  const waiting=phase==='loading'||phase==='starting';
  const hint=phase==='loading'?'正在准备摊位…':phase==='starting'?'正在确认本局进度…':
    phase==='resume-countdown'?'倒计时结束后继续本局':goal;
  return <div className="mini-ready-cover" aria-live="polite">
    <b key={count}>{waiting?<Sparkles size={36} aria-hidden/>:count}</b>
    <p>{cue}</p>
    <small>{hint}</small>
    {phase==='countdown'&&skip&&<button className="ready-skip" onClick={skip}>直接开始</button>}
  </div>;
}

type NoticeProps={
  phase:ChallengePhase; recovery:ReturnType<typeof useChallengeRecovery>; error:string;
  onClose():void; retry?:()=>void; gift?:boolean; renderReady?:boolean; renderIssue?:string; onResume?:()=>void;
};

// Keep the notice outside the board. In landscape the gift canvas can be
// only 200px wide, too narrow for recovery controls and status information.
export function ChallengeNotice({phase,recovery,error,onClose,retry,gift,renderReady=true,renderIssue,onResume}:NoticeProps){
  if(!['paused','interrupted','settling','error'].includes(phase))return null;
  const paused=phase==='paused',busy=phase==='settling',failed=phase==='error';
  const title=paused?'挑战已暂停':busy?'正在确认成绩':failed?(retry?'结算暂未完成':'摊位还没加载好'):'本局已停止';
  const message=paused?renderIssue||recovery.message:busy?'请稍候，正在核对本局结果。':
    error||recovery.message||'回到游园会后可以重新挑战。';
  return <div className="game-cover">
    <div className="cover-content" role={busy?'status':'dialog'} aria-label={title}>
      {paused?<Clock3 size={30} aria-hidden/>:<Sparkles size={30} aria-hidden/>}
      <h2>{title}</h2>
      <p>{message}</p>
      {paused&&<span className="recovery-allowance">休息时间还剩 <b>{recovery.remainingSeconds}</b> 秒</span>}
      {!busy&&<div className="recovery-actions">
        {paused&&<button className="primary-button" disabled={recovery.confirming||!renderReady} onClick={onResume||recovery.resume}>
          {!renderReady?'正在恢复画面…':recovery.confirming?'正在保存进度…':'准备好了，继续这一局'}
        </button>}
        {failed&&retry&&<button className="primary-button" onClick={retry}>重试结算</button>}
        <button className="secondary-button" onClick={onClose}>{gift?'回到游园会':'返回游园会'}</button>
      </div>}
      {paused&&<small className="recovery-note">刷新或关闭页面会结束本局。</small>}
    </div>
  </div>;
}
