/** A shared score, projected from server time instead of each visitor's arrival. */
export const PARK_PROGRAM_INTERVAL=10*60_000;
export const PARK_PROGRAM_DURATION=36_000;
export const PARK_PROGRAM_NOTICE=30_000;
export const PARK_PROGRAM_TITLE='城堡烟花秀';
export type ParkProgramPhase='quiet'|'upcoming'|'playing';
export type ParkProgramState={phase:ParkProgramPhase;id:number;startsAt:number;endsAt:number;nextStartsAt:number;elapsed:number;remaining:number;untilStart:number};

export function parkProgramAt(serverNow:number):ParkProgramState|null{
 if(!Number.isFinite(serverNow)||serverNow<0)return null;
 const now=Math.floor(serverNow),current=Math.floor(now/PARK_PROGRAM_INTERVAL)*PARK_PROGRAM_INTERVAL,age=now-current;
 if(age<PARK_PROGRAM_DURATION)return{phase:'playing',id:current,startsAt:current,endsAt:current+PARK_PROGRAM_DURATION,nextStartsAt:current+PARK_PROGRAM_INTERVAL,elapsed:age,remaining:PARK_PROGRAM_DURATION-age,untilStart:0};
 const next=current+PARK_PROGRAM_INTERVAL,until=next-now;
 return{phase:until<=PARK_PROGRAM_NOTICE?'upcoming':'quiet',id:next,startsAt:next,endsAt:next+PARK_PROGRAM_DURATION,nextStartsAt:next,elapsed:0,remaining:0,untilStart:until};
}

/** Ignore slow/old replies. Wall-clock edits cannot move an accepted score. */
export class ParkProgramClock{
 private serverAt=0;private monotonicAt=0;private sampleSent=-Infinity;
 ready=false;
 sync(serverNow:number,receivedAt:number,sentAt=receivedAt){
  const rtt=receivedAt-sentAt;
  if(!Number.isFinite(serverNow)||serverNow<0||!Number.isFinite(receivedAt)||!Number.isFinite(sentAt)||rtt<0||rtt>10_000||sentAt<this.sampleSent)return false;
  this.serverAt=serverNow+rtt/2;this.monotonicAt=receivedAt;this.sampleSent=sentAt;this.ready=true;return true;
 }
 now(monotonicNow:number){return this.ready&&Number.isFinite(monotonicNow)&&monotonicNow>=this.monotonicAt?this.serverAt+monotonicNow-this.monotonicAt:null;}
 state(monotonicNow:number){const now=this.now(monotonicNow);return now===null?null:parkProgramAt(now);}
}

/** Warm opening, jewel-toned eaves, golden finale. No rapid flashing. */
export function parkProgramLights(age:number,reduced=false){
 const active=Number.isFinite(age)&&age>=0&&age<PARK_PROGRAM_DURATION;
 if(!active)return{active:false,envelope:0,sweep:0,gold:0,rose:0,teal:0,star:0,fireworks:-1};
 const envelope=reduced?1:Math.min(1,age/1200,(PARK_PROGRAM_DURATION-age)/2200);
 return{active:true,envelope,sweep:reduced?1:Math.min(1,age/4200),gold:reduced?1:.72+.22*Math.sin(Math.PI*Math.min(1,age/32000)),
  rose:reduced?.35:age<5000?0:age<15000?Math.sin((age-5000)/10000*Math.PI)*.85:age>27000?.45:0,
  teal:reduced?.25:age<13000?0:age<27000?Math.sin((age-13000)/14000*Math.PI)*.65:0,
  star:reduced?1:.72+.28*Math.sin(Math.PI*Math.min(1,age/36000)),
  fireworks:age>=5000&&age<29500?age-5000:-1};
}
