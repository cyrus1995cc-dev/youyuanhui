import {useCallback,useEffect,useId,useMemo,useState} from 'react';
import {BookOpen,Camera,Castle,Check,ChevronDown,ChevronRight,Coffee,Compass,Gift,Snowflake,TrainFront,TreePine,Trophy} from 'lucide-react';
import {GAMES,type GameInfo,type Profile} from '../../packages/protocol.ts';
import {gameRulesVersion} from '../../packages/rules.ts';
import {residentArt} from './resident-roster.ts';
import {DISCOVERIES,PASSPORT_RESIDENTS,knownResidents,parsePassport,passportKey,type PassportMemory} from './passport.ts';
import type {ResidentMemory} from './resident-story.ts';
import {KeepsakeStamp} from './KeepsakeStamp.tsx';
import {CostumeWardrobe} from './CostumeWardrobe.tsx';
import {allStallsCompleted} from './journey.ts';
import {GAME_STAMPS} from './game-stamps.tsx';
export const RECORD_TITLES=['接礼物好手','小镇观察家','记忆收藏家','雪夜领航员','雪地飞奔','雪球神投手'];
const DISCOVERY_ICONS:Record<string,typeof Gift>={gift:Gift,'snow-entry':Snowflake,skate:Snowflake,wish:TreePine,castle:Castle,cocoa:Coffee,train:TrainFront};
export function usePassport(employee:string){
 const initial=useMemo(()=>{
   let saved:string|null=null;
   try{saved=localStorage.getItem(passportKey(employee));}catch{}
   const memory=parsePassport(saved);
   try{
     for(const [id]of PASSPORT_RESIDENTS)if(sessionStorage.getItem(`carnival-met:${employee}:${id}`)&&!memory.met.includes(id))memory.met.push(id);
   }catch{/* Keep the saved passport when only session storage is blocked. */}
   return memory;
 },[employee]);
 const [state,setState]=useState({owner:employee,memory:initial});
 const memory=state.owner===employee?state.memory:initial;
 const mark=useCallback((kind:'met'|'secrets',id:string)=>setState(previous=>{const base=previous.owner===employee?previous.memory:initial;if(base[kind].includes(id))return previous;return{owner:employee,memory:parsePassport(JSON.stringify({...base,[kind]:[...base[kind],id]}))};}),[employee,initial]);
 const meet=useCallback((id:string)=>mark('met',id),[mark]),discover=useCallback((id:string)=>mark('secrets',id),[mark]);
 useEffect(()=>{try{localStorage.setItem(passportKey(employee),JSON.stringify(memory));}catch{/* Storage denied: this visit still works. */}},[employee,memory]);
 return{memory,meet,discover};
}
export function Passport({profile,memory,story,costume=0,onCostume=()=>{},onGame,onPhoto,onSecret,onResident,onKeepsake}:{costume?:number;onCostume?(index:number):void;profile:Profile;memory:PassportMemory;story:ResidentMemory;onGame(g:GameInfo):void;onPhoto():void;onSecret(id:string):void;onResident(id:string):void;onKeepsake?():void}){
 const met=knownResidents(memory,story),records=profile.records?.filter(r=>r.version===gameRulesVersion(r.game))||[];
 const [showAllFriends,setShowAllFriends]=useState(false),friendsId=useId();
 const friends=[...PASSPORT_RESIDENTS].sort(([a],[b])=>Number(met.includes(b))-Number(met.includes(a)));
 return <div className="passport-pages">
  <div className="passport-owner"><div className="passport-cover-brand"><img src="/assets/brand/jiudun-logo-2025.svg" alt="九吨"/><span>冬日游园纪念</span></div><BookOpen className="passport-cover-emblem" size={34}/><small className="passport-cover-kicker">NINETON · MERRY CHRISTMAS</small><strong>游园护照</strong><div className="passport-holder"><span>持有人</span><b>{profile.name}</b></div><div className="passport-cover-footer"><span>圣诞快乐 · 元旦快乐</span><span>2026 / 27</span></div></div>
  <CostumeWardrobe selected={costume} onChange={onCostume}/>
  <div className="passport-summary"><span><b>{profile.completed.length}/6</b>摊位通关章</span><span><b>{met.length}/{PASSPORT_RESIDENTS.length}</b>认识的居民</span><span><b>{memory.secrets.length}/{DISCOVERIES.length}</b>彩蛋足迹</span></div>
  {profile.pieces.length===4&&allStallsCompleted(profile)&&onKeepsake&&<button type="button" className="passport-souvenir" onClick={onKeepsake}><BookOpen size={24}/><span><strong>查看游园纪念</strong><small>你的名字、六枚印章和沿途足迹</small></span><ChevronRight size={17}/></button>}
  <section className="passport-chapter"><h3><span className="chapter-number">01</span>摊位印记<small>正式通关后盖章</small></h3>
  <div className="passport-stamps">{GAMES.map((g,i)=>{const done=profile.completed.includes(g.id),record=records.find(r=>r.game===g.id);return <button type="button" key={g.id} onClick={()=>onGame(g)} className={done?'is-stamped':''} aria-label={`${g.short}，${done?'已通关':'还未通关'}`}><KeepsakeStamp {...GAME_STAMPS[g.id]} title={g.tag} earned={done} index={i}/><strong>{g.short}</strong><small>{record?`最好 ${record.score} · ${record.rounds} 局`:done?'已盖章 · 再挑战':'待盖章 · 前往挑战'}</small><span className="passport-title-ribbon" aria-hidden={!record||record.passed===0}>{record&&record.passed>0&&<><Trophy size={11}/>{RECORD_TITLES[i]}</>}</span><ChevronRight className="stamp-go" size={13}/></button>;})}</div>
  <p className="passport-record-note"><Trophy size={14}/>个人纪录按当前玩法统计；练习局不计入，纪念称号不影响礼物。</p>
  </section>
  <section className="passport-chapter"><h3><span className="chapter-number">02</span>小镇朋友<small>聊过之后留下名字</small></h3><p className="passport-chapter-intro">点名字，自动带路去找这位朋友。</p>
  <div className="passport-residents" id={friendsId}>{(showAllFriends?friends:friends.slice(0,6)).map(([id,p])=>{const known=met.includes(id);return <button type="button" key={id} className={known?'is-known':''} onClick={()=>onResident(id)} aria-label={`去找${p.name}`}><div className="passport-friend-avatar" aria-hidden="true"><img loading="lazy" src={residentArt(id)?.portrait} alt=""/></div><div><span>{p.name}<i>{known?'已相识':'待相识'}</i></span><small>{known?p.role:'还没打过招呼'}</small></div><ChevronRight size={13}/></button>;})}</div>
  <button type="button" className="passport-friends-toggle" aria-expanded={showAllFriends} aria-controls={friendsId} onClick={()=>setShowAllFriends(!showAllFriends)}>{showAllFriends?'收起朋友名册':`展开全部 ${PASSPORT_RESIDENTS.length} 位朋友`}<ChevronDown size={15}/></button>
  </section>
  <section className="passport-chapter"><h3><span className="chapter-number">03</span>隐藏惊喜<small>七处地点＋火车彩蛋</small></h3>
  <div className="passport-discoveries">{DISCOVERIES.map((p,i)=>{const Icon=DISCOVERY_ICONS[p.id]||Compass,found=memory.secrets.includes(p.id);return <button type="button" key={p.id} onClick={()=>onSecret(p.id)} className={found?'is-discovered':''}><i className={found?'is-found':''}><Icon size={20}/></i><span><small>足迹 {String(i+1).padStart(2,'0')}</small>{p.title}</span><b>{found?<><Check size={12}/>已发现</>:'去看看'}</b><ChevronRight size={15}/></button>;})}</div>
  </section>
  <button type="button" className="passport-photo" onClick={onPhoto}><span className="passport-photo-icon"><Camera size={25}/></span><span><strong>拍一张游园纪念照</strong><small>四处机位，可与伙伴合影</small></span><ChevronRight size={17}/></button>
  <p className="sheet-footnote">护照与照片只是游园纪念，不增加拼图或实物奖励。<br/>朋友与彩蛋记录保存在当前浏览器，更换设备或清除浏览器数据后可能无法保留。</p>
 </div>;
}
