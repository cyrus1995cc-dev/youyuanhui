import {useEffect,useRef,useState} from 'react';
import {Camera,Castle,Download,FerrisWheel,Landmark,Share2,TreePine} from 'lucide-react';
import {WORLD_SPAWN} from '../../packages/protocol.ts';
import type {WorldController} from './world.ts';
import {PARK_FONT} from './typography.ts';
import {PHOTO_SPOTS,photoFrame,photoSpotAt} from './photo-composition.ts';
const PHOTO_SPOT_ICONS=[Landmark,TreePine,FerrisWheel,Castle];
export function PhotoKeepsake({name,world,onVisit}:{name:string;world:WorldController|null;onVisit(p:typeof PHOTO_SPOTS[number]):void}){
 const [busy,setBusy]=useState(false),[url,setUrl]=useState(''),[error,setError]=useState('');
 const receipt=useRef<HTMLDivElement>(null),imageRef=useRef<Blob|null>(null),alive=useRef(true),urlRef=useRef('');
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;URL.revokeObjectURL(urlRef.current);};},[]);
 useEffect(()=>{if(url){receipt.current?.closest('.sheet')?.scrollTo({top:0});receipt.current?.focus({preventScroll:true});}},[url]);
 const position=world?.getPosition()||WORLD_SPAWN,spot=photoSpotAt(position);
 async function take(){
  if(!world||!spot||busy)return;setBusy(true);setError('');
  try{
   const framing=photoFrame(spot.id,position);
   const frame=await world.snapshot(framing,name);if(!alive.current)return;
   const scale=Math.min(1,1200/frame.width),width=Math.round(frame.width*scale),height=Math.round(frame.height*scale),footer=Math.max(112,Math.round(width*.2));
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height+footer;const c=canvas.getContext('2d')!;
   c.drawImage(frame,0,0,width,height);c.fillStyle='#fbf3e3';c.fillRect(0,height,width,footer);c.fillStyle='#31564e';c.font=`600 ${Math.max(18,width*.043)}px ${PARK_FONT}`;c.fillText('九吨圣诞游园会',width*.055,height+footer*.31);
   c.font=`500 ${Math.max(14,width*.031)}px ${PARK_FONT}`;c.fillStyle='#596a60';
   const line=`${name} · ${spot.title}`;let shown=line;while(c.measureText(shown).width>width*.88&&shown.length>1)shown=shown.slice(0,-2)+'…';c.fillText(shown,width*.055,height+footer*.59);
   c.font=`400 ${Math.max(12,width*.025)}px ${PARK_FONT}`;c.fillStyle='#827c68';c.fillText(new Date().toLocaleDateString('zh-CN')+'   冬日游园纪念',width*.055,height+footer*.83);
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('照片生成失败')),'image/png'));
   if(!alive.current)return;imageRef.current=blob;URL.revokeObjectURL(urlRef.current);urlRef.current=URL.createObjectURL(blob);setUrl(urlRef.current);
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'这次没有拍好，请重试。');}finally{if(alive.current)setBusy(false);}
 }
 async function share(){if(!imageRef.current)return;const file=new File([imageRef.current],'九吨游园纪念.png',{type:'image/png'});try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'九吨圣诞游园会'});return;}setError('此浏览器未提供图片分享，可保存图片或长按下方照片。');}catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setError('可以保存图片后再分享给朋友。');}}
 if(url)return <div className="photo-keepsake photo-receipt" ref={receipt} tabIndex={-1} aria-label="照片已生成">
  <img className="keepsake-preview" src={url} alt={`${name}的九吨游园纪念照，可长按保存`}/>
  <div className="photo-actions">
   <a className="secondary-button" href={url} download="九吨游园纪念.png"><Download size={17}/>保存照片</a>
   <button className="secondary-button" onClick={()=>void share()}><Share2 size={17}/>分享</button>
  </div>
  <button className="text-button photo-again" onClick={()=>{URL.revokeObjectURL(urlRef.current);urlRef.current='';imageRef.current=null;setUrl('');setError('');}}>返回选择机位</button>
  {error&&<p role="status" className="photo-message">{error}</p>}
  <p className="sheet-footnote">手机也可长按照片保存。照片仅在当前设备生成。</p>
 </div>;
 return <div className="photo-keepsake">
  <div className="photo-studio-heading"><Camera size={25}/><span>游园照相馆<small>四处机位 · 自动取景</small></span></div>
  <p>每个景点都有一块合影区，走进区域即可拍照。附近伙伴会一起入镜，照片会隐藏小镇居民和界面按钮。</p>
  <div className="photo-spots">{PHOTO_SPOTS.map((p,i)=>{const Icon=PHOTO_SPOT_ICONS[i];return <button type="button" key={p.id} onClick={()=>onVisit(p)} className={spot?.id===p.id?'is-here':''}><span className="photo-spot-number">合影区 0{i+1}</span><Icon size={29}/><strong>{p.title}</strong><small>{spot?.id===p.id?'已进入合影区':'自动带路'}</small></button>;})}</div>
  <button className="primary-button" disabled={!spot||!world||busy} onClick={()=>void take()}><Camera size={19}/>{busy?'正在冲印…':spot?`在${spot.title}拍照`:'请先走到一个拍照点'}</button>
  {error&&<p role="status" className="photo-message">{error}</p>}
 </div>;
}
