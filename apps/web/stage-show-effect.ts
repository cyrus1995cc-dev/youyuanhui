import Phaser from 'phaser';
import type {Placed} from './park-environment.ts';
import {stageScore} from '../../packages/stage-performance.ts';
import {RIDES} from '../../packages/park.ts';
import {BAND_STAGE_Y} from './park-renewal-layout.ts';
import {logicalCameraZoom} from './render-resolution.ts';

// Fixed drawing surfaces: performances never allocate particles or timers.
export class StageShowEffect {
 readonly lights:Phaser.GameObjects.Graphics;
 readonly notes:Phaser.GameObjects.Graphics;
 readonly title:Phaser.GameObjects.Text;
 constructor(scene:Phaser.Scene,private stage:Placed){
  this.lights=scene.add.graphics().setDepth(stage.y+.7).setVisible(false);
  this.notes=scene.add.graphics().setDepth(stage.y+1.6).setVisible(false);
  this.title=scene.add.text(stage.x,stage.top+(stage.bottom-stage.top)*.42,'',{
   fontFamily:'"Noto Sans SC",sans-serif',fontSize:'24px',color:'#fff1c5',stroke:'#402423',strokeThickness:5,
  }).setOrigin(.5).setDepth(stage.y+1.7).setVisible(false);
 }
 hide(){this.lights.clear().setVisible(false);this.notes.clear().setVisible(false);this.title.setVisible(false);}
 draw(age:number,reduced:boolean){
  const score=stageScore(age,reduced),o=this.stage;
  this.hide();if(!score.active||!o.image.visible)return;
  const back=this.lights.setVisible(true).setAlpha(score.envelope),front=this.notes.setVisible(true).setAlpha(score.envelope);
  const h=o.bottom-o.top,scale=Math.min(1.4,o.width/650),colors=[0xffdf89,0xbfe9e5,0xf3c4dc];
  for(let i=0;i<3;i++){
   const x=RIDES.stage.x+(i-1)*100,y=BAND_STAGE_Y-2,focus=score.solo<0||score.solo===i;
   const strength=focus?.7+.3*score.pulse:.28,color=colors[i],top=o.top+h*.30,origin=o.x+(i-1)*o.width*.20;
   // Feathered beams stay behind the musicians; their feet stay planted.
   for(let n=3;n>=1;n--)back.fillStyle(color,strength*.035).fillTriangle(origin,top,x-(42+n*19)*scale,y,x+(42+n*19)*scale,y);
   back.fillStyle(color,.12*strength).fillEllipse(x,y,112*scale,28*scale).lineStyle(1.5,color,.55*strength).strokeEllipse(x,y,86*scale,19*scale);
   for(let j=0;j<2;j++){
    const u=reduced?.45:((age/1900+i*.29+j*.5)%1),nx=x+(j?1:-1)*(44+u*24)*scale,ny=y-100-u*95*scale;
    const r=5*scale;
    front.fillStyle(color,(1-u*.7)*strength).fillEllipse(nx,ny,r*2.1,r*1.4).lineStyle(2*scale,color,(1-u*.7)*strength).lineBetween(nx+r*.8,ny,nx+r*.8,ny-20*scale).lineBetween(nx+r*.8,ny-20*scale,nx+10*scale,ny-16*scale);
   }
  }
  for(let i=0;i<17;i++){
   const u=i/16,x=o.x+(u-.5)*o.width*.66,y=o.top+h*(.34-.12*Math.sin(u*Math.PI)),a=.35+.45*score.pulse;
   back.fillStyle(0xffd68b,a*.12).fillCircle(x,y,10*scale).fillStyle(0xffefbd,a).fillCircle(x,y,2.6*scale);
  }
  const renderScale=(this.title.scene as any).controller?.renderScale||1;
  this.title.setText(score.phase==='finale'?'谢谢你的点播':'♪ 冬夜星光曲').setVisible(true).setAlpha(score.envelope).setScale(Math.max(scale,13/(24*logicalCameraZoom(this.title.scene.cameras.main,renderScale))));
 }
}
