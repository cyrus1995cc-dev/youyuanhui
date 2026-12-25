import { ArrowRight, Check, Clock3, Compass, Puzzle } from 'lucide-react';
import { PIECES, type GameInfo, type Profile } from '../../packages/protocol.ts';
import type {OutingStop} from './journey.ts';
import './tour-experience.css';

export function ChallengeBrief({game}:{game:GameInfo}) {
  const goal={catch:`获得 ${game.target} 分`,memory:`找齐 ${game.target} 对图案`,spot:`完成 3 张图，每张找齐 5 处不同`,runner:`坚持 ${game.duration} 秒，保留至少 1 颗心`,pack:`坚持 ${game.duration} 秒，保留至少 1 颗心`,snow:`得分达到 ${game.target} 分`}[game.id];
  return <div className="challenge-brief" aria-label="挑战玩法与达标条件"><div><span><Clock3 size={14}/>{game.duration} 秒</span><strong>{goal}</strong></div></div>;
}

export function TourGuideProgress({profile,next,onNext,outing,onOuting}:{profile:Profile;next:GameInfo|null;onNext():void;outing?:OutingStop|null;onOuting?():void}) {
  const complete=profile.pieces.length===4;
  if(complete&&profile.gift&&outing)return <div className="guide-progress post-gift-progress"><div className="guide-progress-copy"><strong>通关章 {profile.completed.length}/6</strong><small>礼物已合成</small></div><button className="guide-next" onClick={onOuting}><Compass size={18}/><span>{outing.kind==='game'?'去体验另一站':outing.kind==='secret'?'顺路看看小惊喜':'留下游园纪念'}<small>{outing.kind==='game'?outing.game.npc:outing.title}</small></span><ArrowRight size={15}/></button></div>;
  return <div className="guide-progress"><div className="guide-progress-copy"><strong>拼图 {profile.pieces.length}/4</strong><div aria-label={`已收集 ${profile.pieces.length} 块拼图`}>{PIECES.map(p=><i key={p} className={profile.pieces.includes(p)?'is-earned':''}>{profile.pieces.includes(p)?<Check size={12}/>:<Puzzle size={12}/>}</i>)}</div></div><button onClick={onNext} className="guide-next">{complete?<Puzzle size={18}/>:<Compass size={18}/>}<span>{complete?profile.gift?'查看我的礼物':'去合成礼物':'带我去下一站'}<small>{next?.title||'我的拼图与礼物'}</small></span><ArrowRight size={15}/></button></div>;
}
