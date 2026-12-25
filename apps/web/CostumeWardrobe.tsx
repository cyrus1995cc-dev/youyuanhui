import {Check,Shirt} from 'lucide-react';
import {COSTUMES,costumeAsset} from './costumes.ts';
import './costumes.css';

export function CostumeWardrobe({selected,onChange}:{selected:number;onChange(index:number):void}){
 return <section className="costume-wardrobe" aria-label="我的圣诞套装"><div className="costume-wardrobe-heading"><Shirt size={18}/><div><h3>今天穿哪一套？</h3><p>换上喜欢的套装，继续逛小镇</p></div></div><div className="costume-choices">{COSTUMES.map((c,i)=><button type="button" key={c.id} aria-pressed={selected===i} aria-label={`换上${c.name}`} className={selected===i?'is-selected':''} onClick={()=>onChange(i)}><span className="costume-preview"><img src={costumeAsset(i,'portrait')} alt="" loading="lazy"/>{selected===i&&<i><Check size={12}/></i>}</span><strong>{c.name}</strong><small>{c.detail}</small></button>)}</div><p className="costume-save-note" role="status">已穿上{COSTUMES[selected].name} · 此浏览器会记住你的选择</p></section>;
}
