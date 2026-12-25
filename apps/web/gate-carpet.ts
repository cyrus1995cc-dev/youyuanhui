// Painted into the terrain canvas: the runner shares the paving's ground plane
// and sits beneath every foot, column shadow and railway. It adds no hit area.
export function drawGateCarpet(ctx:CanvasRenderingContext2D){
 const center=(y:number)=>2180+(4270-y)*.035;
 const top=4145,bottom=4355,half=85;
 function outline(inset=0){
  const p=new Path2D(),l=half-inset;
  p.moveTo(center(top)-l,top+inset);
  p.quadraticCurveTo(2178-l,4245,center(bottom)-l,bottom-inset);
  p.lineTo(center(bottom)+l,bottom-inset);
  p.quadraticCurveTo(2178+l,4245,center(top)+l,top+inset);
  p.closePath();return p;
 }
 ctx.save();
 const body=outline();
 ctx.translate(0,2);ctx.fillStyle='#3c314836';ctx.fill(body);ctx.translate(0,-2);
 const velvet=ctx.createLinearGradient(2090,0,2270,0);
 velvet.addColorStop(0,'#733646');velvet.addColorStop(.18,'#974452');velvet.addColorStop(.48,'#ac5360');velvet.addColorStop(.8,'#984653');velvet.addColorStop(1,'#773646');
 ctx.fillStyle=velvet;ctx.fill(body);
 ctx.strokeStyle='#613143';ctx.lineWidth=2;ctx.stroke(body);
 ctx.strokeStyle='#cdac75';ctx.lineWidth=2.3;ctx.stroke(outline(6));
 ctx.strokeStyle='#e2c79580';ctx.lineWidth=.9;ctx.stroke(outline(10));
 // Quiet woven nap, continuous in world coordinates across terrain chunks.
 ctx.save();ctx.clip(outline(12));ctx.lineWidth=.7;
 for(let y=top+13;y<bottom-12;y+=5){
  ctx.strokeStyle=(y-top)%10?'#f3bbab0b':'#46273f10';ctx.beginPath();ctx.moveTo(center(y)-half,y);ctx.lineTo(center(y)+half,y+1);ctx.stroke();
 }
 ctx.restore();
 // Short stitched end bands and a restrained snowflake, rather than text.
 for(const y of [top+20,bottom-20]){
  ctx.strokeStyle='#d5b77e99';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(center(y)-48,y);ctx.lineTo(center(y)+48,y);ctx.stroke();
  for(const dx of [-43,43]){ctx.fillStyle='#dbbd84';ctx.beginPath();ctx.moveTo(center(y)+dx,y-3);ctx.lineTo(center(y)+dx+3,y);ctx.lineTo(center(y)+dx,y+3);ctx.lineTo(center(y)+dx-3,y);ctx.closePath();ctx.fill();}
 }
 const cx=center(top+43),cy=top+43;
 ctx.strokeStyle='#dabe8799';ctx.lineWidth=1.5;
 for(let i=0;i<6;i++){
  const a=i*Math.PI/3,s=Math.sin(a),c=Math.cos(a);
  ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+s*11,cy+c*11);
  for(const side of [-1,1]){ctx.moveTo(cx+s*7,cy+c*7);ctx.lineTo(cx+s*5+c*side*3,cy+c*5-s*side*3);}
  ctx.stroke();
 }
 ctx.restore();
}
