/** Output against nominal, machines running, and the five buffer fills. */
import { useMemo } from 'react';
import { Card } from '../components/Card';
import { cx } from '../cx';
import { summarize } from '../live/summary';
import { useLiveSim } from '../liveSim';
import { StaleNote } from './StaleNote';

const fmt = (v: number, d = 0) => v.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });

function Figure({ label, value, unit, sub, stale }: { label: string; value: string; unit?: string; sub?: string; stale: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className={cx('num mt-0.5 text-lg leading-tight', stale ? 'text-muted' : 'text-ink')}>
        {value}
        {unit && <span className="ml-1 text-xs text-muted">{unit}</span>}
      </p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}

export function PlantSummary() {
  const snap = useLiveSim((s) => s.snap);
  const stale = !useLiveSim((s) => s.linkUp);
  const sum = useMemo(() => summarize(snap.step, snap.cartons), [snap]);
  return (
    <Card title="Plant summary" eyebrow="Output and buffers" action={<StaleNote />}>
      <div className="grid grid-cols-3 gap-3">
        <Figure
          label="Output"
          value={fmt(sum.bottlesPerMin)}
          unit={`/ ${sum.nominalBottlesPerMin} bpm`}
          sub={`line speed ${fmt(sum.lineSpeed * 100)}%`}
          stale={stale}
        />
        <Figure label="Cartons" value={fmt(sum.cartons)} sub={`${fmt(sum.cartonsPerMin, 1)} per min`} stale={stale} />
        <Figure label="Running" value={`${sum.running}`} unit={`of ${sum.total}`} sub="machines" stale={stale} />
      </div>
      <ul className="mt-4 flex flex-col gap-2" aria-label="Buffer fills">
        {sum.buffers.map((b) => (
          <li key={b.id} className="grid grid-cols-[minmax(0,1fr)_56px_40px] sm:grid-cols-[minmax(0,1fr)_88px_40px] items-center gap-2 text-xs">
            <span className="truncate text-muted" title={b.label}>
              <span className="num text-ink">{b.id}</span> {b.label.replace('Accumulation conveyor, ', 'Conveyor, ')}
            </span>
            <span
              className="relative h-2 overflow-hidden rounded-pill border border-line bg-inset"
              role="meter"
              aria-label={`${b.label} fill`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(b.fill * 100)}
            >
              <span
                className={cx('absolute inset-y-0 left-0 rounded-pill transition-[width] duration-300 ease-out', stale ? 'bg-faint/60' : b.liquid ? 'bg-[#6FA3A0]' : 'bg-[#9AA79A]')}
                style={{ width: `${Math.max(0, Math.min(1, b.fill)) * 100}%` }}
              />
              <span aria-hidden className="absolute inset-y-0 w-px bg-ink/40" style={{ left: `${b.target * 100}%` }} />
            </span>
            <span className={cx('num text-right', stale ? 'text-muted' : 'text-ink')}>{fmt(b.fill * 100)}%</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Bar marker = target fill. Rated speed is an illustrative {sum.nominalBottlesPerMin} bottles per minute.</p>
    </Card>
  );
}
