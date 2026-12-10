import { useState } from 'react';
import { GitCompare } from 'lucide-react';
import { ACTION_LABEL, FORWARD, type ActionOutcome } from '../../../lab/forward';
import { MACHINES } from '../../../sim/config';
import type { MachineId } from '../../../sim/types';
import { useSceneStore } from '../../../three/sceneStore';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Tabs } from '../../components/Tabs';
import { simClock } from '../../live/labels';
import { useLab } from './labStore';

const fmt = (v: number) => Math.round(v).toLocaleString('en-GB');
const hrs = (samples: number) => `+${(samples / 60).toFixed(1)} h`;

function failureText(o: ActionOutcome): string {
  if (!o.failures.length) return 'None';
  return o.failures.map((f) => `${f.machine} ${f.after === 0 ? 'already stopped' : `at ${hrs(f.after)}`}`).join(', ');
}

export function ComparePanel() {
  const roots = useLab((s) => s.roots);
  const comparison = useLab((s) => s.comparison);
  const t = useLab((s) => s.t);
  const selected = useSceneStore((s) => s.selected);
  const [hours, setHours] = useState<string>('4');
  const target: MachineId = (roots[roots.length - 1] as MachineId | undefined) ?? selected;
  const run = () => useLab.getState().compare(target, Number(hours));
  return (
    <Card data-tour="lab-compare" data-demo="lab-compare" padded={false} className="p-4">
      <h2 className="text-sm font-medium text-ink">Compare actions</h2>
      <p className="mt-1 text-xs text-muted">
        Runs copies of the simulator forward from now with the same seed, one per action, for the chosen time. Maintenance targets{' '}
        <span className="text-ink">{target} {MACHINES[target].name}</span> ({FORWARD.maintSamples} sim-min out, then repaired).
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Tabs label="Look ahead" size="sm" value={hours} onChange={setHours} items={FORWARD.hours.map((h) => ({ id: String(h), label: `${h} h` }))} />
        <Button data-demo="lab-compare-run" size="sm" variant="primary" icon={<GitCompare aria-hidden className="h-4 w-4" />} onClick={run}>Run comparison</Button>
      </div>
      {comparison && (
        <>
          <div className="mt-3 overflow-x-auto rounded-card border border-line">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <caption className="sr-only">Forward runs per action</caption>
              <thead className="bg-inset text-xs uppercase tracking-wide text-muted">
                <tr>{['Action', 'Lost output', 'Energy', 'Failure in the run', `${comparison.target ?? ''} health at end`].map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {comparison.outcomes.map((o) => (
                  <tr key={o.action} className="border-t border-line align-top">
                    <th scope="row" className="px-3 py-2 font-medium text-ink">{ACTION_LABEL[o.action]}</th>
                    <td className="num px-3 py-2">{fmt(o.lostBottles)} bottles</td>
                    <td className="num px-3 py-2">{fmt(o.energyKwh)} kWh</td>
                    <td className="px-3 py-2">{failureText(o)}</td>
                    <td className="num px-3 py-2">{o.targetHealthEnd === null ? '–' : `${Math.round(o.targetHealthEnd * 100)} %`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">
            From {simClock(comparison.from)} over {comparison.samples / 60} h. Lost output is against a fault-free copy of the same run
            ({fmt(comparison.reference.bottles)} bottles, {fmt(comparison.reference.energyKwh)} kWh). Failures and health are the simulator's
            ground truth for these runs, not a model prediction. Illustrative numbers on simulated data.
            {comparison.from !== t && ' The plant has moved on since: run it again for the current state.'}
          </p>
        </>
      )}
    </Card>
  );
}
