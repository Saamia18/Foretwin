/** What the models see for the selected machine: alert, scores, top signals, a suggestion and the trend estimate. */
import { Lightbulb } from 'lucide-react';
import { recommend } from '../../content/recommendations';
import { MACHINES } from '../../sim/config';
import type { MachineId } from '../../sim/types';
import { StatusBadge } from '../components/StatusBadge';
import { useLiveSim } from '../liveSim';

const fmtMin = (n: number) => (n >= 90 ? `about ${Math.round(n / 60)} h` : `about ${Math.max(1, Math.round(n))} min`);

export function AlertPanel({ id }: { id: MachineId }) {
  const ml = useLiveSim((s) => s.ml);
  if (ml.status === 'loading') return <p className="text-sm text-muted">Loading the models…</p>;
  if (ml.status === 'missing' || !ml.machines) {
    return (
      <p className="text-sm text-muted">
        Model not trained yet. Run <code className="rounded bg-inset px-1 font-mono text-xs text-ink">npm run ml</code> to train and export the models.
      </p>
    );
  }
  const m = ml.machines[id];
  if (!Number.isFinite(m.score)) return <p className="text-sm text-muted">Collecting the first 60 samples for this machine.</p>;
  const root = ml.rc?.root ?? null;
  const rec = recommend({
    type: MACHINES[id].type, alert: m.alert, runState: m.runState, signals: m.explanation,
    isRoot: root === id, rootName: root && root !== id ? MACHINES[root].name.toLowerCase() : undefined,
  });
  const running = m.runState === 'running';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <StatusBadge level={m.alert} size="sm" label={`Alert: ${m.alert.charAt(0).toUpperCase() + m.alert.slice(1)}`} />
        <p className="text-xs text-muted">
          Anomaly score <span className="num text-ink">{m.score.toFixed(2)}</span> (alert at <span className="num">{m.threshold.toFixed(2)}</span>)
        </p>
        <p className="text-xs text-muted">
          Failure risk, next 120 min:{' '}
          {running ? <span className="num text-ink">{Math.round(m.risk * 100)}%</span> : <span>shown while running</span>}
        </p>
      </div>
      <div>
        <p className="mb-1 text-xs font-medium uppercase tracking-wider text-muted">What stands out</p>
        {m.explanation.length ? (
          <ol className="flex list-decimal flex-col gap-0.5 pl-5 text-sm text-ink">
            {m.explanation.map((c) => (
              <li key={c.id}>{c.text}</li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted">Nothing stands out from this machine's healthy baseline.</p>
        )}
      </div>
      {m.timeToThreshold !== null && (
        <div className="rounded-[10px] border border-dashed border-line bg-inset px-3 py-2">
          <p className="text-sm text-ink">
            At the current trend, a reading reaches its fixed limit in <span className="num">{fmtMin(m.timeToThreshold)}</span>.
          </p>
          <p className="text-xs text-muted">Illustrative estimate, not remaining useful life. Straight-line fit to a health index over the last 40 samples.</p>
        </div>
      )}
      {rec && (
        <div className="flex gap-2 rounded-[10px] border border-line bg-panel px-3 py-2">
          <Lightbulb aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn-ink" />
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted">Suggested action (advisory)</p>
            <p className="text-sm text-ink">{rec.action}</p>
            <p className="text-xs text-muted">{rec.rule.why}</p>
          </div>
        </div>
      )}
    </div>
  );
}
