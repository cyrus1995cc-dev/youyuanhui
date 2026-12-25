import {useEffect, useRef, useState, type PointerEvent} from 'react';
import {Check, Lightbulb, ZoomIn, ZoomOut} from 'lucide-react';
import {spotRounds} from '../../../packages/rules.ts';
import {SPOT_SCENES} from '../../../packages/spot-scenes.ts';
import {playGameSound} from '../park-sound.ts';
import {onViewportChange} from '../viewport.ts';
import {spotAsset, type BoardProps} from './shared.ts';
import {useGameTasks} from './use-game-tasks.ts';
import './spot.css';

type Pan = {x: number; y: number};
type PictureProps = {
  altered?: boolean;
  found: number[];
  hint?: number;
  scene?: number;
  zoom?: number;
  pan?: Pan;
  width?: number;
};

export function SpotPicture({altered = false, found, hint = -1, scene = 0, zoom = 1, pan = {x: 0, y: 0}, width = 320}: PictureProps) {
  const item = SPOT_SCENES[scene];
  const left = (1 - 1 / zoom) / 2 - pan.x;
  const top = (1 - 1 / zoom) / 2 - pan.y;
  // Convert CSS pixels to painting units so the ticks stay legible at either zoom.
  const unit = 1200 / (width * zoom);
  function mark(i: number, isHint = false) {
    const [x, y, w, h] = item.differences[i].region;
    const x1 = Math.max(2 * unit, x - 3 * unit);
    const y1 = Math.max(2 * unit, y - 3 * unit);
    const x2 = Math.min(1200 - 2 * unit, x + w + 3 * unit);
    const y2 = Math.min(700 - 2 * unit, y + h + 3 * unit);
    const frame = {x: x1, y: y1, width: x2 - x1, height: y2 - y1, rx: 6 * unit};
    const badgeX = Math.min(1200 - 9 * unit, x2 + 2 * unit);
    const badgeY = y1 >= 9 * unit ? y1 : Math.min(y2, 700 - 9 * unit);
    return <g key={i} className={isHint ? 'spot-hint-ring' : 'spot-found-mark'} fill="none">
      <rect {...frame} pathLength={isHint ? undefined : 1} stroke="#173d34" strokeWidth={3.8 * unit}/>
      <rect {...frame} pathLength={isHint ? undefined : 1} stroke="#ffdf8d" strokeWidth={2 * unit}
        strokeDasharray={isHint ? `${5 * unit} ${3 * unit}` : undefined}/>
      {!isHint && <g transform={`translate(${badgeX} ${badgeY}) scale(${unit})`}>
        <circle r="7" fill="#205546" stroke="#ffe2a2" strokeWidth="1.4"/>
        <path d="M-3 0l2 2.3L3.5-2.5" stroke="#fff5d8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
      </g>}
    </g>;
  }
  return <svg viewBox={`${left * 1200} ${top * 700} ${1200 / zoom} ${700 / zoom}`} className="office-picture"
    data-native-painting role="img" aria-label={altered ? `${item.title}，找出五处不同` : `${item.title}，原画对照图`}>
    <image href={spotAsset(scene)} width="1200" height="700" preserveAspectRatio="none"/>
    {altered && <image href={spotAsset(scene, true)} width="1200" height="700" preserveAspectRatio="none"/>}
    {found.map(i => mark(i))}
    {hint >= 0 && mark(hint, true)}
  </svg>;
}

export function Spot({challenge, active, record, clock}: BoardProps) {
  const rounds = useRef(spotRounds(challenge.seed)).current;
  const [round, setRound] = useState(0);
  const [found, setFound] = useState<number[]>([]);
  const [hint, setHint] = useState<{index: number} | null>(null);
  const [hints, setHints] = useState(2);
  const [turning, setTurning] = useState(false);
  const [miss, setMiss] = useState<Pan | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pan>({x: 0, y: 0});
  const [width, setWidth] = useState(320);
  const reference = useRef<HTMLDivElement>(null);
  const foundIds = useRef(new Set<number>());
  const blocked = useRef(0);
  const pointer = useRef<{id: number; x: number; y: number; pan: Pan; moved: boolean} | null>(null);
  const scene = rounds[round];
  const selection = SPOT_SCENES[scene];
  const later = useGameTasks(clock, active);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    observer.observe(reference.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => onViewportChange(() => { pointer.current = null; }), []);
  useEffect(() => { if (!active) pointer.current = null; }, [active]);

  const limit = (1 - 1 / zoom) / 2;
  // A 2× view can pan one quarter of the painting in either direction.
  const bound = (n: number) => Math.max(-.25, Math.min(.25, n));
  function centerHint(index: number) {
    const [x, y, w, h] = selection.differences[index].region;
    return {x: bound(.5 - (x + w / 2) / 1200), y: bound(.5 - (y + h / 2) / 700)};
  }
  const canHint = active && hints > 0 && !turning && !hint && found.length < 5;
  function showHint() {
    if (!canHint) return;
    const i = selection.differences.findIndex((_, i) => !foundIds.current.has(i));
    const target = {index: i};
    setHint(target);
    setHints(n => n - 1);
    if (zoom > 1) setPan(centerHint(i));
    playGameSound('spot', 'flip');
    later(() => setHint(current => current === target ? null : current), 1600);
  }
  function toggleZoom() {
    pointer.current = null;
    setZoom(n => n === 1 ? 2 : 1);
    setPan(zoom === 1 && hint ? centerHint(hint.index) : {x: 0, y: 0});
    setMiss(null);
  }
  function nextPicture() {
    foundIds.current.clear();
    setFound([]);
    setRound(n => n + 1);
    playGameSound('spot', 'scene');
    setPan({x: 0, y: 0});
    setZoom(1);
    setTurning(false);
  }
  function choose(px: number, py: number, width: number, height: number) {
    if (!active || turning || clock.current < blocked.current || foundIds.current.size === 5) return;
    const x = px / width / zoom + limit - pan.x;
    const y = py / height / zoom + limit - pan.y;
    const hit = selection.differences.map(({region: [rx, ry, w, h]}, i) => {
      const dx = Math.max(rx / 1200 - x, 0, x - (rx + w) / 1200) * width * zoom;
      const dy = Math.max(ry / 700 - y, 0, y - (ry + h) / 700) * height * zoom;
      return {i, distance: Math.hypot(dx, dy)};
    }).sort((a, b) => a.distance - b.distance)[0];

    if (hit.distance > 18) {
      if (!record('miss')) return;
      blocked.current = clock.current + 700;
      playGameSound('spot', 'miss');
      setMiss({x: px / width * 100, y: py / height * 100});
      later(() => setMiss(null), 450);
      return;
    }
    if (foundIds.current.has(hit.i) || !record('spot', round * 5 + hit.i)) return;
    playGameSound('spot', 'match');
    foundIds.current.add(hit.i);
    setFound([...foundIds.current]);
    if (hint?.index === hit.i) setHint(null);
    setMiss(null);
    if (foundIds.current.size === 5 && round < 2) {
      setTurning(true);
      later(nextPicture, 1000);
    }
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (!active || turning || !e.isPrimary || e.button !== 0 || pointer.current) return;
    pointer.current = {id: e.pointerId, x: e.clientX, y: e.clientY, pan, moved: false};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (Math.hypot(dx, dy) > 8) p.moved = true;
    if (zoom > 1 && p.moved) {
      const r = e.currentTarget.getBoundingClientRect();
      setPan({x: bound(p.pan.x + dx / r.width / zoom), y: bound(p.pan.y + dy / r.height / zoom)});
    }
  }
  function up(e: PointerEvent<HTMLDivElement>, answer = false) {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    pointer.current = null;
    if (!answer || p.moved || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (x >= 0 && y >= 0 && x <= r.width && y <= r.height) choose(x, y, r.width, r.height);
  }
  function cancel(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current?.id === e.pointerId) pointer.current = null;
  }
  const handlers = {onPointerDown: down, onPointerMove: move, onPointerCancel: cancel, onLostPointerCapture: cancel};
  const picture = {scene, found, zoom, pan, width, hint: hint?.index};
  const last = found.at(-1);
  const feedback = last === undefined ? '点这张图，找出不同' : <><Check size={14}/>{selection.differences[last].label}</>;
  return <div className="spot-board" data-spot-round={round} data-spot-scene={scene} data-spot-zoom={zoom}>
    <div className="spot-toolbar">
      <span>第 {round + 1} / 3 张</span>
      <button onClick={toggleZoom} disabled={!active || turning} aria-label={zoom === 1 ? '放大观察' : '恢复全图'}>
        {zoom === 1 ? <ZoomIn size={16}/> : <ZoomOut size={16}/>}
        {zoom === 1 ? '放大' : '全图'}
      </button>
      <button onClick={showHint} disabled={!canHint} aria-label={`找茬提示，剩余${hints}次`}>
        <Lightbulb size={16}/>提示 {hints}
      </button>
    </div>
    <div className="spot-picture-frame">
      <span className="picture-label">{zoom === 1 ? selection.title : '拖动一张，两张一起动'}<small>对照图</small></span>
      <div className="spot-pan" ref={reference} {...handlers} onPointerUp={e => up(e)}>
        <SpotPicture key={scene} {...picture}/>
      </div>
    </div>
    <div className="spot-picture-frame">
      <span className="picture-label" role="status">{feedback}<small>{found.length} / 5</small></span>
      <div className="spot-click" {...handlers} onPointerUp={e => up(e, true)} role="group" aria-label="可点按的找茬图片">
        <SpotPicture key={scene} {...picture} altered/>
        {miss && <span className="spot-miss-mark" style={{left: miss.x + '%', top: miss.y + '%'}}>×</span>}
        {turning && <div className="spot-round-complete">
          <Check size={26}/><span>这一张找齐啦<small>正在切换下一张…</small></span>
        </div>}
      </div>
    </div>
  </div>;
}
