import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronRight, Gift, PackageCheck, Star } from 'lucide-react';
import { packingOrders } from '../../../packages/rules.ts';
import type { BoardProps } from './shared.ts';

const COLORS = ['红色', '绿色', '金色'], NAMES = ['温暖心意', '森林祝福', '星光惊喜'];
function ParcelArt({ color, open = false }: { color: number; open?: boolean }) {
  const tones = [['#bf6261', '#e1917b', '#89484c'], ['#608675', '#8eaa88', '#3f645c'], ['#c79a50', '#e1be77', '#996b3b']][color] || ['#bf6261', '#e1917b', '#89484c'];
  return <svg viewBox="0 0 140 130" className="parcel-art" aria-hidden="true">
    <ellipse cx="70" cy="112" rx="50" ry="9" fill="#2c252c" opacity=".18"/>
    <path d="M24 48 79 34 118 55V99L61 115 24 94Z" fill={tones[0]} stroke="#4b3c3d" strokeWidth="3" strokeLinejoin="round"/>
    <path d="M61 69V115L24 94V48Z" fill={tones[2]} opacity=".5"/>
    <path d="M24 48 61 69 118 55M61 69V115" fill="none" stroke="#604444" strokeWidth="2"/>
    <g className={open ? 'parcel-lid is-open' : 'parcel-lid'}><path d="M18 42 79 26 124 50V63L61 80 18 55Z" fill={tones[1]} stroke="#4b3c3d" strokeWidth="3" strokeLinejoin="round"/><path d="M18 42 61 66 124 50M61 66V80" fill="none" stroke="#7f5850" strokeWidth="2"/><path d="m45 34 12-3 44 24-13 4ZM34 46 47 43 91 68 77 72Z" fill="#ffe1a1" stroke="#b98f59" strokeWidth="1"/><path d="M72 33C34 3 25 40 72 33C101-5 122 20 72 33Z" fill="#f2cd86" stroke="#7f5b43" strokeWidth="2.5"/><path d="M72 33 61 45M72 33 84 43" stroke="#edc582" strokeWidth="5" strokeLinecap="round"/></g>
    <path d="M80 75 91 72V107L80 110Z" fill="#f6d693"/>
    <path d="M39 71 49 77V108L39 102Z" fill="#e6bd7a"/>
    <path d="m94 82 12-3 7 12-12 6-10-9Z" fill="#ffedc8" stroke="#ad8a56" strokeWidth="1.3"/><circle cx="97" cy="85" r="1.5" fill="#96794d"/>
  </svg>;
}

export function Packing({ challenge, active, record }: BoardProps) {
  const orders = useRef(packingOrders(challenge.seed)).current, [index, setIndex] = useState(0);
  const currentIndex = useRef(0), [wrong, setWrong] = useState(false), [over, setOver] = useState(-1);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null), [feedback, setFeedback] = useState('');
  const [sealed, setSealed] = useState<{ color: number; id: number } | null>(null);
  const pointer = useRef<number | null>(null), origin = useRef({ x: 0, y: 0 }), last = useRef(-Infinity);
  const boxes = useRef<(HTMLButtonElement | null)[]>([]), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function pack(value: number) {
    const order = currentIndex.current;
    if (!active || order >= 10 || performance.now() - last.current < 250) return;
    clearTimeout(timer.current);
    if (value === orders[order]) {
      if (!record('pack', value)) return;
      last.current = performance.now(); currentIndex.current++; setIndex(currentIndex.current);
      setWrong(false); setFeedback(order === 9 ? '十份心意都装好啦！' : '装好啦，下一份！'); setSealed({ color: value, id: order });
    } else { setWrong(true); setFeedback(`这份请放进${COLORS[orders[order]]}盒哦`); }
    timer.current = setTimeout(() => { setWrong(false); setFeedback(''); setSealed(null); }, 650);
  }
  const hitBox = (x: number, y: number) => boxes.current.findIndex(element => { if (!element) return false; const r = element.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
  const resetDrag = () => { pointer.current = null; setDrag(null); setOver(-1); };
  return <div className={`packing-board crafted-scene ${wrong ? 'wrong' : ''}`}>
    <div className="workshop-order"><span>双旦心意订单<small>HOLIDAY GIFT ATELIER</small></span><b className="order-label">第 {Math.min(index + 1, 10)} 份双旦心意</b></div>
    <div className="packing-completions" aria-label={`已完成${index}份`}>{Array.from({ length: 10 }, (_, n) => <i key={n} className={n < index ? 'is-packed' : ''}>{n < index ? <Check size={9}/> : n + 1}</i>)}</div>
    <div className="conveyor-rail" aria-hidden="true"><i/><i/><i/></div>
    <div key={index} className={`parcel parcel-${orders[index]} ${drag ? 'is-dragging' : 'parcel-arrive'}`} role="img" aria-label="可以拖动的双旦礼物" onPointerDown={e => {
      if (!active || !e.isPrimary || e.button !== 0 || index >= 10 || pointer.current !== null) return;
      pointer.current = e.pointerId; origin.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ x: 0, y: 0 });
    }} onPointerMove={e => { if (pointer.current !== e.pointerId) return; setDrag({ x: e.clientX - origin.current.x, y: e.clientY - origin.current.y }); setOver(hitBox(e.clientX, e.clientY)); }} onPointerUp={e => { if (pointer.current !== e.pointerId) return; const target = hitBox(e.clientX, e.clientY); resetDrag(); if (target >= 0) pack(target); }} onPointerCancel={resetDrag} onLostPointerCapture={resetDrag} style={drag ? { transform: `translate(${drag.x}px,${drag.y}px)` } : undefined}>
      {index >= 10 ? <PackageCheck size={68}/> : <ParcelArt color={orders[index]}/>}
    </div>
    <div className="packing-order-detail"><h2>{index >= 10 ? '十份心意，打包完成' : <>请放进<span>{COLORS[orders[index]]}包装盒</span></>}</h2><p className="packing-hint" role="status">{feedback || '轻点包装盒，或把礼物拖进去'}</p></div>
    <div className="packing-boxes">{COLORS.map((color, value) => <button ref={el => { boxes.current[value] = el; }} key={value} disabled={!active || index >= 10} className={`packing-box parcel-${value} ${over === value ? 'drop-target' : ''} ${sealed?.color === value ? 'just-sealed' : ''}`} onPointerDown={e => { if (e.isPrimary && e.button === 0) pack(value); }} onClick={e => { if (e.detail === 0) pack(value); }} aria-label={`放进${color}包装盒`} style={{ '--box-color': ['#b96260', '#698b77', '#c79c57'][value] } as CSSProperties}>
      <span className="packing-bin"><ParcelArt color={value} open={over === value}/>{sealed?.color === value && <span key={sealed.id} className="packing-seal"><Check size={21}/><Star size={11}/></span>}</span><strong>{color}</strong><small>{NAMES[value]}</small>
    </button>)}</div>
    <div className="workshop-shipping"><Gift size={13}/><span>把每一份心意，送到刚刚好的地方</span><ChevronRight size={12}/></div>
  </div>;
}
