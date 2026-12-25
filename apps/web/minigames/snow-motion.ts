import {SNOW_FLIGHT} from '../../../packages/snow.ts';

export const SNOW_RELEASE=52;
export const SNOW_RECOVER=200;
export const SNOW_EFFECT_LIFETIME=1050;
// Show every accepted throw when the clock expires, including a ball
// released right before the buzzer. A paused round freezes this clock.
export function snowFeedbackTime(elapsed:number, durationSeconds:number) {
  return elapsed >= durationSeconds * 1000 ? elapsed : Math.max(0, elapsed - SNOW_FLIGHT);
}
export type SnowShot={serial:number;target:number|null;x:number;y:number;at:number;visualAt:number;kind:'normal'|'gold'|'gift'|'miss';baseY:number;origin:{x:number;y:number}};
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function snowProjectile(shot:Pick<SnowShot,'x'|'y'|'origin'>,age:number){
 const t=clamp((age-SNOW_RELEASE)/(SNOW_FLIGHT-SNOW_RELEASE));
 // A continuous arc: most travel happens promptly, with a small perspective
 // slowdown as the snowball recedes. Contact always shares the sound clock.
 const u=t*(1.08-.08*t),lift=Math.min(.035,Math.max(.012,(shot.origin.y-shot.y)*.04));
 return{x:shot.origin.x+(shot.x-shot.origin.x)*u,y:shot.origin.y+(shot.y-shot.origin.y)*u-lift*4*u*(1-u),size:1-.66*u,rotation:-.6+u*1.4,visible:age>=SNOW_RELEASE&&age<SNOW_FLIGHT};
}
// Keep the lower edge of the sleeve below the frame as the wrist turns.
// Offsets are in pixels for a 600px high range and scale down on short screens.
const handPoses=[
 {t:0,x:0,y:0,angle:0,scale:1},
 {t:28,x:9,y:-3,angle:10,scale:1.03},
 {t:SNOW_RELEASE,x:-11,y:-15,angle:-14,scale:.98},
 {t:95,x:-28,y:-15,angle:-23,scale:.96},
 {t:135,x:-18,y:0,angle:-29,scale:.93},
 {t:165,x:8,y:14,angle:8,scale:.94},
 {t:SNOW_RECOVER,x:0,y:0,angle:0,scale:1},
];
export function snowHand(age:number,reduced=false,fieldHeight=600){
 const idle=age<0||age>=SNOW_RECOVER;
 const empty=age<SNOW_RELEASE?0:1-clamp((age-150)/38);
 if(reduced||idle)return{x:0,y:0,angle:0,scale:1,empty,loaded:1-empty};
 const end=handPoses.findIndex(k=>k.t>=age);
 const a=handPoses[Math.max(0,end-1)],b=handPoses[end];
 const v=clamp((age-a.t)/(b.t-a.t||1)),s=v*v*(3-2*v);
 const ratio=Math.min(1,fieldHeight/600);
 return {
  x:(a.x+(b.x-a.x)*s)*ratio,
  y:(a.y+(b.y-a.y)*s)*ratio,
  angle:a.angle+(b.angle-a.angle)*s,
  scale:a.scale+(b.scale-a.scale)*s,
  empty,loaded:1-empty
 };
}

export class SnowEffects{
 private ctx:CanvasRenderingContext2D;
 constructor(private canvas:HTMLCanvasElement,private ball:HTMLImageElement){this.ctx=canvas.getContext('2d')!;}
 resize(width:number,height:number){const dpr=Math.min(window.devicePixelRatio||1,1.75);this.canvas.width=Math.round(width*dpr);this.canvas.height=Math.round(height*dpr);this.ctx.setTransform(dpr,0,0,dpr,0,0);}
 draw(shots:readonly SnowShot[],now:number,width:number,height:number,reduced:boolean){
  const ctx=this.ctx;ctx.clearRect(0,0,width,height);const scale=width/350;
  for(const shot of shots){
   const age=now-shot.visualAt;if(age<0||age>SNOW_EFFECT_LIFETIME)continue;
   if(age<SNOW_FLIGHT){
    const p=snowProjectile(shot,age);if(!p.visible)continue;
    if(!reduced)for(let i=3;i>=1;i--){const trail=snowProjectile(shot,age-i*7);if(trail.visible){const d=29*scale*trail.size;ctx.globalAlpha=.035*(4-i);ctx.drawImage(this.ball,trail.x*width-d/2,trail.y*height-d/2,d,d);}}
    const d=29*scale*p.size;ctx.globalAlpha=1;ctx.save();ctx.translate(p.x*width,p.y*height);ctx.rotate(p.rotation);ctx.drawImage(this.ball,-d/2,-d/2,d,d);ctx.restore();
   }else{
    const t=(age-SNOW_FLIGHT)/1000,x=shot.x*width,y=shot.y*height,gold=shot.kind==='gold',bad=shot.kind==='gift',miss=shot.kind==='miss';
    const life=reduced?.2:.55,count=reduced?5:miss?10:gold?24:18;
    if(t<life){
     // Short, asymmetric contact cloud; larger flakes fall under gravity.
     for(let i=0;i<count;i++){
      const a=fract(Math.sin((i+1)*127.1+shot.serial*13.7)*43758.54),b=fract(Math.sin(i*311.7+shot.serial*19.1)*9358.3);
      const vx=(a-.5)*(miss?90:160)*scale,vy=-(35+b*100)*scale,px=x+vx*t,py=y+vy*t+190*scale*t*t;
      const alpha=Math.max(0,1-t/life),radius=(i<5?3.2:1.1+b*1.4)*scale*(1-.4*t/life);
      ctx.globalAlpha=alpha*(i<5?.9:.75);ctx.fillStyle=gold&&i%4===0?'#ffe2a1':bad&&i%5===0?'#e5b9a1':i%2?'#f5f9fa':'#d4e8f3';ctx.beginPath();ctx.ellipse(px,py,radius,radius*(.65+b*.4),a*5,0,Math.PI*2);ctx.fill();
     }
     if(t<.14){const k=t/.14;ctx.globalAlpha=(1-k)*.5;ctx.strokeStyle=gold?'#ffe1a1':bad?'#f4c4ac':'#f4fbff';ctx.lineWidth=1.4*scale;ctx.beginPath();ctx.ellipse(x,y,(6+12*k)*scale,(4+8*k)*scale,0,0,Math.PI*2);ctx.stroke();}
     if(gold&&!reduced)for(let i=0;i<4;i++){const a=i*1.8+.3,r=(10+t*50)*scale;ctx.save();ctx.translate(x+Math.cos(a)*r,y+Math.sin(a)*r-15*t);ctx.rotate(t*3+a);ctx.globalAlpha=Math.max(0,1-t/.45);ctx.fillStyle='#ffe7ac';ctx.beginPath();ctx.moveTo(0,-3.5*scale);ctx.lineTo(1.3*scale,-1.2*scale);ctx.lineTo(3.5*scale,0);ctx.lineTo(1.3*scale,1.2*scale);ctx.lineTo(0,3.5*scale);ctx.lineTo(-1.3*scale,1.2*scale);ctx.lineTo(-3.5*scale,0);ctx.lineTo(-1.3*scale,-1.2*scale);ctx.closePath();ctx.fill();ctx.restore();}
    }
    if(!miss&&!bad&&t<.4&&!reduced){ctx.globalAlpha=Math.max(0,1-t/.4)*.5;ctx.fillStyle='#eff7f9';for(let i=0;i<5;i++){const dx=(i-2)*5*scale;ctx.beginPath();ctx.ellipse(x+dx,shot.baseY*height+1+t*4,2.7*scale,1.2*scale,0,0,Math.PI*2);ctx.fill();}}
   }
  }
  ctx.globalAlpha=1;
 }
 clear(){this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);}
}
function fract(v:number){return v-Math.floor(v);}
