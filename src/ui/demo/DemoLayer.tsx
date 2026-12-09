/** Demo overlay: caption bar with progress and Stop, the gliding cursor, a highlight ring and the closing card. */
import { useEffect, useRef } from 'react';
import { MousePointer2, Square } from 'lucide-react';
import { stopDemo } from '../../demo/browserRunner';
import { useDemo } from '../../demo/demoStore';
import { DEMO_SECONDS } from '../../demo/script';
import { Button } from '../components/Button';
import { ClosingCard } from './ClosingCard';

function Highlight({ target }: { target: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-demo="${target}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    let raf = 0;
    const place = () => {
      const r = el.getBoundingClientRect();
      const box = ref.current;
      if (box) Object.assign(box.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return <div ref={ref} aria-hidden className="pointer-events-none fixed z-[55] rounded-[18px] border-2 border-primary/80 shadow-[0_0_0_6px_rgb(var(--primary)/0.12)] transition-opacity duration-300 motion-reduce:transition-none" />;
}

function Cursor() {
  const c = useDemo((s) => s.cursor);
  if (!c.visible) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed z-[60] transition-[left,top] duration-700 ease-out motion-reduce:transition-none" style={{ left: c.x, top: c.y }}>
      <span key={c.clicks} className="absolute -left-4 -top-4 h-8 w-8 animate-ping rounded-pill bg-primary/30 [animation-iteration-count:1] motion-reduce:hidden" />
      <MousePointer2 className="h-6 w-6 -translate-x-1 -translate-y-1 fill-panel text-ink drop-shadow" strokeWidth={2} />
    </div>
  );
}

export function DemoLayer() {
  const active = useDemo((s) => s.active);
  const caption = useDemo((s) => s.caption);
  const t = useDemo((s) => s.t);
  const highlight = useDemo((s) => s.highlight);
  const closing = useDemo((s) => s.closing);
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stopDemo();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
  if (!active) return null;
  return (
    <>
      {highlight && <Highlight target={highlight} />}
      <Cursor />
      {closing && (
        <div className="pointer-events-none fixed inset-0 z-[56] flex items-center justify-center p-3">
          <div className="pointer-events-auto">
            <ClosingCard />
          </div>
        </div>
      )}
      <div className="fixed inset-x-0 bottom-[calc(var(--tabbar-h)+8px)] z-[58] flex justify-center px-3 sm:bottom-4">
        <div className="w-full max-w-[760px] overflow-hidden rounded-card border border-line bg-panel/95 shadow-lift backdrop-blur-sm">
          <div className="flex items-start gap-3 p-3 sm:p-4">
            <span className="mt-0.5 shrink-0 rounded-pill border border-line bg-inset px-2 py-0.5 text-xs font-medium text-muted">Demo</span>
            <p aria-live="polite" className="min-w-0 flex-1 text-sm text-ink sm:text-base">{caption}</p>
            <Button size="sm" icon={<Square aria-hidden className="h-3.5 w-3.5" />} onClick={stopDemo}>
              Stop
            </Button>
          </div>
          <div
            className="h-1 bg-inset"
            role="progressbar"
            aria-label="Demo progress"
            aria-valuemin={0}
            aria-valuemax={DEMO_SECONDS}
            aria-valuenow={Math.round(t)}
          >
            <div className="h-full bg-primary transition-[width] duration-100 ease-linear" style={{ width: `${(t / DEMO_SECONDS) * 100}%` }} />
          </div>
        </div>
      </div>
    </>
  );
}
