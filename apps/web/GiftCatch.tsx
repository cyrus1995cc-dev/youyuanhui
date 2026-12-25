import {AudioButtons} from './ParkMusic.tsx';
import {onViewportChange} from './viewport.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Clock3, Gift, MoveHorizontal, Puzzle, Sparkles, X } from 'lucide-react';
import {playGameSound} from './park-sound.ts';
import {typingTarget} from './park-input.ts';
import { type Action, type Challenge } from '../../packages/protocol.ts';
import { giftSchedule, type FallingItem } from '../../packages/rules.ts';
import { finishChallenge } from './api.ts';
import type { GameResult } from './MiniGame.tsx';
import { GameControlButton } from './GameControlButton.tsx';
import {activeCostumeAsset} from './costumes.ts';
import {frameBlend} from '../../packages/render-timing.ts';
import {catchProgress} from './catch-progress.ts';
import {decodeImage} from './image-loading.ts';
import {useChallengeRecovery,type ChallengePhase} from './use-challenge-recovery.ts';
import {ChallengeReady,ChallengeNotice} from './minigames/ChallengeOverlay.tsx';
import {GAME_ENVIRONMENTS} from './minigames/shared.ts';
import './minigames/catch.css';

type Phase = ChallengePhase;
type Sprite = HTMLImageElement | HTMLCanvasElement;
type Feedback = { gift: FallingItem; born: number; scoreX: number; offset: number };
const ASSETS = { stage: GAME_ENVIRONMENTS.catch, red: '/assets/park-v9/gift-red.webp', gold: '/assets/park-v9/gift-gold.webp', bad: '/assets/park-v9/gift-bad.webp', basket: '/assets/park-v9/basket.webp' };
const GIFT_SIZE = 40;
const LANDING_Y = 369;
const BASKET_Y = 374;
const LANDING_MS = 420;

// Cache a thin contrasting edge at 2x. The original bow, shading and the
// charcoal cross on a bad gift stay legible over both the wall and the player.
function prepareGift(image: HTMLImageElement, bad: boolean): Sprite {
  const tile = document.createElement('canvas');
  tile.width = tile.height = GIFT_SIZE * 2;
  const paint = tile.getContext('2d');
  if (!paint) return image;
  const width = tile.width - 8;
  const height = width * image.naturalHeight / image.naturalWidth;
  const top = (tile.height - height) / 2;
  for (const [dx, dy] of [[-2,0],[2,0],[0,-2],[0,2]]) {
    paint.drawImage(image, 4 + dx, top + dy, width, height);
  }
  paint.globalCompositeOperation = 'source-in';
  paint.fillStyle = bad ? '#d4daed' : '#ffe5ab';
  paint.fillRect(0, 0, tile.width, tile.height);
  paint.globalCompositeOperation = 'source-over';
  paint.drawImage(image, 4, top, width, height);
  return tile;
}

function drawGift(ctx: CanvasRenderingContext2D, sprites: Record<string, Sprite>, gift: FallingItem,
    x: number, y: number, tilt: number, size = GIFT_SIZE) {
  const art = gift.bad ? 'bad' : gift.id % 2 ? 'red' : 'gold';
  const image = sprites[art];
  if (!image) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.drawImage(image, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function drawLanding(ctx: CanvasRenderingContext2D, sprites: Record<string, Sprite>, {gift,offset}: Pick<Feedback,'gift'|'offset'>,
    age: number, basketX: number, basketY: number, reduced: boolean) {
  const u = age / LANDING_MS;
  const good = !gift.bad;
  ctx.save();
  ctx.translate(basketX, basketY);
  // The front edge of the existing 66px wicker basket is a half ellipse.
  // Mask the box as it drops behind that edge, keeping the back rim beneath it.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-360, -35);
  ctx.lineTo(360, -35);
  ctx.lineTo(360, 11);
  ctx.ellipse(0, 11, 21, 7, 0, 0, Math.PI);
  ctx.lineTo(-360, 11);
  ctx.closePath();
  ctx.clip();
  if (reduced) {
    ctx.globalAlpha = 1 - u;
    drawGift(ctx, sprites, gift, 0, 4, 0, 34);
  } else {
    const approach = Math.max(0, 1 - age / 235) ** 3;
    const tilt = Math.sin(gift.fall / 420 + gift.id) * .09 * approach;
    drawGift(ctx, sprites, gift, offset * approach, LANDING_Y - BASKET_Y + 39 * u, tilt, GIFT_SIZE - 14 * u);
  }
  ctx.restore();

  const glow = ctx.createRadialGradient(0, 10, 3, 0, 10, 35);
  glow.addColorStop(0, good ? '#ffe397' : '#ff746c');
  glow.addColorStop(1, good ? '#ffc15b00' : '#f6525200');
  ctx.globalAlpha = .38 * (1 - u);
  ctx.fillStyle = glow;
  ctx.fillRect(-35, -25, 70, 70);
  ctx.globalAlpha = 1 - u;
  ctx.strokeStyle = good ? '#fff2b6' : '#ff948e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 11, 21, 7, 0, 0, Math.PI);
  ctx.stroke();
  if (!reduced && good) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff5cb';
    for (const side of [-1, 1]) {
      const x = side * (22 + 18 * u), y = 9 - 26 * u;
      const r = 5 * Math.sin(Math.PI * u);
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.5);
      ctx.lineTo(x + r * .3, y - r * .3);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x + r * .3, y + r * .3);
      ctx.lineTo(x, y + r * 1.5);
      ctx.lineTo(x - r * .3, y + r * .3);
      ctx.lineTo(x - r, y);
      ctx.lineTo(x - r * .3, y - r * .3);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Presentation consumes the same seeded schedule and replay rules as the server.
// World sprites and game artwork are separate layers, never a baked gameplay image.
export function GiftCatch({ challenge, onClose, onResult }: { challenge: Challenge; onClose(): void; onResult(value: GameResult): void }) {
  const canvas = useRef<HTMLCanvasElement>(null), images = useRef<Record<string, Sprite>>({});
  const phaseRef = useRef<Phase>('loading'), begun = useRef(0), elapsed = useRef(0), player = useRef(180);
  const actions = useRef<Action[]>([]), feedback = useRef<Feedback | null>(null);
  const combo = useRef(0), disposed = useRef(false);
  const callbacks = useRef({ onClose, onResult }); callbacks.current = { onClose, onResult };
  const [phase, setPhase] = useState<Phase>('loading'), [count, setCount] = useState(3), [time, setTime] = useState(0);
  const [score, setScore] = useState(0), [streak, setStreak] = useState(0), [error, setError] = useState('');
  const reaction=useRef({at:-10000,kind:'good'}),visualX=useRef(180);
  const [seen] = useState(()=>{try{return localStorage.getItem('carnival-played:catch')==='1';}catch{return false;}});
  const schedule = useMemo(()=>giftSchedule(challenge.seed),[challenge.seed]);
  const progress = useMemo(()=>catchProgress(schedule),[schedule]);
  const [reduced] = useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [pixelScale] = useState(()=>matchMedia('(any-pointer: coarse)').matches?1.5:2);
  const [renderIssue,setRenderIssue] = useState(''), [renderReady,setRenderReady] = useState(false);
  const drawingReady = useRef(false), lastFrame = useRef(0);
  const pointer = useRef<number | null>(null), lastMove = useRef(0);
  const pauseForDrawing = useRef<(text:string)=>void>(()=>{});
  const playTime = (now=performance.now())=>Math.max(elapsed.current,Math.min(35000,now-begun.current));
  const releasePointer = () => {
    const id=pointer.current;pointer.current=null;
    try{if(id!==null&&canvas.current?.hasPointerCapture(id))canvas.current.releasePointerCapture(id);}catch{}
  };
  const transition = (value: Phase) => { phaseRef.current = value; setPhase(value); };
  const recovery=useChallengeRecovery({challenge,phase:phaseRef,elapsed,begun,transition,resetCount:()=>setCount(3),canStart:()=>drawingReady.current&&Object.keys(images.current).length===6,
    freeze(time){elapsed.current=time;setTime(time);releasePointer();},onRun(){lastFrame.current=performance.now();try{localStorage.setItem('carnival-played:catch','1');}catch{}}});
  pauseForDrawing.current=text=>{
    setRenderIssue(text);
    recovery.pause();
  };
  const begin=()=>{if(drawingReady.current)recovery.begin();};
  const submit = useRef<() => void>(() => {});
  submit.current = () => {
    if (phaseRef.current === 'settling') return;
    transition('settling');
    void finishChallenge(challenge.id, actions.current).then(value => { if (!disposed.current) {playGameSound('catch',value.passed?'success':'hurt',true);callbacks.current.onResult(value);} }).catch(e => { if (!disposed.current) { setError(e instanceof Error ? e.message : '结算暂未完成'); transition('error'); } });
  };
  useEffect(() => {
    disposed.current = false;
    void Promise.all(Object.entries({...ASSETS,mascot:activeCostumeAsset('portrait')}).map(async ([key, src]) => {
      const im = await decodeImage(src);
      if (disposed.current) return;
      images.current[key] = ['red','gold','bad'].includes(key) ? prepareGift(im, key === 'bad') : im;
    })).catch(() => { if (!disposed.current) { setError('礼物屋还没准备好，请返回后重新进入。'); transition('error'); } });
    return () => { disposed.current = true; };
  }, [challenge.id]);
  useEffect(() => {
    if (!['countdown','resume-countdown'].includes(phase)) return;
    const timers = [setTimeout(() => setCount(2), 1000), setTimeout(() => setCount(1), 2000), setTimeout(begin, 3000)];
    return () => timers.forEach(clearTimeout);
  }, [phase]);
  useEffect(()=>{if(['countdown','resume-countdown'].includes(phase))playGameSound('catch','count');},[phase,count]);
  const move = (value: number) => {
    if (phaseRef.current !== 'playing') return;
    const now = playTime();
    if (!Number.isFinite(value)||now>=35000) return;
    const x = Math.round(Math.max(25, Math.min(335, value)));
    if(x===player.current)return;
    player.current=x;
    const t=Math.floor(now),last=actions.current.at(-1);
    if(last?.t===t)last.value=x;
    else actions.current.push({ t, type: 'move', value: x });
  };
  const moveRef = useRef(move); moveRef.current = move;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {const left=e.code==='ArrowLeft'||e.code==='KeyA',right=e.code==='ArrowRight'||e.code==='KeyD';if((left||right)&&phaseRef.current==='playing'&&!e.isComposing&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!typingTarget(e.target)){e.preventDefault();moveRef.current(player.current+(left?-30:30));}};
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let frame = 0, lastUI = -100, lastDraw = 0, lastProbe=-Infinity;
    let ctx:CanvasRenderingContext2D|null=null, contextLost=false, paintedPhase:Phase|null=null, paintedAssets=0;
    const stalled=()=>{if(phaseRef.current==='playing'&&!document.hidden&&performance.now()-lastFrame.current>1200){
      pauseForDrawing.current('画面刚才卡住了，准备好后可以继续本局。');return true;
    }return false;};
    const lose=()=>{contextLost=true;ctx=null;drawingReady.current=false;setRenderReady(false);pauseForDrawing.current('画面暂时中断，恢复后可以继续本局。');};
    const restore=()=>{contextLost=false;ctx=null;lastProbe=-Infinity;paintedPhase=null;};
    c.addEventListener('contextlost',lose);c.addEventListener('contextrestored',restore);
    const watchdog=setInterval(stalled,300);
    const draw = () => {
      // Queue first: even an unexpected draw failure must not kill the loop.
      frame = requestAnimationFrame(draw);
      if(document.hidden||contextLost)return;
      if(stalled())return;
      const now=performance.now(),current=phaseRef.current,active=current==='playing';
      if(active)lastFrame.current=now;
      const assetCount=Object.keys(images.current).length;
      if(!drawingReady.current&&now-lastProbe<250)return;
      if(!active&&drawingReady.current&&paintedPhase===current&&paintedAssets===assetCount)return;
      lastProbe=now;
      try {
      ctx??=c.getContext('2d');
      if(!ctx||ctx.isContextLost?.())throw new Error('Drawing context unavailable');
      const t = active ? playTime(now) : elapsed.current;
      const blend = frameBlend(.65, lastDraw ? now - lastDraw : 1000 / 60);
      lastDraw = now;
      visualX.current += (player.current - visualX.current) * (reduced ? 1 : blend);
      const basketX = visualX.current;
      if (active) {
        elapsed.current = t;
        const points=progress.advance(t,actions.current,(gift,hit)=>{
          if (hit) {
            playGameSound('catch',gift.bad?'hurt':'hit');
            combo.current = gift.bad ? 0 : combo.current + 1;
            if(!gift.bad&&combo.current%5===0)playGameSound('catch','combo');
            reaction.current={at:t,kind:gift.bad?'bad':'good'};
            const scoreX = basketX + (basketX < 180 ? 62 : -62);
            // Anchor the captured box to the moving basket during a quick swipe.
            feedback.current = {gift, born: t, scoreX, offset: gift.x - basketX};
          } else if (!gift.bad){combo.current = 0;playGameSound('catch','miss');reaction.current={at:t,kind:'miss'};}
        });
        if (reaction.current.at === t || t - lastUI >= 90 || t === 35000) {
          setScore(points);setTime(t);setStreak(combo.current);lastUI=t;
        }
        if (t >= 35000) submit.current();
      }
      {
        ctx.setTransform(pixelScale,0,0,pixelScale,0,0);ctx.clearRect(0,0,360,450);
        const catchAge = current === 'countdown' ? 180 : t - reaction.current.at;
        const bounce = !reduced && catchAge < 320
          ? Math.sin(catchAge / 320 * Math.PI) * (reaction.current.kind === 'good' ? 3 : -2) : 0;
        const basketY = BASKET_Y + bounce;
        ctx.fillStyle = 'rgba(38,39,46,.23)';
        ctx.beginPath();
        ctx.ellipse(basketX, 410, 31, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        const mascot = images.current.mascot;
        if (mascot) {
          const w = 96 * mascot.width / mascot.height;
          ctx.save();
          ctx.translate(basketX, 409);
          if (!reduced && catchAge < 350) ctx.rotate(Math.sin(catchAge / 65) * .025);
          ctx.drawImage(mascot, -w / 2, -96 - bounce, w, 96 + bounce);
          ctx.restore();
        }
        const basket = images.current.basket;
        if (basket) ctx.drawImage(basket, basketX - 33, basketY, 66, 66 * basket.height / basket.width);

        // Preview a successful catch under the countdown. This also warms up
        // the clip and lighting shaders before the first live target arrives.
        if (current === 'countdown') {
          const gift = schedule.find(item => !item.bad);
          if (gift) drawLanding(ctx, images.current, {gift, offset: 0}, catchAge, basketX, basketY, reduced);
        }

        const scoreDuration = reduced ? 520 : 740;
        if (feedback.current && t - feedback.current.born < scoreDuration) {
          const {gift, born, scoreX} = feedback.current;
          const age = t - born;
          if (age < LANDING_MS) drawLanding(ctx, images.current, feedback.current, age, basketX, basketY, reduced);
          const u = age / scoreDuration;
          const text = gift.bad ? '−20' : '+10';
          const y = BASKET_Y + 27 - (reduced ? 0 : 18 * (2 * u - u * u));
          ctx.save();
          ctx.globalAlpha = Math.min(1, (1 - u) * 2);
          ctx.textAlign = 'center';
          ctx.font = '700 24px "Carnival Sans", sans-serif';
          ctx.lineWidth = 4;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = '#262b38';
          ctx.fillStyle = gift.bad ? '#ffada3' : '#ffe59a';
          ctx.strokeText(text, scoreX, y);
          ctx.fillText(text, scoreX, y);
          ctx.restore();
        }
        // Live targets always pass in front of the player and score feedback.
        for (const gift of schedule) {
          const age = t - gift.born, u = age / gift.fall;
          if (age < 0 || u > 1.08 || progress.caught.has(gift.id)) continue;
          const y = 107 + u * (LANDING_Y - 107);
          const tilt = reduced ? 0 : Math.sin(age / 420 + gift.id) * .09;
          ctx.globalAlpha = u > 1 ? Math.max(0, 1 - (u - 1) / .08) : Math.min(1, age / 120);
          drawGift(ctx, images.current, gift, gift.x, y, tilt);
        }
        ctx.globalAlpha = 1;
      }
      paintedPhase=current;paintedAssets=assetCount;
      if(!drawingReady.current){drawingReady.current=true;setRenderReady(true);}
      if(current==='loading'&&assetCount===6)transition('countdown');
      }catch{
        const notify=drawingReady.current||paintedPhase===null;
        drawingReady.current=false;setRenderReady(false);paintedPhase=current;
        // A draw exception can leave an unmatched save()/transform.
        // Reset the backing store only after a failure, then try a fresh frame.
        c.width=360*pixelScale;ctx=null;
        if(notify&&['loading','countdown','resume-countdown','starting','playing'].includes(phaseRef.current))
          pauseForDrawing.current('画面暂时中断，恢复后可以继续本局。');
      }
    };
    frame=requestAnimationFrame(draw);
    return ()=>{cancelAnimationFrame(frame);clearInterval(watchdog);c.removeEventListener('contextlost',lose);c.removeEventListener('contextrestored',restore);};
  }, [challenge.id]);
  const leave = () => { if (phaseRef.current === 'settling') return; if (phaseRef.current !== 'playing' || window.confirm('要先回游园会吗？本次挑战不会发放拼图。')) callbacks.current.onClose(); };
  useEffect(() => {
    const release = releasePointer;
    const unwatch=onViewportChange(release);window.addEventListener('blur', release); return () => {unwatch();window.removeEventListener('blur', release);};
  }, []);
  const pointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); if(r.width>0)move((e.clientX - r.left) / r.width * 360); };
  return <section className="minigame gift-game" aria-label="礼物大作战" data-phase={phase} data-elapsed={Math.round(time)}>
    <header className="gift-header"><button className="gift-back icon-button" onClick={leave} aria-label="退出挑战"><X size={20}/></button><div><h1>礼物大作战</h1></div><AudioButtons game/><span className={`gift-timer ${time > 30000 ? 'urgent' : ''}`}><Clock3 size={15}/><b>{Math.max(0, Math.ceil(35 - time / 1000))}</b><small>秒</small></span></header>
    <div className="gift-scorebar"><span><Gift size={15}/>已接好运 <b>{score}</b><small>/ 180</small></span><span className={score >= 180 ? 'goal-reached' : ''}>{score >= 180 ? <><Sparkles size={13}/>已达标，继续接！</> : <><Puzzle size={13}/>{challenge.eligible ? '通关随机掉落拼图碎片' : challenge.practice ? '练习模式' : '趣味挑战'}</>}</span></div>
    <div className="gift-meter" role="progressbar" aria-label="接礼物进度" aria-valuenow={Math.min(score,180)} aria-valuemin={0} aria-valuemax={180}><i style={{transform:`scaleX(${Math.min(1,score/180)})`}}/></div>
    <div className="gift-stage action-board" style={{backgroundImage:`url("${ASSETS.stage}")`,backgroundSize:'100% 100%'}}><canvas ref={canvas} width={360*pixelScale} height={450*pixelScale} aria-label="拖动吨总和篮子接住礼物" onPointerDown={e => { if (!e.isPrimary || e.button !== 0 || pointer.current !== null || phaseRef.current !== 'playing') return; pointer.current = e.pointerId; try{e.currentTarget.setPointerCapture(e.pointerId);}catch{} lastMove.current = performance.now(); pointerMove(e); }} onPointerMove={e => { if (pointer.current !== e.pointerId || performance.now() - lastMove.current < 16) return; lastMove.current = performance.now(); pointerMove(e); }} onPointerUp={e => { if (pointer.current !== e.pointerId) return; pointerMove(e); pointer.current = null; }} onPointerCancel={e => { if (pointer.current === e.pointerId) pointer.current = null; }} onLostPointerCapture={e => { if (pointer.current === e.pointerId) pointer.current = null; }}/>
      {phase === 'playing' && streak >= 3 && <div className="gift-combo"><span>连续接住</span><b>{streak}</b></div>}
      <ChallengeReady phase={phase} count={count} cue="左右拖动吨总，避开灰色礼盒" goal="35 秒内接满 180 分" skip={seen?begin:undefined}/>
    </div>
    <ChallengeNotice gift phase={phase} recovery={recovery} error={error} onClose={onClose}
      retry={phase==='error'&&Object.keys(images.current).length===6?()=>submit.current():undefined}
      renderReady={renderReady} renderIssue={renderIssue}
      onResume={()=>{if(drawingReady.current){setRenderIssue('');recovery.resume();}}}/>
    <div className="gift-legend"><span><img src={ASSETS.red} alt=""/>好礼盒 <b>+10</b></span><i/><span><img src={ASSETS.bad} alt=""/>坏礼盒 <b>−20</b></span></div>
    <div className="gift-controls action-buttons"><GameControlButton label="向左移动" onPress={()=>move(player.current-55)} onHold={()=>move(player.current-20)}><ArrowLeft size={23}/></GameControlButton><span><MoveHorizontal size={17}/><span className="touch-instructions">拖动，或长按左右键</span><span className="pc-instructions">拖动鼠标，或按 ← / →、A / D</span></span><GameControlButton label="向右移动" onPress={()=>move(player.current+55)} onHold={()=>move(player.current+20)}><ArrowRight size={23}/></GameControlButton></div>
    <p className="gift-bottom-note">35 秒接满 180 分即可通关</p>
  </section>;
}
