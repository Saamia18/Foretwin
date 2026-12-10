/** Shared by the demo and the tour: follow an element's on-screen box every frame while mounted. */
import { useEffect } from 'react';

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** First element with this attribute value that is actually laid out (hidden copies, e.g. phone vs desktop nav, are ignored). */
export function findTarget(attr: string, value: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[${attr}="${value}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

/** Scrolls the target into view once, then calls `onRect` with its box on every animation frame. */
export function useTrackRect(attr: string, value: string | null, onRect: (r: DOMRect) => void): void {
  useEffect(() => {
    if (!value) return;
    const el = findTarget(attr, value);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    let raf = 0;
    const tick = () => { onRect(el.getBoundingClientRect()); raf = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [attr, value]); // eslint-disable-line react-hooks/exhaustive-deps
}
