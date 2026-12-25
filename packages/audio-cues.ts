export const AUDIO_EVENTS=['flip','match','miss','hit','hurt','jump','slide','move','coin','success','count','land','combo','scene'] as const;
export const AMBIENT_EVENTS=['footstep','train','skate','chimes','cocoa','gift-open','wish-sparkler','firework-burst','ride-lights'] as const;
export type AmbientEvent=typeof AMBIENT_EVENTS[number];
export type SoundEvent=typeof AUDIO_EVENTS[number]|AmbientEvent;
export const CUE_RATE=22050;
type Note={at:number;length:number;hz:number;end?:number;gain:number;wood?:boolean};
type Noise={at:number;length:number;gain:number;cutoff:number};
export function renderAudioCue(game:string,event:SoundEvent){
 const notes:Note[]=[],noises:Noise[]=[];
 const tone=(hz:number,length=.16,gain=.20,at=0,end=hz,wood=false)=>notes.push({hz,length,gain,at,end,wood});
 const noise=(length:number,gain:number,cutoff:number,at=0)=>noises.push({length,gain,cutoff,at});
 const bell=(hz:number,at=0)=>{tone(hz,.32,.18,at);tone(hz*2.76,.12,.045,at);};
 if(event==='footstep'){noise(.12,.21,1500);noise(.065,.1,3800,.025);tone(110,.07,.06,0,75,true);}
 else if(event==='train'){
  // Two steam calls. Retain the low pipe, with enough energy in the upper
  // pipes for a phone speaker to carry the whistle over the park music.
  for(const [at,length,gain] of [[0,.56,.22],[.71,.39,.20]] as const){
   tone(196,length,gain*.65,at,185);tone(392,length,gain,at,370);
   tone(588,length,gain*.59,at,555);tone(784,length,gain*.27,at,740);
   noise(length,.085,2200,at);
  }
 }
 else if(event==='cocoa'){noise(.24,.24,1050,.02);tone(212,.15,.13,.07,344,true);tone(970,.12,.08,.32,850,true);bell(784,.40);}
 else if(event==='gift-open'){noise(.11,.18,2600);[784,988,1319].forEach((hz,i)=>bell(hz,.08+i*.09));}
 else if(event==='skate'){noise(.46,.16,2900);noise(.19,.10,4700,.28);}
 else if(event==='chimes'){[1568,2093,1760].forEach((hz,i)=>bell(hz,i*.15));}
 else if(event==='wish-sparkler'){[1568,1976,2349,3136,2637].forEach((hz,i)=>{bell(hz,.045+i*.085);noise(.064,.068,5600,.045+i*.085);});}
 else if(event==='firework-burst'){
  // Reference cue: a low, rounded report followed by a dry crackle tail.
  // Keep a second softer report in the tail so browsers that cannot decode
  // the sampled reference still retain its broad, distant-firework shape.
  noise(.82,.15,3200,.08);tone(170,.35,.28,.12,52,true);noise(.18,.30,1450,.14);
  for(let j=0;j<9;j++)noise(.045,.12-j*.008,5600,.17+j*.065);
  tone(112,.34,.20,.49,48,true);noise(.16,.22,1500,.51);
  for(let j=0;j<5;j++)noise(.04,.09-j*.01,5200,.55+j*.07);
 }
 else if(event==='ride-lights'){[698,880,1047,1397].forEach((hz,i)=>bell(hz,i*.08));}
 else if(event==='success'){[523,659,784,1047].forEach((hz,i)=>bell(hz,i*.085));}
 else if(event==='count'){tone(660,.10,.17);tone(1320,.07,.04);}
 else if(event==='hurt'){noise(.16,.30,game==='snow'?2600:1200);tone(game==='snow'?190:135,.14,.13,0,80,true);noise(.1,.12,3400,.05);}
 else if(game==='memory'){
  if(event==='flip'){noise(.045,.16,4400);noise(.065,.11,2300,.035);tone(210,.045,.075,.025,155,true);}
  else if(event==='match'){tone(440,.08,.13,0,415,true);tone(660,.10,.11,.055,640,true);bell(1319,.12);}
  else{noise(.075,.12,3100);tone(260,.085,.09,0,230,true);tone(195,.09,.07,.09,175,true);}
 }else if(game==='spot'){
  if(event==='match'){noise(.07,.16,3700);tone(780,.075,.12,0,920,true);bell(1568,.065);}
  else if(event==='scene'){noise(.25,.17,2300);[659,880,1175].forEach((hz,i)=>bell(hz,.08+i*.07));}
  else if(event==='flip'){bell(1568);tone(2093,.15,.06,.07);}
  else{tone(294,.12,.14,0,230);noise(.07,.08,1500);}
 }else if(game==='catch'){
  if(event==='combo'){[988,1319,1976].forEach((hz,i)=>bell(hz,i*.045));}
  else if(event==='hit'){noise(.055,.20,2300);tone(220,.075,.16,0,145,true);noise(.07,.06,4500,.035);bell(1047,.045);}
  else{noise(.12,.14,900);tone(330,.15,.10,0,180);}
 }else if(game==='runner'||game==='pack'){
  if(event==='jump'&&game==='pack'){noise(.075,.12,2600);tone(260,.16,.21,0,740,true);tone(740,.09,.07,.12,960);}
  else if(event==='combo'&&game==='pack'){[1175,1480,1760].forEach((hz,i)=>bell(hz,i*.085));}
  else if(event==='jump'){noise(.11,.20,2800);tone(280,.12,.07,0,580,true);}
  else if(event==='slide'){noise(.24,.24,3200);noise(.11,.08,1100,.10);}
  else if(event==='move'){noise(.075,.18,3900);tone(180,.05,.04,0,140,true);}
  else if(event==='coin'||event==='combo'){bell(1319);bell(1976,.045);}
  else if(event==='land'||event==='hit'){noise(.13,.24,game==='pack'?2100:1400);noise(.06,.09,4000,.04);tone(game==='pack'?110:150,.09,.13,0,70,true);}
  else{noise(.12,.14,1400);}
 }else if(game==='snow'){
  if(event==='move'){noise(.16,.27,2100);tone(240,.10,.06,0,680);}
  else if(event==='hit'){noise(.17,.35,3100);tone(185,.11,.15,0,85,true);}
  else if(event==='coin'||event==='combo'){[1047,1568,2093].forEach((hz,i)=>bell(hz,i*.05));}
  else{noise(.11,.16,1300);tone(390,.12,.17,0,280);tone(251,.13,.13,.075,145);}
 }else{bell(784);bell(1175,.10);}
 const seconds=Math.max(.25,...notes.map(n=>n.at+n.length),...noises.map(n=>n.at+n.length))+.02;
 const pcm=new Float32Array(Math.ceil(seconds*CUE_RATE));
 for(const n of notes){let phase=0;for(let i=0;i<Math.ceil(n.length*CUE_RATE);i++){
  const t=i/CUE_RATE,p=t/n.length,hz=n.hz*Math.pow((n.end||n.hz)/n.hz,p);phase+=hz/CUE_RATE*Math.PI*2;
  // Whistles sustain while the valve is open. The other cues are percussive.
  const attack=Math.min(1,t/(event==='train' ? .043 : .006));
  const decay=event==='train'?Math.min(1,(n.length-t)/.13)*(1-.2*p):Math.exp(-p*5)*(1-p);
  const sample=Math.sin(phase)+(n.wood?.24*Math.sin(phase*3):0);
  pcm[Math.round(n.at*CUE_RATE)+i]+=sample*attack*decay*n.gain;
 }}
 let seed=34823;
 for(const n of noises){let low=0;const a=1-Math.exp(-2*Math.PI*n.cutoff/CUE_RATE);for(let i=0;i<Math.ceil(n.length*CUE_RATE);i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;const random=seed/4294967296*2-1;low+=a*(random-low);
  const t=i/CUE_RATE,p=t/n.length;pcm[Math.round(n.at*CUE_RATE)+i]+=low*Math.min(1,t/.005)*(1-p)**2*n.gain;
 }}
 for(let i=0;i<pcm.length;i++)pcm[i]=Math.tanh(pcm[i]*1.5)*.8;
 return pcm;
}
