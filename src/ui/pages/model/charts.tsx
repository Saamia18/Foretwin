/** Small hand-written charts for the Model Report. Every value is passed in from metrics.json. */
import { cx } from '../../cx';
import type { Confusion, GroupRow } from './metrics';
import { label, pct } from './metrics';

const SERIES = {
  model: { name: 'Model', bar: 'bg-crit', dot: 'rgb(var(--crit))' },
  baseline: { name: 'Baseline', bar: 'bg-trace-vib', dot: 'rgb(var(--trace-vib))' },
} as const;

export function Legend() {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-muted">
      {(Object.keys(SERIES) as Array<keyof typeof SERIES>).map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span aria-hidden className={cx('h-2.5 w-2.5 rounded-pill', SERIES[k].bar)} />
          {SERIES[k].name}
        </span>
      ))}
    </div>
  );
}

function Bar({ value, series }: { value: number; series: keyof typeof SERIES }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 rounded-pill bg-inset" aria-hidden>
        <div className={cx('h-2 rounded-pill', SERIES[series].bar)} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      </div>
      <span className="num w-14 text-right text-xs text-ink">{pct(value)}</span>
    </div>
  );
}

/** Rows of paired bars: share of gradual faults detected before failure, model vs baseline. */
export function GroupBars({ rows, keyName }: { rows: GroupRow[]; keyName: 'fault_type' | 'machine_type' }) {
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r[keyName]} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-x-3 gap-y-1">
          <div className="min-w-0">
            <p className="truncate text-sm capitalize text-ink">{label(r[keyName] ?? '')}</p>
            <p className="text-xs text-muted">n = {r.n_events}</p>
          </div>
          <div className="flex flex-col gap-1">
            <span className="sr-only">Model</span>
            <Bar value={r.model} series="model" />
            <span className="sr-only">Baseline</span>
            <Bar value={r.baseline} series="baseline" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ConfusionMatrix({ title, c }: { title: string; c: Confusion }) {
  const cell = (v: number, what: string, good: boolean) => (
    <div className={cx('rounded-xl border border-line p-3', good ? 'bg-ok-tint' : 'bg-inset')}>
      <p className="num text-lg text-ink">{v.toLocaleString('en-GB')}</p>
      <p className="text-xs text-muted">{what}</p>
    </div>
  );
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-sm font-medium text-ink">{title}</figcaption>
      <div className="grid grid-cols-[auto_1fr_1fr] gap-2 text-xs text-muted">
        <span />
        <span className="text-center">Alert</span>
        <span className="text-center">No alert</span>
        <span className="self-center">Degrading</span>
        {cell(c.tp, 'true positive', true)}
        {cell(c.fn, 'missed', false)}
        <span className="self-center">Healthy</span>
        {cell(c.fp, 'false alarm', false)}
        {cell(c.tn, 'true negative', true)}
      </div>
    </figure>
  );
}

/** Dot strip of per-run values in sim-minutes, zero marked. Negative = after the event. */
export function Strip({ rows, ariaLabel }: { rows: Array<{ name: string; series: keyof typeof SERIES; values: number[] }>; ariaLabel: string }) {
  const all = rows.flatMap((r) => r.values);
  const lo = Math.min(0, ...all);
  const hi = Math.max(10, ...all);
  const W = 560;
  const pad = 12;
  const left = 78;
  const x = (v: number) => left + ((v - lo) / (hi - lo || 1)) * (W - left - pad);
  const rowH = 30;
  const H = rows.length * rowH + 22;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="h-auto w-full">
      <line x1={x(0)} x2={x(0)} y1={4} y2={H - 18} stroke="rgb(var(--muted))" strokeDasharray="3 3" />
      {rows.map((r, i) => (
        <g key={r.name}>
          <text x={0} y={i * rowH + 22} fontSize={12} fill="rgb(var(--ink))">{SERIES[r.series].name}</text>
          <line x1={left} x2={W - pad} y1={i * rowH + 18} y2={i * rowH + 18} stroke="rgb(var(--line))" />
          {r.values.map((v, j) => (
            <circle key={j} cx={x(v)} cy={i * rowH + 18} r={5} fill={SERIES[r.series].dot} fillOpacity={0.75} stroke="rgb(var(--panel))" />
          ))}
          {r.values.length === 0 && (
            <text x={x(0) + 8} y={i * rowH + 13} fontSize={11} fill="rgb(var(--muted))">none flagged</text>
          )}
        </g>
      ))}
      {[lo, 0, hi].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
        <text key={v} x={x(v)} y={H - 4} fontSize={11} textAnchor="middle" fill="rgb(var(--muted))" className="num">
          {v.toFixed(0)}
        </text>
      ))}
    </svg>
  );
}

export function ImportanceBars({ items }: { items: Array<{ name: string; importance: number }> }) {
  const max = Math.max(...items.map((i) => i.importance), 1e-9);
  return (
    <ul className="flex flex-col gap-2">
      {items.map((i) => (
        <li key={i.name} className="grid grid-cols-[minmax(0,8.5rem)_1fr_3.5rem] items-center gap-3">
          <span className="num truncate text-xs text-ink">{i.name}</span>
          <div className="h-2 rounded-pill bg-inset" aria-hidden>
            <div className="h-2 rounded-pill bg-trace-energy" style={{ width: `${(i.importance / max) * 100}%` }} />
          </div>
          <span className="num text-right text-xs text-muted">{i.importance.toFixed(3)}</span>
        </li>
      ))}
    </ul>
  );
}
