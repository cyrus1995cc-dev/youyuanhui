// The authored blend is at 60 Hz. Keep the same wall-clock response at any
// refresh rate and never overshoot after a long stall.
export function frameBlend(blendAt60:number,deltaMs:number){
  return 1-(1-Math.max(0,Math.min(1,blendAt60)))**(Math.max(0,Math.min(100,deltaMs))/(1000/60));
}

// Only render resolution changes; simulation, hit areas and clocks do not.
// Require sustained pressure, then a longer stable period before restoring it.
export class RenderResolution {
  readonly maximum:number;
  ratio:number;
  private last=0;private windowAt=0;private intervals=0;private elapsed=0;private stable=0;
  constructor(deviceRatio:number){this.maximum=Math.max(1,Math.min(1.5,deviceRatio||1));this.ratio=this.maximum;}
  sample(now:number,active:boolean){
    const dt=now-this.last;this.last=now;
    if(!active||dt<=0||dt>250){this.windowAt=now;this.intervals=0;this.elapsed=0;this.stable=0;return this.ratio;}
    if(!this.windowAt)this.windowAt=now;
    this.intervals++;this.elapsed+=dt;
    if(now-this.windowAt<2500)return this.ratio;
    const mean=this.elapsed/this.intervals,span=now-this.windowAt;
    if(mean>24){this.ratio=Math.max(1,this.ratio-.25);this.stable=0;}
    else if(mean<18){this.stable+=span;if(this.stable>=12000){this.ratio=Math.min(this.maximum,this.ratio+.25);this.stable=0;}}
    else this.stable=0;
    this.windowAt=now;this.intervals=0;this.elapsed=0;return this.ratio;
  }
}
