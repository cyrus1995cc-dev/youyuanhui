import { useEffect, useRef, useState, type ReactNode } from 'react';
import {onViewportChange} from './viewport.ts';

/** Single-step controls also work with a keyboard; optional repeat supports a held thumb. */
export function GameControlButton({ label, children, onPress, onHold,allowMultiTouch=false }: { label: string; children: ReactNode; onPress(): void; onHold?(): void;allowMultiTouch?:boolean }) {
  const pointer = useRef<number | null>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const callbacks = useRef({ onPress, onHold }); callbacks.current = { onPress, onHold };
  const [held, setHeld] = useState(false);
  const release = () => { pointer.current = null; clearTimeout(timer.current); setHeld(false); };
  useEffect(() => {
    const hidden = () => { if (document.hidden) release(); };
    const unwatch=onViewportChange(release);
    window.addEventListener('blur', release); document.addEventListener('visibilitychange', hidden);
    return () => { unwatch();clearTimeout(timer.current); window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  return <button className={`game-direction ${held ? 'is-held' : ''}`} aria-label={label}
    onPointerDown={e => {
      if ((!e.isPrimary&&!(allowMultiTouch&&e.pointerType==='touch')) || e.button !== 0 || pointer.current !== null) return;
      e.preventDefault(); pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); callbacks.current.onPress();
      if (callbacks.current.onHold) {
        const repeat = () => { if (pointer.current === null) return; callbacks.current.onHold?.(); timer.current = setTimeout(repeat, 60); };
        timer.current = setTimeout(repeat, 180);
      }
    }}
    onPointerUp={e => { if (pointer.current === e.pointerId) release(); }}
    onPointerCancel={e => { if (pointer.current === e.pointerId) release(); }}
    onLostPointerCapture={e => { if (pointer.current === e.pointerId) release(); }}
    onClick={e => { if (e.detail === 0) callbacks.current.onPress(); }}>{children}</button>;
}
