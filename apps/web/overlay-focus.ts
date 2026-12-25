import { useEffect, useRef } from 'react';

export function useOverlayFocus<T extends HTMLElement>(onClose: () => void, active = true) {
  const element = useRef<T>(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    if (!active || !element.current) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element.current.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      if ([...document.querySelectorAll('[aria-modal="true"]')].at(-1) !== element.current) return;
      if (event.key === 'Escape') { event.preventDefault(); close.current(); }
      if (event.key !== 'Tab') return;
      const items = [...element.current!.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')].filter(el => el.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [active]);
  return element;
}
