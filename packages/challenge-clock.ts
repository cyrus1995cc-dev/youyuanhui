// A resumable round uses server-confirmed play time. Client visibility events
// never supply a pause duration or move an accepted clock backwards.
export const CHALLENGE_PAUSE_MS=60_000;
export const CHALLENGE_READY_MS=120_000;
export type ChallengeClock={version:1;elapsed:number;activeAt:number|null;pausedAt:number|null;pausedMs:number;started:boolean};
export type ChallengeClockAction='begin'|'pause'|'resume';
export type ChallengeClockReply={elapsed:number;remainingMs:number;started:boolean;paused:boolean;serverNow:number};
export function newChallengeClock():ChallengeClock{return{version:1,elapsed:0,activeAt:null,pausedAt:null,pausedMs:0,started:false};}
export function challengeClockReply(clock:ChallengeClock,now:number):ChallengeClockReply{
 const waiting=clock.pausedAt===null?0:Math.max(0,now-clock.pausedAt);
 return{elapsed:clock.elapsed+(clock.activeAt===null?0:Math.max(0,now-clock.activeAt)),remainingMs:Math.max(0,CHALLENGE_PAUSE_MS-clock.pausedMs-waiting),started:clock.started,paused:clock.pausedAt!==null,serverNow:now};
}
export function changeChallengeClock(previous:ChallengeClock,action:ChallengeClockAction,now:number):ChallengeClock{
 if(!['begin','pause','resume'].includes(action)||!Number.isFinite(now))throw new Error('挑战计时请求无效');
 const clock={...previous},waiting=clock.pausedAt===null?0:Math.max(0,now-clock.pausedAt);
 if(clock.pausedMs+waiting>=CHALLENGE_PAUSE_MS)throw new Error('本局累计休息已满60秒，请返回后重新挑战。');
 if(action==='pause'){
  if(clock.pausedAt!==null)return clock;
  if(clock.activeAt!==null)clock.elapsed+=Math.max(0,now-clock.activeAt);
  clock.activeAt=null;clock.pausedAt=now;return clock;
 }
 // Retried begin/resume requests do not reset time or replenish the allowance.
 if(clock.activeAt!==null)return clock;
 clock.pausedMs+=waiting;clock.pausedAt=null;clock.activeAt=now;clock.started=true;return clock;
}
