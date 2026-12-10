import { MACHINES, OUTPUT } from '../../../sim/config';
import { Card } from '../../components/Card';
import { RunStatePill } from '../../twin/RunStatePill';
import { useLab } from './labStore';

const pct = (v: number) => `${Math.round(v * 100)} %`;

export function OutputPanel() {
  const output = useLab((s) => s.output);
  const lost = useLab((s) => s.lostBottles);
  const origin = useLab((s) => s.origin);
  return (
    <Card data-tour="lab-output" data-demo="lab-output" padded={false} className="p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-ink">Line output</h2>
          <p className="text-xs text-muted">Case packer throughput, {OUTPUT.ratedBottlesPerMinute} bottles per sim-minute at 100 %</p>
        </div>
        <p className="text-right text-xs text-muted">
          Bottles not produced
          <span className="num block text-lg text-ink">{Math.round(lost).toLocaleString('en-GB')}</span>
        </p>
      </div>
      <div className="relative mt-3 h-3 rounded-pill bg-inset" role="meter" aria-label="Line output" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(output.actual * 100)} aria-valuetext={`${pct(output.actual)} of rated`}>
        <div className="h-full rounded-pill bg-ok transition-[width] duration-300 ease-out" style={{ width: pct(output.actual) }} />
        {output.faultFree !== null && (
          <span aria-hidden className="absolute -top-1 h-5 w-0.5 rounded-pill bg-ink" style={{ left: `calc(${pct(output.faultFree)} - 1px)` }} />
        )}
      </div>
      <p className="mt-2 text-xs text-muted">
        Now <span className="num text-ink">{pct(output.actual)}</span>
        {output.faultFree !== null && <> · fault-free run (dark mark) <span className="num text-ink">{pct(output.faultFree)}</span></>}
        {origin === null && ' · break a machine to start counting lost bottles against a fault-free copy of the same run.'}
      </p>
    </Card>
  );
}

export function CascadePanel() {
  const timeline = useLab((s) => s.timeline);
  const origin = useLab((s) => s.origin);
  const roots = useLab((s) => s.roots);
  if (origin === null) return null;
  const span = Math.max(10, ...timeline.map((e) => e.after));
  const sorted = [...timeline].sort((a, b) => a.t - b.t || Number(b.root) - Number(a.root));
  return (
    <Card data-demo="lab-cascade" padded={false} className="p-4">
      <h2 className="text-sm font-medium text-ink">How it spread</h2>
      <p className="text-xs text-muted">When each machine first stopped running, in sim-minutes after the break. Broken here: {roots.join(', ')}.</p>
      {sorted.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No machine has stopped yet. A gradual fault can take a while; try 30x.</p>
      ) : (
        <ol className="mt-3 space-y-1.5">
          {sorted.map((e) => (
            <li key={e.machine} className="grid grid-cols-[minmax(0,9rem)_auto_minmax(0,1fr)_3.5rem] items-center gap-2 text-sm">
              <span className="truncate text-ink"><span className="num text-muted">{e.machine}</span> {MACHINES[e.machine].short}{e.root && <span className="sr-only"> (broken here)</span>}</span>
              <RunStatePill state={e.state} />
              <span aria-hidden className="relative h-1.5 rounded-pill bg-inset">
                <span className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-pill border border-panel ${e.root ? 'bg-crit' : 'bg-warn'}`} style={{ left: `${(100 * e.after) / span}%` }} />
              </span>
              <span className="num text-right text-xs text-muted">+{e.after} min</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
