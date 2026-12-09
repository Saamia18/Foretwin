import { useEffect, useRef, type ComponentType, type DragEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Crosshair, Plus, X } from 'lucide-react';
import { useLevelRuns } from '../../../../learn/levelRuns';
import { applyFixes, CLEAN_TARGET, FIX_HOW, FIX_LABEL, FIXES, type Fix } from '../../../../learn/levels/signal';
import type { Step } from '../../../../learn/steps';
import { Button } from '../../../components/Button';
import { Slider } from '../../../components/Slider';
import { cx } from '../../../cx';
import type { WidgetProps } from '../LevelPage';
import { signal, useLevel2 } from './store';

const W = 100, H = 40;

/** The stream chart: raw (and, while building the pipeline, the cleaned preview and the clean signal). */
export function Level2Visual({ step }: { step: Step | null }) {
  const sig = signal();
  const { cursor, pipeline, mark } = useLevel2();
  const building = !!step && 'widget' in step && step.widget === 'pipeline';
  const scale = building && pipeline.includes('normalise') ? sig.nominal : 1;
  const processed = building ? applyFixes(sig.raw, pipeline, sig.nominal) : null;
  const all = [...sig.raw, ...sig.clean].filter(Number.isFinite).map((v) => v / scale);
  const lo = Math.min(...all), hi = Math.max(...all);
  const n = sig.raw.length;
  const x = (i: number) => (i / (n - 1)) * W;
  const y = (v: number) => H - 2 - ((v - lo) / (hi - lo || 1)) * (H - 4);
  const path = (xs: readonly number[], s = 1) => {
    let d = '', pen = false;
    xs.forEach((v, i) => { if (!Number.isFinite(v)) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(2)},${y(v / s).toFixed(2)}`; pen = true; });
    return d;
  };
  const svg = useRef<SVGSVGElement>(null);
  const onClick = (e: React.MouseEvent) => {
    if (building) return;
    const r = svg.current!.getBoundingClientRect();
    mark(Math.round(((e.clientX - r.left) / r.width) * (n - 1)));
  };
  return (
    <div className="flex h-full flex-col rounded-card border border-line bg-panel p-3">
      <p className="text-xs text-muted">Labeller vibration, {n} samples{scale !== 1 ? ' (normalised, 1 = nominal)' : ', mm/s'}. {building ? '' : 'Click to mark a gap or a spike.'}</p>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onClick={onClick} className={cx('mt-2 min-h-0 w-full flex-1', !building && 'cursor-crosshair')}
        role="img" aria-label={building ? 'Raw stream, cleaned preview and the clean signal' : 'Raw vibration stream with gaps and spikes'}>
        {sig.gaps.map(([a, b]) => <rect key={a} x={x(a)} y={0} width={Math.max(0.5, x(b) - x(a))} height={H} fill="rgb(var(--inset))" />)}
        <path d={path(sig.raw, scale)} fill="none" stroke="rgb(var(--faint))" strokeWidth={building ? 0.8 : 1.4} vectorEffect="non-scaling-stroke" />
        {building && <path d={path(sig.clean, scale)} fill="none" stroke="rgb(var(--ink))" strokeWidth={1} strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />}
        {processed && <path d={path(processed)} fill="none" stroke="rgb(var(--trace-vib))" strokeWidth={1.8} vectorEffect="non-scaling-stroke" />}
        {!building && <line x1={x(cursor)} x2={x(cursor)} y1={0} y2={H} stroke="rgb(var(--primary))" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
      </svg>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span><span aria-hidden className="mr-1 inline-block h-0.5 w-4 bg-faint align-middle" />Raw stream</span>
        {building && <span><span aria-hidden className="mr-1 inline-block w-4 border-t border-dashed border-ink align-middle" />Clean signal</span>}
        {building && <span><span aria-hidden className="mr-1 inline-block h-0.5 w-4 bg-vib align-middle" />After your fixes</span>}
        {!building && <span>Shaded: missing readings appear as breaks in the line</span>}
      </p>
    </div>
  );
}

function SpotWidget({ n }: WidgetProps) {
  const { cursor, found, last, setCursor, mark } = useLevel2();
  useEffect(() => {
    const { reach } = useLevelRuns.getState();
    if (found.gap) reach(n, 'found-gap');
    if (found.spike) reach(n, 'found-spike');
  }, [found, n]);
  return (
    <div className="space-y-3">
      <div className="flex items-end gap-2">
        <Slider className="flex-1" label="Cursor" value={cursor} min={0} max={signal().raw.length - 1} onChange={setCursor} format={(v) => `sample ${v + 1}`} />
        <Button size="sm" variant="secondary" icon={<Crosshair aria-hidden className="h-4 w-4" />} onClick={() => mark()}>Mark here</Button>
      </div>
      <ul className="flex gap-3 text-sm">
        {(['gap', 'spike'] as const).map((k) => (
          <li key={k} className={cx('inline-flex items-center gap-1', found[k] ? 'text-ok-ink' : 'text-muted')}>
            {found[k] ? <Check aria-hidden className="h-4 w-4" /> : <span aria-hidden className="h-4 w-4 rounded-pill border border-line" />}
            {k === 'gap' ? 'A gap' : 'A spike'}{found[k] ? ' found' : ''}
          </li>
        ))}
      </ul>
      <p role="status" className="text-xs text-muted">{last === 'gap' ? 'That is a gap: the readings are missing.' : last === 'spike' ? 'That is a spike: one reading far from its neighbours.' : last === 'none' ? 'Just noise there. Look for a break in the line or a sharp peak.' : ''}</p>
    </div>
  );
}

function PipelineWidget({ n }: WidgetProps) {
  const { pipeline, add, move, remove, reduction } = useLevel2();
  const r = reduction();
  useEffect(() => { if (r >= CLEAN_TARGET) useLevelRuns.getState().reach(n, 'cleaned'); }, [r, n]);
  const drag = (e: DragEvent, data: string) => e.dataTransfer.setData('text/plain', data);
  const drop = (e: DragEvent, at: number) => {
    e.preventDefault();
    const d = e.dataTransfer.getData('text/plain');
    if (d.startsWith('card:')) add(d.slice(5) as Fix, at);
    else if (d.startsWith('slot:')) move(Number(d.slice(5)), Math.min(at, pipeline.length - 1));
  };
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1 text-xs text-muted">Fix cards</p>
        <ul className="grid grid-cols-2 gap-2">
          {FIXES.map((f) => {
            const used = pipeline.includes(f);
            return (
              <li key={f} draggable={!used} onDragStart={(e) => drag(e, `card:${f}`)}
                className={cx('rounded-card border p-2 text-xs', used ? 'border-dashed border-line text-faint' : 'cursor-grab border-line bg-panel text-ink')}>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-medium">{FIX_LABEL[f]}</span>
                  <button type="button" disabled={used} onClick={() => add(f)} aria-label={`Add ${FIX_LABEL[f]} to the timeline`}
                    className="rounded-pill p-0.5 hover:bg-inset focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-40"><Plus aria-hidden className="h-3.5 w-3.5" /></button>
                </div>
                <span className="mt-0.5 block text-muted">{FIX_HOW[f]}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, pipeline.length)}
        className="min-h-[3.5rem] rounded-card border-2 border-dashed border-line bg-inset p-2" aria-label="Pipeline timeline">
        <p className="mb-1 text-xs text-muted">Timeline (runs left to right)</p>
        {pipeline.length === 0 ? <p className="text-xs text-faint">Drop fix cards here.</p> : (
          <ol className="flex flex-wrap items-center gap-1.5">
            {pipeline.map((f, i) => (
              <li key={f} draggable onDragStart={(e) => drag(e, `slot:${i}`)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.stopPropagation(); drop(e, i); }}
                className="inline-flex cursor-grab items-center gap-1 rounded-pill border border-line bg-panel py-0.5 pl-2.5 pr-1 text-xs text-ink">
                <span className="num text-muted">{i + 1}.</span> {FIX_LABEL[f]}
                <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${FIX_LABEL[f]} earlier`} className="rounded-pill p-0.5 hover:bg-inset disabled:opacity-30"><ArrowLeft aria-hidden className="h-3 w-3" /></button>
                <button type="button" onClick={() => move(i, i + 1)} disabled={i === pipeline.length - 1} aria-label={`Move ${FIX_LABEL[f]} later`} className="rounded-pill p-0.5 hover:bg-inset disabled:opacity-30"><ArrowRight aria-hidden className="h-3 w-3" /></button>
                <button type="button" onClick={() => remove(i)} aria-label={`Remove ${FIX_LABEL[f]}`} className="rounded-pill p-0.5 hover:bg-inset"><X aria-hidden className="h-3 w-3" /></button>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="rounded-card border border-line bg-panel p-3" aria-live="polite">
        <p className="text-sm">Error reduced by <span className="num text-lg text-ink">{Math.round(r * 100)} %</span> <span className="text-xs text-muted">(target {Math.round(CLEAN_TARGET * 100)} %)</span></p>
        <div aria-hidden className="mt-1 h-1.5 rounded-pill bg-inset"><div className={cx('h-full rounded-pill', r >= CLEAN_TARGET ? 'bg-ok' : 'bg-warn')} style={{ width: `${Math.round(r * 100)}%` }} /></div>
        {r >= CLEAN_TARGET && <p className="mt-1 inline-flex items-center gap-1 text-xs text-ok-ink"><Check aria-hidden className="h-3.5 w-3.5" />Target reached</p>}
      </div>
    </div>
  );
}

export const WIDGETS_2: Record<string, ComponentType<WidgetProps>> = { spot: SpotWidget, pipeline: PipelineWidget };
