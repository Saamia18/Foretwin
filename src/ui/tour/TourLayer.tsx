/** Coach tour overlay: a spotlight on the step's target, a tooltip card with back, next, skip and progress dots. */
import { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { useDemo } from '../../demo/demoStore';
import type { Route } from '../../router';
import { presentSteps, TOUR_STEPS } from '../../tour/steps';
import { tourDone } from '../../tour/storage';
import { Button } from '../components/Button';
import { cx } from '../cx';
import { useTrackRect } from '../overlay/useTrackRect';
import { closeTour, endTour, hasTarget, startTour, tourBack, tourNext, useTour } from './tourStore';

const PAD = 6, GAP = 12, EDGE = 12;
/** Delay before the first-visit tour, so the page (and its lazy parts) can render. */
const FIRST_VISIT_DELAY_MS = 1200;

function isTyping(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable || el.getAttribute('role') === 'slider';
}

function Spotlight({ target, index }: { target: string; index: number }) {
  const hole = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const step = TOUR_STEPS[index]!;
  const present = presentSteps(TOUR_STEPS, hasTarget);
  const pos = present.indexOf(index);

  useEffect(() => { next.current?.focus({ preventScroll: true }); }, [index]);

  useTrackRect('data-tour', target, (r) => {
    const h = hole.current, c = card.current;
    if (h) Object.assign(h.style, { left: `${r.left - PAD}px`, top: `${r.top - PAD}px`, width: `${r.width + PAD * 2}px`, height: `${r.height + PAD * 2}px` });
    if (!c) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    if (vw < 640) { Object.assign(c.style, { left: '', top: '' }); return; } // pinned to the bottom by CSS
    const cw = c.offsetWidth, ch = c.offsetHeight;
    const below = r.bottom + PAD + GAP, above = r.top - PAD - GAP - ch;
    let top = below + ch <= vh - EDGE ? below : above >= EDGE ? above : Math.max(EDGE, vh - ch - EDGE);
    if (top < EDGE) top = EDGE;
    const left = Math.min(Math.max(EDGE, r.left + r.width / 2 - cw / 2), vw - cw - EDGE);
    Object.assign(c.style, { left: `${left}px`, top: `${top}px` });
  });

  const last = present[present.length - 1] === index;
  return (
    <>
      <div ref={hole} aria-hidden className="pointer-events-none fixed z-[61] rounded-[18px] border-2 border-primary shadow-[0_0_0_9999px_rgb(var(--ink)/0.38)] transition-[left,top,width,height] duration-300 ease-out motion-reduce:transition-none" />
      <div ref={card} role="dialog" aria-modal="false" aria-labelledby="tour-title" aria-describedby="tour-body"
        className={cx('fixed z-[62] w-[min(340px,calc(100vw-24px))] rounded-card border border-line bg-panel p-4 shadow-lift',
          'max-sm:inset-x-3 max-sm:bottom-[calc(var(--tabbar-h)+12px)] max-sm:w-auto')}>
        <div className="flex items-start justify-between gap-3">
          <h2 id="tour-title" className="font-display text-lg text-ink">{step.title}</h2>
          <button type="button" onClick={endTour} aria-label="Skip the tour"
            className="-mr-1 -mt-1 rounded-pill p-1 text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
        <p id="tour-body" className="mt-1 text-sm text-ink">{step.body}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <ol aria-label={`Step ${pos + 1} of ${present.length}`} className="flex items-center gap-1.5">
            {present.map((i, k) => (
              <li key={i} aria-hidden className={cx('h-1.5 rounded-pill transition-[width] duration-200', i === index ? 'w-4 bg-primary' : k < pos ? 'w-1.5 bg-muted' : 'w-1.5 bg-line')} />
            ))}
          </ol>
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="ghost" onClick={endTour}>Skip</Button>
            <Button size="sm" iconOnly disabled={pos <= 0} onClick={tourBack} icon={<ArrowLeft aria-hidden className="h-4 w-4" />} aria-label="Back" />
            <Button ref={next} size="sm" variant="primary" onClick={tourNext} icon={last ? undefined : <ArrowRight aria-hidden className="h-4 w-4" />}>
              {last ? 'Done' : 'Next'}
            </Button>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">Step {pos + 1} of {present.length}: {step.title}. Use the arrow keys to move and Escape to close.</p>
      </div>
    </>
  );
}

export function TourLayer({ route }: { route: Route }) {
  const active = useTour((s) => s.active);
  const index = useTour((s) => s.index);
  const demo = useDemo((s) => s.active);

  // First visit: start once the page has rendered, unless Demo Mode is running.
  useEffect(() => {
    if (tourDone()) return;
    const id = window.setTimeout(() => startTour(), FIRST_VISIT_DELAY_MS);
    return () => window.clearTimeout(id);
  }, []);

  // Demo Mode always wins: close the tour without marking it done.
  useEffect(() => { if (demo) closeTour(); }, [demo]);

  // Leaving the page ends the tour; its steps belonged to that page.
  const firstRoute = useRef(route);
  useEffect(() => {
    if (route !== firstRoute.current) { firstRoute.current = route; endTour(); }
  }, [route]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); endTour(); return; }
      if (isTyping(e.target)) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); tourNext(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); tourBack(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  if (!active) return null;
  const step = TOUR_STEPS[index];
  return step ? <Spotlight key="tour" target={step.target} index={index} /> : null;
}
