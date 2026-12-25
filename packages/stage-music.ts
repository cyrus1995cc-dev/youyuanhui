import {STAGE_BEAT_MS,STAGE_SHOW_DURATION} from './stage-performance.ts';
// Eight bars of winter dance: bells, brass, bass and a light four-on-the-floor.
// It is pre-rendered to one MP3 and played by the existing background-music owner.
export const STAGE_RATE=22050;
export function renderStageMusic(){
 const pcm=new Float32Array(STAGE_RATE*STAGE_SHOW_DURATION/1000),beat=STAGE_BEAT_MS/1000;
 const tone=(midi:number,at:number,length:number,gain:number,kind='bell')=>{
  const hz=440*2**((midi-69)/12),start=Math.round(at*STAGE_RATE);
  for(let i=0;i<Math.round(length*STAGE_RATE)&&start+i<pcm.length;i++){
   const t=i/STAGE_RATE,p=t/length,a=Math.min(1,t/(kind==='brass'?.045:.008));
   const env=a*(1-p)**2*(kind==='bell'?Math.exp(-p*3):1),w=2*Math.PI*hz*t;
   const wave=kind==='bell'?Math.sin(w)+.18*Math.sin(w*2.76):Math.sin(w)+.20*Math.sin(w*2)+.08*Math.sin(w*3);
   pcm[start+i]+=wave*gain*env;
  }
 };
 let seed=717;
 const brush=(at:number,gain:number)=>{
  const start=Math.round(at*STAGE_RATE),length=Math.round(.12*STAGE_RATE);let low=0;
  for(let i=0;i<length&&start+i<pcm.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;const white=seed/4294967296*2-1;
   low+=(white-low)*.3;pcm[start+i]+=(white-low)*gain*(1-i/length)**3;
  }
 };
 const chords=[[60,64,67],[57,60,64],[53,57,60],[55,59,62]];
 for(let b=0;b<32;b++){
  const c=chords[Math.floor(b/8)%4],at=b*beat;
  if(b<4){tone(79+b*2,at,.20,.045);continue;}
  if(b>=28){if(b===28){for(const n of [60,64,67,72,79])tone(n,at,1.45,.065);tone(36,at,1.30,.13,'bass');}continue;}
  tone(c[0]-24+(b%4===3?7:0),at+.025,.32,.145,'bass');
  for(const n of c)tone(n,at+.045,.32,.025,'brass');
  tone(32,at,.14,.24,'bass');
  brush(at+.04,b%2?.09:.035);brush(at+beat/2,.066);
  if(b>=12&&b<20){tone(b%2?50:43,at+beat/2,.10,.12,'bass');brush(at+beat/2,.065);}
 }
 const melody=[76,79,81,79,76,74,72,74,76,79,84,83,81,79,76,74,77,81,79,77,76,74,71,72];
 melody.forEach((m,i)=>{const at=(i+4)*beat,kind=i<16?'bell':'brass';tone(m,at,.40,i>=8&&i<16?.105:.16,kind);if(i%4===3)tone(m+12,at+beat/2,.18,.035);});
 for(let i=0;i<pcm.length;i++)pcm[i]=Math.tanh(pcm[i]*1.35)*.8;
 return pcm;
}
