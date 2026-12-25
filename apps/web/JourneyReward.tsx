import { ArrowRight, Check, Frown, Compass, Puzzle, RotateCw, Sparkles } from 'lucide-react';
import { PIECES, GIFT_HOUSE_TITLE, type GameInfo, type Profile } from '../../packages/protocol.ts';
import type { GameResult } from './MiniGame.tsx';
import { PuzzleFragment } from './PuzzleCollection.tsx';

export function JourneyReward({ result, profile, returnTo, next, onContinue, onNext, onReplay, onCollection, busy=false, replayError='',onRules,outing,onOuting }: {
  result: GameResult; profile: Profile; returnTo: GameInfo | null; next: GameInfo | null;
  onContinue(): void; onNext(): void; onReplay(): void; onCollection():void;
  busy?:boolean;replayError?:string;onRules?():void;outing?:import('./journey.ts').OutingStop|null;onOuting?():void;
}) {
  const index=PIECES.findIndex(p=>p===result.piece),earned=PIECES.filter(p=>profile.pieces.includes(p)||p===result.piece),count=earned.length;
  const missed=result.drop?.kind==='none'||result.drop?.kind==='duplicate';
  const completionMessage=result.passed&&!result.drop&&!result.piece&&result.message.includes('本局没有集图资格')?'这局已通关。下次想收集拼图，可以重新开启正式挑战。':result.message;
  return <div className="round-summary">
    <div className="round-art">
      {index>=0 ? <div className={`result-fragment piece-${index}`} aria-label={`获得幸运拼图 ${result.piece}`}><PuzzleFragment index={index}/><span><Check size={14}/>已收好</span></div> : <span className={`result-seal ${missed?'result-missed':result.passed?'success':''}`}>{missed?<Frown size={43}/>:result.passed?<Sparkles size={44}/>:<RotateCw size={40}/>}</span>}
      <h2>{result.piece?'获得一块拼图':missed?'哦，可惜！':result.passed?'挑战完成':'这次还差一点'}</h2>
      <p>{result.piece ? count===4?'4块拼图已集齐，可以去合成双旦礼物了。':`已收集 ${count}/4 块，再集 ${4-count} 块就能合成礼物。` : count===4&&result.passed?'拼图已集齐，可以继续畅玩，后续不再掉落拼图。每人仅可合成一份双旦礼物。':missed?(result.drop?.kind==='duplicate'?'这次抽到了已有的拼图。':'这次轮空，没有拿到新拼图。'):completionMessage}</p>
      {result.piece && <div className="result-pieces" aria-label={`已收集 ${count} 块拼图`}>{PIECES.map((p,i)=><span key={p} className={`piece-${i} ${earned.includes(p)?'got':''} ${p===result.piece?'just-earned':''}`} aria-label={`拼图 ${p} · ${earned.includes(p)?'已收集':'未收集'}`}>{earned.includes(p)?<><PuzzleFragment index={i}/><Check className="piece-check" size={14}/></>:<Puzzle size={25}/>}</span>)}</div>}
    </div>
    <div className="round-actions">
      <div className="result-score"><span>本局成绩</span><b>{result.score}<small> / {result.target}</small></b></div>
      {result.record&&<p className={`personal-best ${result.record.isBest?'is-new':''}`}><Sparkles size={16}/>{result.record.isBest?result.record.previous===null?'首份个人纪录':'刷新个人纪录':'个人最好'}<strong>{result.record.best}</strong>{!missed&&<small>成绩不影响礼物</small>}</p>}
      <button className="primary-button" disabled={busy} onClick={onContinue}>{count===4?result.piece&&!profile.gift?'去合成我的双旦礼物':'回到游园会':returnTo?.id==='catch'?`回到${GIFT_HOUSE_TITLE}`:'回到游园会'}<ArrowRight size={18}/></button>
      {result.piece&&next&&count<4&&<button className="next-game-button" disabled={busy} data-game={next.id} onClick={onNext}><Compass size={17}/><span>去下一站 · {next.title}<small>通关随机掉落拼图碎片</small></span><ArrowRight size={16}/></button>}
      {outing&&onOuting&&<button className="next-game-button" disabled={busy} onClick={onOuting}><Compass size={17}/><span>{outing.title}<small>{outing.detail}</small></span><ArrowRight size={16}/></button>}
      {returnTo&&<div className="result-replay-actions"><button className="text-button" disabled={busy} onClick={onReplay}>{busy?'正在准备下一局…':result.passed?'再玩一局':'再挑战一次'}</button>{onRules&&!missed&&<button className="text-button" disabled={busy} onClick={onRules}>查看玩法</button>}</div>}
      {replayError&&<p className="error-text" role="alert">{replayError}</p>}
      {count===4&&!result.piece&&<button className="text-button" disabled={busy} onClick={onCollection}>{profile.gift?'查看礼物和兑奖码':'去合成我的双旦礼物'}</button>}
    </div>
  </div>;
}
