import {useEffect,useRef,useState} from 'react';
import {Camera,Download} from 'lucide-react';
import {GAMES,type Profile} from '../../packages/protocol.ts';
import {KeepsakeStamp} from './KeepsakeStamp.tsx';
import {PUZZLE_ART} from './PuzzleCollection.tsx';
import {PARK_FONT,readyParkFont} from './typography.ts';
import {DISCOVERIES,knownResidents,type PassportMemory} from './passport.ts';
import type {ResidentMemory} from './resident-story.ts';
import {allStallsCompleted} from './journey.ts';
import {GAME_STAMPS} from './game-stamps.tsx';
import './tour-continuation.css';

function fitText(ctx:CanvasRenderingContext2D,value:string,width:number){
 let text=value;while(text.length>1&&ctx.measureText(text).width>width)text=text.slice(0,-2)+'…';return text;
}
export function TourCompletion({profile,memory,story,onPhoto}:{profile:Profile;memory:PassportMemory;story:ResidentMemory;onPhoto():void}){
 const [image,setImage]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const alive=useRef(true),currentUrl=useRef(''),pageRef=useRef<HTMLElement>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;URL.revokeObjectURL(currentUrl.current);};},[]);
 const friends=knownResidents(memory,story).length,qualified=profile.pieces.length===4&&allStallsCompleted(profile);
 if(!qualified)return <p>集齐拼图并正式通关六个游戏后，可生成游园纪念。</p>;
 async function save(){
  if(busy)return;setBusy(true);setError('');
  try{
   await readyParkFont();const art=new Image();art.src=PUZZLE_ART;await art.decode();
   if(!alive.current)return;
   const artHeight=832*art.naturalHeight/art.naturalWidth;
   const canvas=document.createElement('canvas');canvas.width=960;canvas.height=852+artHeight;const c=canvas.getContext('2d');if(!c)throw new Error('暂时无法生成纪念页，请稍后重试。');
   c.fillStyle='#f8efdc';c.fillRect(0,0,canvas.width,canvas.height);c.strokeStyle='#b69965';c.lineWidth=2;c.strokeRect(30,30,900,canvas.height-60);c.strokeStyle='#d7c5a0';c.strokeRect(40,40,880,canvas.height-80);
   c.textAlign='center';c.fillStyle='#7b745e';c.font=`500 19px ${PARK_FONT}`;c.fillText('NINETON · MERRY CHRISTMAS',480,93);
   c.fillStyle='#31574f';c.font=`600 45px ${PARK_FONT}`;c.fillText('九吨圣诞游园会',480,157);
   // Preserve the full artwork and place the captions and stamps beneath it.
   c.drawImage(art,64,238,832,artHeight);c.translate(0,artHeight-468);
   c.fillStyle='#31574f';c.font=`600 34px ${PARK_FONT}`;c.fillText(fitText(c,`恭喜${profile.name}，全部游戏通关！`,790),480,782);
   const stamps=[...pageRef.current!.querySelectorAll<SVGSVGElement>('.keepsake-stamp')];
   for(let i=0;i<GAMES.length;i++){
    const x=203+(i%3)*277,y=902+Math.floor(i/3)*167;
    const source=stamps[i],svg=source.cloneNode(true) as SVGSVGElement;
    const appearance=getComputedStyle(source),angle=Number.parseFloat(appearance.getPropertyValue('--stamp-turn'))||0;
    svg.setAttribute('xmlns','http://www.w3.org/2000/svg');svg.setAttribute('width','120');svg.setAttribute('height','120');svg.style.color=appearance.color;svg.style.transform='none';
    const style=document.createElementNS('http://www.w3.org/2000/svg','style');style.textContent='text{font-family:"Microsoft YaHei",sans-serif}.stamp-microtype{font-size:7px;letter-spacing:1.5px;font-weight:550}.stamp-title{font-size:12px;letter-spacing:.8px;font-weight:650}.stamp-title.is-long{font-size:10px;letter-spacing:0}';svg.prepend(style);
    const stampUrl=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'}));
    try{const stamp=new Image();stamp.src=stampUrl;await stamp.decode();c.save();c.translate(x,y);c.rotate(angle*Math.PI/180);c.drawImage(stamp,-72,-72,144,144);c.restore();}finally{URL.revokeObjectURL(stampUrl);}
    if(!alive.current)return;c.font=`500 22px ${PARK_FONT}`;c.fillStyle='#526555';c.fillText(GAMES[i].short,x,y+88);
   }
   c.fillStyle='#7a735e';c.font=`400 19px ${PARK_FONT}`;c.fillText(`遇见 ${friends} 位居民  ·  收藏 ${memory.secrets.length} 处小惊喜`,480,1206);
   c.font=`400 17px ${PARK_FONT}`;c.fillText('2026 / 27  ·  圣诞快乐 · 元旦快乐',480,1252);
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('纪念页生成失败，请再试一次。')),'image/png'));
   if(!alive.current)return;URL.revokeObjectURL(currentUrl.current);currentUrl.current=URL.createObjectURL(blob);setImage(currentUrl.current);
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'暂时没生成成功，请再试一次。');}finally{if(alive.current)setBusy(false);}
 }
 return <div className="tour-completion">
  <article ref={pageRef} className="tour-memory-page" aria-label={`${profile.name}的游园纪念`}>
   <p className="tour-memory-edition">NINETON · MERRY CHRISTMAS</p><img className="tour-memory-art" src={PUZZLE_ART} alt="吨总与你相约九吨圣诞游园会"/>
   <div className="tour-memory-owner"><strong>恭喜{profile.name}，全部游戏通关！</strong></div>
   <div className="tour-memory-stamps">{GAMES.map((g,i)=><div key={g.id}><KeepsakeStamp {...GAME_STAMPS[g.id]} title={g.tag} earned index={i}/><span>{g.short}</span></div>)}</div>
   <div className="tour-memory-footprints"><span>遇见 <b>{friends}</b> 位居民</span><i/><span>发现 <b>{memory.secrets.length}/{DISCOVERIES.length}</b> 处小惊喜</span></div>
   <p className="tour-memory-ending">2026 / 27 · 圣诞快乐 · 元旦快乐</p>
  </article>
  <button className="primary-button" disabled={busy} onClick={()=>void save()}><Download size={18}/>{busy?'正在整理纪念页…':image?'重新生成纪念图片':'生成纪念图片'}</button>
  {error&&<p className="error-text" role="alert">{error}</p>}
  {image&&<div className="tour-memory-export"><img src={image} alt={`${profile.name}的游园纪念，可长按保存`}/><a href={image} download="九吨六站游园纪念.png" className="secondary-button"><Download size={17}/>保存纪念图片</a><p>手机也可长按图片保存</p></div>}
  <button className="secondary-button" onClick={onPhoto}><Camera size={18}/>再和伙伴拍张合影</button>
  <p className="sheet-footnote">这是一份游园纪念，不增加拼图或实物奖励。<br/>图片仅在当前设备生成。</p>
 </div>;
}
