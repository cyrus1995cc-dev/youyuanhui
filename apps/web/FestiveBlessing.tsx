import {Gift, Sparkles, X} from 'lucide-react';
import {useOverlayFocus} from './overlay-focus.ts';
import './leader-feedback.css';

const lines=[
 '九吨的你，圣诞快乐哟！',
 '愿你的圣诞有暖灯、有热可可，也有人一起分享。',
 '双旦快乐！愿新一年的每一步，都走向你想去的地方。',
 '拆开这盒星光，送你一个平安又温暖的圣诞。',
 '愿你把这一点圣诞好运，带给身边重要的人。',
 '双旦快乐！愿新一年多一点好消息，多一些见面。',
 '愿今晚的小惊喜，给你的圣诞留下一段好回忆。',
 '愿你平安过圣诞，开开心心迎元旦。',
];

export function nextBlessing(previous:string){
 const choices=lines.filter(line=>line!==previous);
 return choices[Math.floor(Math.random()*choices.length)];
}

export function FestiveBlessing({line,onClose}:{line:string;onClose():void}){
 const ref=useOverlayFocus<HTMLElement>(onClose);
 return <div className="blessing-overlay overlay" onPointerDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <section ref={ref} className="blessing-card" role="dialog" aria-modal="true" aria-labelledby="blessing-title">
   <button className="icon-button blessing-close" aria-label="关闭礼盒祝福" onClick={onClose}><X size={21}/></button>
   <div className="blessing-emblem" aria-hidden="true"><Sparkles size={21}/><Gift size={42}/><Sparkles size={21}/></div>
   <p>来自九吨圣诞游乐园</p>
   <h2 id="blessing-title">{line}</h2>
   <button className="primary-button" onClick={onClose}>收下祝福</button>
  </section>
 </div>;
}
