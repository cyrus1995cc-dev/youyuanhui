import {AudioButtons} from './ParkMusic.tsx';
import { useEffect, useRef, useState } from 'react';
import { Clock3, Puzzle, X } from 'lucide-react';
import { gameInfo, type Action, type Challenge } from '../../packages/protocol.ts';
import {SNOW_FLIGHT,SNOW_THROW_INTERVAL,snowState} from '../../packages/snow.ts';
import {snowFeedbackTime} from './minigames/snow-motion.ts';
import { evaluate,snowTargets } from '../../packages/rules.ts';
import { finishChallenge } from './api.ts';
import { GiftCatch } from './GiftCatch.tsx';
import {ChallengeReady,ChallengeNotice} from './minigames/ChallengeOverlay.tsx';
import { Memory } from './minigames/Memory.tsx';
import { Spot } from './minigames/Spot.tsx';
import { Jumper } from './minigames/Jumper.tsx';
import {playGameSound} from './park-sound.ts';
import { Snow } from './minigames/Snow.tsx';
import { Runner } from './minigames/Runner.tsx';
import { gameAssetUrls, loadGameImage, type BoardProps } from './minigames/shared.ts';
import {useChallengeRecovery,type ChallengePhase} from './use-challenge-recovery.ts';

export type GameResult = Awaited<ReturnType<typeof finishChallenge>>;
type Phase = ChallengePhase;
const THEMES = {
  memory: { place: '栗栗的节日收藏室', cue: '翻开两张牌，找出相同的图案', goal: '配成', unit: '对' },
  spot: { place: '望望的观察小屋', cue: '每张找出 5 处不同，完成 3 张图', goal: '找齐', unit: '处' },
  runner: { place: '双旦巡游 · 城堡专线', cue: '跳过礼物箱，下蹲过花环门，换道躲开道具车', goal: '跑完', unit: '米' },
  pack: { place: '蹦蹦的雪地训练场', cue: '滑行穿过拱门，跳过倒木和雪坑', goal: '跑完', unit: '米' },
  snow: { place: '团团的雪球靶场', cue: '点雪人，瞄准金铃，避开礼盒', goal: '拿到', unit: '分' },
} as const;

export function MiniGame(props: { challenge: Challenge; onClose(): void; onResult(result: GameResult): void }) {
  return props.challenge.game === 'catch' ? <GiftCatch {...props}/> : <StandardMiniGame {...props}/>;
}
function StandardMiniGame({ challenge, onClose, onResult }: { challenge: Challenge; onClose(): void; onResult(result: GameResult): void }) {
  const game = challenge.game as keyof typeof THEMES, info = gameInfo(game), theme = THEMES[game];
  const actions = useRef<Action[]>([]), begun = useRef(0), elapsed = useRef(0), stopped = useRef(true);
  const phaseRef = useRef<Phase>('loading'), disposed = useRef(false), finishTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const assetsReady=useRef(false),boardReady=useRef(!['runner','pack','snow'].includes(game));
  const callbacks = useRef({ onClose, onResult }); callbacks.current = { onClose, onResult };
  const [phase, setPhase] = useState<Phase>('loading'), [count, setCount] = useState(3), [time, setTime] = useState(0), [score, setScore] = useState(0), [error, setError] = useState('');
  const transition = (next: Phase) => { phaseRef.current = next; stopped.current = next !== 'playing'; setPhase(next); };
  const seen=useRef(false);try{seen.current=localStorage.getItem(`carnival-played:${game}`)==='1';}catch{}
  const recovery=useChallengeRecovery({challenge,phase:phaseRef,elapsed,begun,transition,resetCount:()=>setCount(3),canStart:()=>assetsReady.current&&boardReady.current,
    freeze(time){clearTimeout(finishTimer.current);finishTimer.current=undefined;elapsed.current=time;setTime(time);
      if(game==='pack'){const last=actions.current.findLast(a=>a.type==='jump'||a.type==='release');if(last?.type==='jump')actions.current.push({t:Math.max(last.t,Math.round(time)),type:'release'});}},
    onRun(){try{localStorage.setItem(`carnival-played:${game}`,'1');}catch{}}});
  const begin=recovery.begin;
  const finishRef = useRef<() => void>(() => {});
  finishRef.current = () => {
    if (!['playing', 'error'].includes(phaseRef.current)) return;
    clearTimeout(finishTimer.current); transition('settling'); setError('');
    void finishChallenge(challenge.id, actions.current).then(result => { if (!disposed.current) {playGameSound(game,result.passed?'success':'hurt',true);callbacks.current.onResult(result);} }).catch(e => { if (!disposed.current) { setError(e instanceof Error ? e.message : '结算未完成，请重试'); transition('error'); } });
  };
  useEffect(() => {
    disposed.current = false;
    const loadingTimer=setTimeout(()=>{if(!disposed.current&&phaseRef.current==='loading'){setError('摊位准备时间较长，请检查网络后重新挑战。');transition('error');}},25000);
    void Promise.all(gameAssetUrls(game,challenge.seed).map(loadGameImage)).then(() => { assetsReady.current=true;if (!disposed.current && phaseRef.current === 'loading'&&boardReady.current&&!document.hidden) transition('countdown'); }).catch(() => { if (!disposed.current) { setError('摊位素材还没加载好，请返回后重试。'); transition('error'); } });
    return () => { disposed.current = true; clearTimeout(loadingTimer);clearTimeout(finishTimer.current); };
  }, [challenge.id]);
  useEffect(() => {
    if (!['countdown','resume-countdown'].includes(phase)) return;
    const timers = [setTimeout(() => setCount(2), 1000), setTimeout(() => setCount(1), 2000), setTimeout(begin, 3000)];
    return () => timers.forEach(clearTimeout);
  }, [phase]);
  useEffect(()=>{if(['countdown','resume-countdown'].includes(phase))playGameSound(game,'count');},[phase,count,game]);
  useEffect(() => {
    if (phase !== 'playing') return;
    let frame = 0, lastUI = -100;
    const tick = () => {
      if (stopped.current) return;
      elapsed.current = Math.min(performance.now() - begun.current, info.duration * 1000);
      // Refresh on impact, even between the usual 70 ms HUD updates. Inputs
      // and the final submission keep their original, undelayed timestamps.
      const impactAt = game === 'snow' ? (actions.current.at(-1)?.t ?? -Infinity) + SNOW_FLIGHT : -Infinity;
      const impact = lastUI < impactAt && elapsed.current >= impactAt;
      if (impact || elapsed.current - lastUI > 70 || elapsed.current === info.duration * 1000) {
        setTime(elapsed.current);
        lastUI = elapsed.current;
        if (game === 'snow') {
          const visibleTime = snowFeedbackTime(elapsed.current, info.duration);
          setScore(snowState(challenge.seed, actions.current, visibleTime).score);
        } else {
          const result = evaluate(game, challenge.seed, actions.current, elapsed.current);
          setScore(result.score);
          if (['runner','pack'].includes(game) && result.lives === 0) { finishRef.current(); return; }
          if(['memory','spot'].includes(game)&&result.passed&&!finishTimer.current)finishTimer.current=setTimeout(()=>{finishTimer.current=undefined;finishRef.current();},650);
        }
      }
      if (elapsed.current >= info.duration * 1000) finishRef.current(); else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [phase]);
  const record = (type: string, value?: number) => {
    if (phaseRef.current !== 'playing' || stopped.current) return false;
    const t = Math.min(Math.round(performance.now() - begun.current), info.duration * 1000);
    if (game === 'snow' && type === 'snow' && value !== undefined) { const item=snowTargets(challenge.seed)[value]; if(!item||t<item.born||t>=item.born+item.duration)return false; }
    if(game==='snow'){const previous=actions.current.findLast(a=>a.type==='snow'||a.type==='snow-miss');if(previous&&t-previous.t<SNOW_THROW_INTERVAL)return false;}
    elapsed.current = t; actions.current.push({ t, type, value });
    if (game === 'snow') return true;
    const result = evaluate(game, challenge.seed, actions.current, t); setScore(result.score);
    if (['memory', 'spot'].includes(game) && result.passed) { clearTimeout(finishTimer.current); finishTimer.current = setTimeout(() => finishRef.current(), Math.max(650, 1900 - t)); }
    return true;
  };
  const leave = () => { if (phaseRef.current === 'settling') return; if (phaseRef.current !== 'playing' || window.confirm('要先回游园会吗？本次挑战不会发放拼图。')) { clearTimeout(finishTimer.current); stopped.current = true; callbacks.current.onClose(); } };
  const board: BoardProps = { challenge, active: phase === 'playing', time, clock: elapsed, begun, actions, stopped, record,
    onReady(){boardReady.current=true;if(assetsReady.current&&phaseRef.current==='loading'&&!document.hidden)transition('countdown');},
    onUnavailable(message){clearTimeout(finishTimer.current);setError(message);transition('interrupted');},
  };
  const Board = { memory: Memory, spot: Spot, runner: Runner, pack: Jumper, snow: Snow }[game];
  return <section className={`minigame standard-game polished-game game-${game}`} aria-label={info.title} data-phase={phase} data-elapsed={Math.round(time)}>
    <header className="game-header"><button className="icon-button" onClick={leave} aria-label="退出挑战"><X size={21}/></button><span><span className="stall-name">{theme.place}</span><span className="compact-title">{info.title}</span></span><AudioButtons game/><span className={`timer ${info.duration - time / 1000 <= 10 ? 'is-urgent' : ''}`}><Clock3 size={14}/>{Math.max(0, Math.ceil(info.duration - time / 1000))}<small>秒</small></span></header>
    <div className="game-heading"><h1>{info.title}</h1></div>
    <div className="game-score"><span>本局进度 <b>{score}</b><small> / {info.target} {theme.unit}</small></span><span><Puzzle size={12}/>{challenge.eligible ? '通关随机掉落拼图碎片' : challenge.practice ? '自由练习' : '趣味挑战'}</span></div>
    <div className="game-progress" role="progressbar" aria-label="本局进度" aria-valuemin={0} aria-valuenow={Math.max(0,Math.min(info.target,score))} aria-valuemax={info.target}><i style={{ width: Math.min(100, score / info.target * 100) + '%' }}/></div>
    <div className="game-stage"><Board {...board}/>
      <ChallengeReady phase={phase} count={count} cue={theme.cue} goal={`${info.duration} 秒内${theme.goal} ${info.target} ${theme.unit}`} skip={seen.current?begin:undefined}/>
    </div>
    <p className="game-footnote">
      {game === 'snow' ? info.instruction.replace(/ (?=[+−])/g, '\u00a0') : info.instruction}
    </p>
    <ChallengeNotice phase={phase} recovery={recovery} error={error} onClose={onClose}
      retry={begun.current>0?()=>finishRef.current():undefined}/>
  </section>;
}
