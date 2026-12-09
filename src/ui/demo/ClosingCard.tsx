/** Demo closing card: held-out numbers read straight from metrics.json (never typed in here). */
import { Card } from '../components/Card';
import { mins, pct, useMetrics, type Metrics } from '../pages/model/metrics';

function rootCause(m: Metrics): { top1: number | null; delay: number | null; n: number | null } {
  const rc = m.rootcause as { top1_accuracy?: number; n_runs?: number; detection_delay?: { median?: number | null } } | undefined;
  return { top1: rc?.top1_accuracy ?? null, delay: rc?.detection_delay?.median ?? null, n: rc?.n_runs ?? null };
}

function Row({ label, model, plain }: { label: string; model: string; plain?: string }) {
  return (
    <tr className="border-t border-line">
      <th scope="row" className="py-1.5 pr-3 text-left text-sm font-normal text-muted">{label}</th>
      <td className="num py-1.5 pr-3 text-right text-sm text-ink">{model}</td>
      <td className="num py-1.5 text-right text-sm text-muted">{plain ?? ''}</td>
    </tr>
  );
}

export function ClosingCard() {
  const state = useMetrics();
  return (
    <Card title="The real numbers" eyebrow="On simulated held-out runs" className="w-[420px] max-w-[calc(100vw-24px)] shadow-lift">
      {state.status !== 'ready' ? (
        <p className="text-sm text-muted">{state.status === 'loading' ? 'Loading metrics…' : 'Model not trained yet. Run npm run ml to produce public/models/metrics.json.'}</p>
      ) : (
        (() => {
          const m = state.metrics;
          const g = m.gradual;
          const rc = rootCause(m);
          return (
            <>
              <table className="w-full">
                <thead>
                  <tr className="text-xs text-muted">
                    <th scope="col" className="pb-1 text-left font-medium">Gradual faults</th>
                    <th scope="col" className="pb-1 text-right font-medium">Foretwin</th>
                    <th scope="col" className="pb-1 text-right font-medium">Plain alarm</th>
                  </tr>
                </thead>
                <tbody>
                  <Row label={`Faults caught (of ${g.events.n})`} model={`${g.events.model.detected} (${pct(g.events.model.recall)})`} plain={`${g.events.baseline.detected} (${pct(g.events.baseline.recall)})`} />
                  <Row label="Median lead time" model={mins(g.events.model.lead_time.median)} plain={mins(g.events.baseline.lead_time.median)} />
                  <Row label="False alarms per sim-day" model={g.false_alarms_per_day.model.toFixed(2)} plain={g.false_alarms_per_day.baseline.toFixed(2)} />
                  <Row label="Risk model ROC-AUC" model={g.risk.roc_auc.toFixed(3)} />
                  {rc.top1 !== null && <Row label={`Root cause top-1 (${rc.n ?? '—'} cascades)`} model={pct(rc.top1)} />}
                  {rc.delay !== null && <Row label="Root cause, median delay" model={mins(rc.delay)} />}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-muted">From public/models/metrics.json ({m.generated}). The Model page has the full report.</p>
            </>
          );
        })()
      )}
    </Card>
  );
}
