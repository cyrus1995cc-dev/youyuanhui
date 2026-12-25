type Pose={grounded:boolean;sliding:boolean;lane:number;visualLane:number;lastLand:number};

/** Two footfalls per cycle. Cadence stays about 4–4.5 steps/s as the track accelerates. */
export function runnerVisualPose(t:number,state:Pose,reduced=false,active=true){
  const seconds=Math.max(0,Math.min(t,50000))/1000,cycle=seconds*2.05+seconds*seconds*.002;
  const running=active&&state.grounded&&!state.sliding&&!reduced;
  const frame=state.sliding?10:!state.grounded?9:running?4+Math.floor(cycle*4)%4:5;
  const landing=Math.max(0,t-state.lastLand);
  const squash=!reduced&&landing<180?1-Math.sin(landing/180*Math.PI)*.035:1;
  return{frame,scaleX:3.25/squash,scaleY:3.25*squash,
    bob:running?Math.sin(cycle*Math.PI*4)**2*.018:0,
    lean:reduced?0:Math.max(-.06,Math.min(.06,(state.lane-state.visualLane)*-.075))};
}
