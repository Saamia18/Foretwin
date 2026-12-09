import { RotateCcw } from 'lucide-react';
import type { ReviewRow } from '../../../learn/shift/engine';
import { SCORING } from '../../../learn/shift/scoring';
import { MACHINES } from '../../../sim/config';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { faultLabel } from '../../live/labels';
import { BadgeGrid } from './ProgressPanel';
import { shiftMin } from './ShiftView';
import { useShift } from './shiftStore';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const when = (t: number | null) => (t === null ? '–' : shiftMin(t));

function outcome(r: ReviewRow): string {
  if (r.repairedAt !== null && r.failedAt === null) return 'Serviced before it failed';
  if (r.failedAt !== null && r.actedAt !== null) return `Failed, you responded at ${shiftMin(r.actedAt)}`;
  if (r.failedAt !== null) return 'Failed, no response';
  return r.actedAt !== null ? 'Serviced' : 'Not serviced (had not failed by the end)';
}

export function ShiftResultView() {
  const res = useShift((s) => s.result);
  const badges = useShift((s) => s.newBadges);
  const { start, exit } = useShift.getState();
  if (!res) return null;
  const s = res.score;
  const parts = [
    { label: 'Output', value: pct(s.parts.output), note: `${Math.round(res.bottles).toLocaleString('en-GB')} of ${Math.round(res.refBottles).toLocaleString('en-GB')} bottles in a fault-free run`, w: SCORING.weights.output },
    { label: 'Energy per bottle', value: pct(s.parts.energy), note: s.energyPerBottle && s.refEnergyPerBottle ? `${(s.energyPerBottle * 1000).toFixed(1)} Wh vs ${(s.refEnergyPerBottle * 1000).toFixed(1)} Wh reference` : 'No bottles packed', w: SCORING.weights.energy },
    { label: 'Response', value: pct(s.parts.response), note: s.missed ? `${s.missed} of ${res.review.length} faults missed` : s.medianResponse !== null ? `Median ${s.medianResponse} sim-min after it became visible` : '', w: SCORING.weights.response },
  ];
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">Shift Manager assessment · shift #{res.seed} · simulated</p>
          <h1 className="mt-1 text-xl text-ink">Grade {s.grade}: {s.word}</h1>
        </div>
        <p className="text-right text-sm text-muted">Score<span className="num block text-xl text-ink">{s.total}<span className="text-sm text-muted"> / 100</span></span></p>
      </header>
      <div className="grid gap-3 sm:grid-cols-3">
        {parts.map((p) => (
          <Card key={p.label} padded={false} className="p-4">
            <p className="text-sm text-muted">{p.label} <span className="text-xs">(weight {Math.round(p.w * 100)} %)</span></p>
            <p className="num text-lg text-ink">{p.value}</p>
            <p className="text-xs text-muted">{p.note}</p>
          </Card>
        ))}
      </div>
      <p className="text-sm text-muted">
        Unnecessary stops: <span className="num text-ink">{res.unnecessaryStops}</span> (each costs {SCORING.stopPenalty} points).
        Energy used: <span className="num text-ink">{res.energyKwh.toFixed(0)} kWh</span>.
      </p>

      <Card eyebrow="Review" title="What the models flagged, and when">
        {!res.modelsUsed && <p className="mb-2 text-sm text-muted">Model not trained yet (run <code className="num">npm run ml</code>), so there are no model alerts to review.</p>}
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <caption className="sr-only">Planted faults and model alerts</caption>
            <thead className="bg-inset text-xs uppercase tracking-wide text-muted">
              <tr>{['Machine', 'Fault', 'Planted', 'Watch', 'Warning', 'Critical', 'Stopped', 'Outcome'].map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {res.review.map((r) => (
                <tr key={r.machine} className="border-t border-line align-top">
                  <td className="px-3 py-2"><span className="num text-muted">{r.machine}</span> {MACHINES[r.machine].name}</td>
                  <td className="px-3 py-2">{faultLabel(r.type)} <span className="text-xs text-muted">({r.mode})</span></td>
                  <td className="num px-3 py-2">{when(r.at)}</td>
                  <td className="num px-3 py-2">{when(r.firstWatch)}</td>
                  <td className="num px-3 py-2">{when(r.firstWarning)}</td>
                  <td className="num px-3 py-2">{when(r.firstCritical)}</td>
                  <td className="num px-3 py-2">{when(r.failedAt)}</td>
                  <td className="px-3 py-2">{outcome(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">
          Gradual faults start partly developed and can be predicted; sudden stops cannot, so for those the measure is how fast you responded.
          A gradual fault that is serviced early never reaches Warning, so empty cells can be a good sign.
          {res.otherAlerts.length > 0
            ? ` The models also raised ${res.otherAlerts.length} Warning or Critical alert${res.otherAlerts.length > 1 ? 's' : ''} on machines without a planted fault (for example ${res.otherAlerts[0]!.machine} at ${shiftMin(res.otherAlerts[0]!.t)}), often a knock-on effect of another machine.`
            : ' The models raised no Warning or Critical alerts on machines without a planted fault.'}
        </p>
      </Card>

      <Card eyebrow="Badges" title={badges.length ? `New this shift: ${badges.length}` : 'Badges'}>
        <BadgeGrid highlight={badges} />
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon={<RotateCcw aria-hidden className="h-4 w-4" />} onClick={start}>Try another shift</Button>
        <Button variant="secondary" onClick={exit}>Back to training</Button>
      </div>
    </div>
  );
}
