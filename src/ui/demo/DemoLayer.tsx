/**
 * Demo overlay: caption bar with progress, Pause / Resume and Stop, the gliding cursor, a
 * highlight ring and the closing card. Keys: Escape stops, Space pauses or resumes (unless a
 * control has focus, so Space still presses buttons).
 */
import { useEffect, useRef, useState } from 'react';
import { MousePointer2, Pause, Play, Square } from 'lucide-react';
import { stopDemo, togglePauseDemo } from '../../demo/browserRunner';
import { useDemo } from '../../demo/demoStore';
import { Button } from '../components/Button';
import { findTarget, useTrackRect } from '../overlay/useTrackRect';
import { ClosingCard } from './ClosingCard';

function Highlight({ target }: { target: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef('');
  useTrackRect('data-demo', target, (r) => {
    const box = ref.current;
    // Only touch the style when the box moved: the ring tracks every frame but is usually still.
    const key = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
    if (!box || key === last.current) return;
    last.current = key;
    Object.assign(box.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
  });
  return <div ref={ref} aria-hidden className="pointer-events-none fixed z-[55] rounded-[18px] border-2 border-primary/80 shadow-[0_0_0_6px_rgb(var(--primary)/0.12)] transition-opacity duration-300 motion-reduce:transition-none" />;
}

/** Room the minimap takes at the scene's bottom-left (left-3 + w-52 + a gap), and the right inset. */
const DOCK_LEFT = 232;
const DOCK_RIGHT = 12;

/**
 * On wide screens with a 3D scene beside the panels, the bar docks over the scene's bottom edge
 * (right of the minimap), so it never covers the panel cards the demo highlights. Elsewhere: null.
 */
function useDock(active: boolean): { left: number; width: number } | null {
  const [dock, setDock] = useState<{ left: number; width: number } | null>(null);
  useEffect(() => {
    if (!active) return;
    const measure = () => {
      const el = window.innerWidth >= 1024 ? findTarget('data-demo', 'scene') : null;
      const r = el?.getBoundingClientRect();
      const next = r && r.width - DOCK_LEFT - DOCK_RIGHT >= 420 ? { left: Math.round(r.left + DOCK_LEFT), width: Math.round(r.width - DOCK_LEFT - DOCK_RIGHT) } : null;
      setDock((d) => (d?.left === next?.left && d?.width === next?.width ? d : next));
    };
    measure();
    // The scene mounts and unmounts as the tour changes page (Learn opens a level), so check twice a second.
    const id = setInterval(measure, 500);
    window.addEventListener('resize', measure);
    return () => { clearInterval(id); window.removeEventListener('resize', measure); };
  }, [active]);
  return dock;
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
  const paused = useDemo((s) => s.paused);
  const label = useDemo((s) => s.label);
  const seconds = useDemo((s) => s.seconds);
  const dock = useDock(active);
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return stopDemo();
      const el = e.target as HTMLElement | null;
      const typing = el?.closest('button, a, input, select, textarea, [role="slider"], [contenteditable="true"]');
      if (e.key === ' ' && !typing && !e.repeat) { e.preventDefault(); togglePauseDemo(); }
    };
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
      <div
        className={dock ? 'fixed bottom-8 z-[58] flex justify-center' : 'fixed inset-x-0 bottom-[calc(var(--tabbar-h)+8px)] z-[58] flex justify-center px-3 sm:bottom-4'}
        style={dock ? { left: dock.left, width: dock.width } : undefined}
      >
        <div className="w-full max-w-[760px] overflow-hidden rounded-card border border-line bg-panel/95 shadow-lift backdrop-blur-sm">
          <div className="flex items-start gap-3 p-3 sm:p-4">
            <span className="mt-0.5 shrink-0 rounded-pill border border-line bg-inset px-2 py-0.5 text-xs font-medium text-muted">
              {paused ? 'Paused' : 'Demo'}<span className="max-sm:hidden"> · {label}</span>
            </span>
            <p aria-live="polite" className="min-w-0 flex-1 text-sm text-ink sm:text-base">{caption}</p>
            <div className="flex shrink-0 gap-2 max-sm:flex-col">
              <Button size="sm" variant={paused ? 'primary' : 'secondary'} aria-label={paused ? 'Resume demo' : 'Pause demo'} onClick={togglePauseDemo}
                icon={paused ? <Play aria-hidden className="h-3.5 w-3.5" /> : <Pause aria-hidden className="h-3.5 w-3.5" />}
                title={paused ? 'Resume the demo (Space)' : 'Pause the demo (Space)'}>
                {paused ? 'Resume' : 'Pause'}
              </Button>
              <Button size="sm" icon={<Square aria-hidden className="h-3.5 w-3.5" />} onClick={stopDemo} aria-label="Stop demo" title="Stop the demo (Esc)">
                Stop
              </Button>
            </div>
          </div>
          <div
            className="h-1 bg-inset"
            role="progressbar"
            aria-label="Demo progress"
            aria-valuemin={0}
            aria-valuemax={seconds}
            aria-valuenow={Math.round(t)}
          >
            {/* scaleX, not an animated width: a width transition retargeted every 100 ms never settles. */}
            <div className={`h-full origin-left ${paused ? 'bg-warn' : 'bg-primary'}`} style={{ transform: `scaleX(${Math.min(1, t / seconds)})` }} />
          </div>
        </div>
      </div>
    </>
  );
}
