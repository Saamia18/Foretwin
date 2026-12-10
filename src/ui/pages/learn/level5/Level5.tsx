import { useEffect, useMemo, type ComponentType } from 'react';
import { CheckCircle2, RotateCcw, Search } from 'lucide-react';
import { expectedEnergy } from '../../../../energy/analysis';
import { useLevelRuns } from '../../../../learn/levelRuns';
import { actionKey, actionsFor, DETECTIVE, pickScore, type EnergyAction } from '../../../../learn/levels/detective';
import type { Step } from '../../../../learn/steps';
import { MACHINES, TARIFF } from '../../../../sim/config';
import { MACHINE_IDS, type MachineId } from '../../../../sim/types';
import { Button } from '../../../components/Button';
import { cx } from '../../../cx';
import { simClock } from '../../../live/labels';
import type { WidgetProps } from '../LevelPage';
import { detectiveCase, useLevel5 } from './store';

const W = 100, H = 40;
const kwh = (v: number) => `${v.toFixed(2)} kWh`;
const money = (v: number) => `${TARIFF.symbol}${v.toFixed(1)}`;

export function Level5Visual(_: { step: Step | null }) {
  const { machine, hits } = useLevel5();
  const c = detectiveCase();
  const revealed = hits === 2;
  const { actual, expected, lo, hi } = useMemo(() => {
    const actual: number[] = [], expected: number[] = [];
    for (const st of c.steps) {
      const s = st.samples.find((x) => x.machine === machine)!;
      actual.push(Number.isFinite(s.energy) ? s.energy : Number.NaN);
      expected.push(s.running ? expectedEnergy(c.base[machine], s.load) : Number.NaN);
    }
    const all = [...actual, ...expected].filter(Number.isFinite);
    return { actual, expected, lo: Math.min(0, ...all), hi: Math.max(...all) * 1.08 };
  }, [c, machine]);
  const n = actual.length;
  const x = (i: number) => (i / (n - 1)) * W;
  const y = (v: number) => H - 2 - ((v - lo) / (hi - lo || 1)) * (H - 4);
  const path = (xs: number[]) => {
    let d = '', pen = false;
    xs.forEach((v, i) => { if (!Number.isFinite(v)) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)}`; pen = true; });
    return d;
  };
  const flags = revealed ? c.flags.filter((f) => f.machine === machine) : [];
  return (
    <div className="flex h-full flex-col rounded-card border border-line bg-panel p-3">
      <p className="text-xs text-muted">{machine} {MACHINES[machine].name}: power in kW over a real seeded shift, {simClock(0)} to {simClock(n - 1)}.</p>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-2 min-h-0 w-full flex-1" role="img"
        aria-label={`Power of the ${MACHINES[machine].name} against the healthy power at the same load${flags.length ? ', with detector flags shaded' : ''}`}>
        {flags.map((f) => (
          <rect key={`${f.kind}-${f.start}`} x={x(f.start)} y={0} width={Math.max(0.4, x(f.end) - x(f.start))} height={H}
            fill={f.kind === 'overload' ? 'rgb(var(--crit) / 0.16)' : 'rgb(var(--warn) / 0.22)'} />
        ))}
        <path d={path(expected)} fill="none" stroke="rgb(var(--faint))" strokeWidth={1.2} strokeDasharray="2 1.5" vectorEffect="non-scaling-stroke" />
        <path d={path(actual)} fill="none" stroke="rgb(var(--trace-energy))" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span><span aria-hidden className="mr-1 inline-block h-0.5 w-4 bg-energy align-middle" />Power drawn</span>
        <span><span aria-hidden className="mr-1 inline-block w-4 border-t border-dashed border-faint align-middle" />Healthy power at the same load</span>
        {revealed && <span><span aria-hidden className="mr-1 inline-block h-3 w-3 rounded-sm bg-crit/20 align-middle" />Overload flag</span>}
        {revealed && <span><span aria-hidden className="mr-1 inline-block h-3 w-3 rounded-sm bg-warn/25 align-middle" />Idle-running flag</span>}
      </p>
    </div>
  );
}

function MachineGrid({ selected, onPick, label }: { selected: (m: MachineId) => boolean; onPick: (m: MachineId) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-1.5">
      {MACHINE_IDS.map((m) => (
        <button key={m} type="button" aria-pressed={selected(m)} onClick={() => onPick(m)}
          className={cx('rounded-pill border px-2 py-1 text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
            selected(m) ? 'border-ink bg-ink text-panel' : 'border-line bg-inset text-ink hover:border-faint')}>
          <span className="num">{m}</span> {MACHINES[m].short}
        </button>
      ))}
    </div>
  );
}

function ChartsWidget({ n }: WidgetProps) {
  const { machine, viewed, view } = useLevel5();
  useEffect(() => { if (viewed.length >= 3) useLevelRuns.getState().reach(n, 'inspected'); }, [viewed.length, n]);
  return (
    <div className="space-y-2">
      <MachineGrid label="Machine on the chart" selected={(m) => m === machine} onPick={view} />
      <p className="text-xs text-muted">Viewed <span className="num">{Math.min(viewed.length, 9)}</span> of 9. Where the solid line sits well above the dashed one, the machine draws more than a healthy one would at that load.</p>
    </div>
  );
}

function PickWidget({ n }: WidgetProps) {
  const { picks, hits, checks, togglePick, check } = useLevel5();
  const c = detectiveCase();
  const done = hits === 2;
  useEffect(() => { if (done) useLevelRuns.getState().reach(n, 'picked'); }, [done, n]);
  return (
    <div className="space-y-3">
      <MachineGrid label="Your two picks" selected={(m) => picks.includes(m)} onPick={togglePick} />
      {!done && (
        <Button variant="primary" icon={<Search aria-hidden className="h-4 w-4" />} disabled={picks.length !== 2} onClick={() => check(pickScore(picks, c.ranking))}>
          Check with the detectors
        </Button>
      )}
      <div aria-live="polite" className="text-sm">
        {hits !== null && !done && <p className="text-ink">{hits} of 2 right. Look again at where power sits above the healthy line, then pick again.</p>}
        {done && (
          <div className="space-y-2 rounded-card border border-line bg-panel p-3">
            <p className="flex items-center gap-1.5 font-medium text-ink"><CheckCircle2 aria-hidden className="h-4 w-4 text-ok-ink" />Both right{checks === 1 ? ' on the first check' : ` after ${checks} checks`}. The detectors flagged:</p>
            <ul className="space-y-1 text-muted">
              {c.ranking.map((m) => {
                const fs = c.flags.filter((f) => f.machine === m);
                const kinds = [...new Set(fs.map((f) => f.kind))].join(' and ');
                const cost = fs.reduce((p, f) => p + f.cost, 0);
                return <li key={m}><span className="text-ink">{m} {MACHINES[m].name}</span>: {kinds}, <span className="num">{kwh(c.waste[m])}</span> above healthy, <span className="num">{money(cost)}</span> at the illustrative tariff.</li>;
              })}
            </ul>
            <p className="text-xs text-muted">No other machine was flagged in this run.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function label(a: EnergyAction): string {
  const m = MACHINES[a.machine].short.toLowerCase();
  if (a.kind === 'repair') return `Repair the ${m} at its first overload flag (${simClock(a.t)})`;
  if (a.kind === 'stop-idle') return `Stop the ${m} while it idles (${simClock(a.start)} to ${simClock(a.end)})`;
  return `Delay the ${m}'s start by ${a.minutes} minutes`;
}

function ActWidget({ n }: WidgetProps) {
  const { results, last, apply } = useLevel5();
  const actions = actionsFor(detectiveCase());
  useEffect(() => { if (last) useLevelRuns.getState().reach(n, 'acted'); }, [last, n]);
  const r = last ? results[last] : undefined;
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        {actions.map((a) => {
          const k = actionKey(a);
          return (
            <Button key={k} size="sm" className="w-full justify-start text-left" icon={results[k] ? <RotateCcw aria-hidden className="h-4 w-4" /> : undefined}
              variant={last === k ? 'primary' : 'secondary'} onClick={() => apply(a)}>{label(a)}</Button>
          );
        })}
      </div>
      {r && (
        <div className="space-y-1 rounded-card border border-line bg-panel p-3 text-sm" aria-live="polite">
          <p className="font-medium text-ink">{label(r.action)}: rerun on the same seed, first {DETECTIVE.window} samples.</p>
          <p className="text-muted">
            Energy {r.savedKwh >= 0 ? 'saved' : 'added'}: <span className="num text-ink">{kwh(Math.abs(r.savedKwh))}</span>.
            Cost {r.savedCost >= 0 ? 'saved' : 'added'}: <span className="num text-ink">{money(Math.abs(r.savedCost))}</span> (illustrative tariff).
            Bottles packed: <span className="num text-ink">{r.bottleDelta >= 0 ? '+' : '−'}{Math.abs(Math.round(r.bottleDelta))}</span>.
          </p>
          {Object.keys(results).length > 1 && <p className="text-xs text-muted">Tried {Object.keys(results).length} of {actions.length} actions. Try another to compare.</p>}
        </div>
      )}
    </div>
  );
}

export const WIDGETS_5: Record<string, ComponentType<WidgetProps>> = { charts: ChartsWidget, pick: PickWidget, act: ActWidget };
