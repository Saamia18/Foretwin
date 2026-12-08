/** #/model: the Model Report. Every number is read from public/models/metrics.json. */
import { AlertTriangle, FlaskConical, Info, Terminal } from 'lucide-react';
import { Card } from '../../components/Card';
import { Skeleton } from '../../components/Skeleton';
import { StatTile } from '../../components/StatTile';
import { ConfusionMatrix, GroupBars, ImportanceBars, Legend, Strip } from './charts';
import { dec, mins, pct, rootCauseAccuracy, useMetrics, type Metrics } from './metrics';

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">{children}</div>;
}

function Header({ m }: { m?: Metrics }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl text-ink sm:text-2xl">Model report</h1>
        <p className="mt-1 text-sm text-muted">Anomaly detection and failure risk against a fixed-threshold baseline.</p>
      </div>
      {m && (
        <p className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-panel px-3 py-1 text-xs text-muted">
          <FlaskConical aria-hidden className="h-3.5 w-3.5" /> {m.label}, seeds {m.setup.test_seeds[0]} to {m.setup.test_seeds[1]}, generated {m.generated}
        </p>
      )}
    </header>
  );
}

function EmptyState() {
  return (
    <Card title="Model not trained yet" eyebrow="No metrics file">
      <p className="text-sm text-muted">
        This page reads <code className="num text-ink">public/models/metrics.json</code>, which has not been generated. Train and evaluate the models with:
      </p>
      <pre className="num mt-3 flex items-center gap-2 overflow-x-auto rounded-xl border border-line bg-inset p-3 text-sm text-ink">
        <Terminal aria-hidden className="h-4 w-4 shrink-0 text-muted" />
        npm run ml
      </pre>
      <p className="mt-3 text-xs text-muted">Set up the Python environment first (ml/README.md).</p>
    </Card>
  );
}

type Row = [string, string, string];

function Comparison({ m }: { m: Metrics }) {
  const w = m.gradual.window_level;
  const e = m.gradual.events;
  const fa = m.gradual.false_alarms_per_day;
  const s = m.sudden;
  const shock = m.episodic['shock'];
  const rows: Row[] = [
    ['Window precision', pct(w.model.precision), pct(w.baseline.precision)],
    ['Window recall', pct(w.model.recall), pct(w.baseline.recall)],
    ['Window F1', dec(w.model.f1), dec(w.baseline.f1)],
    [`Gradual faults detected before failure (of ${e.n})`, `${e.model.detected} (${pct(e.model.recall)})`, `${e.baseline.detected} (${pct(e.baseline.recall)})`],
    ['Lead time, median', mins(e.model.lead_time.median), mins(e.baseline.lead_time.median)],
    ['Lead time, 10th percentile', mins(e.model.lead_time.p10), mins(e.baseline.lead_time.p10)],
    ['Plant-level lead time, median', mins(e.model.plant_lead_time.median), mins(e.baseline.plant_lead_time.median)],
    [`False alarms per sim-day (${fa.healthy_runs} healthy runs)`, dec(fa.model, 2), dec(fa.baseline, 2)],
    [`Sudden stops flagged (of ${s.n_runs})`, String(s.model.flagged), String(s.baseline.flagged)],
    ['Sudden stop detection delay, median', mins(s.model.delay.median), mins(s.baseline.delay.median)],
  ];
  if (shock) rows.push([`Shock runs with an alert (of ${shock.n_runs}, should be 0)`, String(shock.model_alerted), String(shock.baseline_alerted)]);
  return (
    <Card title="Baseline vs model" eyebrow="Gradual and sudden faults">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-3 font-medium">Measure</th>
              <th className="py-2 pr-3 text-right font-medium">Anomaly model</th>
              <th className="py-2 text-right font-medium">Baseline</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, a, b]) => (
              <tr key={k} className="border-b border-line/60 last:border-0">
                <td className="py-2 pr-3 text-ink">{k}</td>
                <td className="num py-2 pr-3 text-right text-ink">{a}</td>
                <td className="num py-2 text-right text-ink">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">
        Model alert: {m.setup.alert_rule}. Baseline: {m.setup.baseline_rule}. Lead times are before failure; plant-level lead time runs from the first alert on the faulty machine to the first other machine starving, blocking or tripping (negative = after).
      </p>
    </Card>
  );
}

function Verdict({ m }: { m: Metrics }) {
  const e = m.gradual.events;
  if (e.model.detected >= e.baseline.detected) return null;
  return (
    <div role="note" className="flex items-start gap-3 rounded-card border border-warn/60 bg-warn-tint p-4 text-sm text-warn-ink">
      <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        On these runs the fixed-threshold baseline catches more gradual faults before failure ({e.baseline.detected} of {e.n}) than the anomaly model ({e.model.detected} of {e.n}). The anomaly model is not yet better than the baseline.
      </p>
    </div>
  );
}

function Report({ m }: { m: Metrics }) {
  const g = m.gradual;
  const rc = rootCauseAccuracy(m);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Faults caught early, model" value={pct(g.events.model.recall)} hint={`baseline ${pct(g.events.baseline.recall)}`} />
        <StatTile label="Median lead time, model" value={mins(g.events.model.lead_time.median)} hint={`baseline ${mins(g.events.baseline.lead_time.median)}`} />
        <StatTile label="Failure risk ROC-AUC" value={dec(g.risk.roc_auc)} hint={`within ${g.risk.horizon} samples`} />
        <StatTile label="Failure risk PR-AUC" value={dec(g.risk.pr_auc)} hint={`positive rate ${pct(g.risk.positive_rate)}`} />
      </div>
      <Verdict m={m} />
      <Comparison m={m} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Confusion matrix" eyebrow={`${g.window_level.n_windows.toLocaleString('en-GB')} test windows`}>
          <div className="grid gap-4 sm:grid-cols-2">
            <ConfusionMatrix title="Anomaly model" c={g.window_level.model.confusion} />
            <ConfusionMatrix title="Baseline" c={g.window_level.baseline.confusion} />
          </div>
        </Card>
        <Card title="Lead times" eyebrow="One dot per run, sim-minutes" action={<Legend />}>
          <p className="mb-1 text-xs text-muted">Before failure</p>
          <Strip ariaLabel="Detection lead time per run" rows={[
            { name: 'model', series: 'model', values: g.events.model.lead_time.values },
            { name: 'baseline', series: 'baseline', values: g.events.baseline.lead_time.values },
          ]} />
          <p className="mb-1 mt-3 text-xs text-muted">Plant level: before the first knock-on stop</p>
          <Strip ariaLabel="Plant-level lead time per run" rows={[
            { name: 'model', series: 'model', values: g.events.model.plant_lead_time.values },
            { name: 'baseline', series: 'baseline', values: g.events.baseline.plant_lead_time.values },
          ]} />
        </Card>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Recall by machine type" eyebrow="Gradual faults detected before failure" action={<Legend />}>
          <GroupBars rows={g.recall_by_machine_type} keyName="machine_type" />
        </Card>
        <Card title="Recall by fault type" eyebrow="Gradual faults detected before failure" action={<Legend />}>
          <GroupBars rows={g.recall_by_fault_type} keyName="fault_type" />
        </Card>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Sudden faults" eyebrow="Detection delay after the stop, no lead time" action={<Legend />}>
          <Strip ariaLabel="Sudden fault detection delay per run" rows={[
            { name: 'model', series: 'model', values: m.sudden.model.delay.values },
            { name: 'baseline', series: 'baseline', values: m.sudden.baseline.delay.values },
          ]} />
          <p className="mt-2 text-xs text-muted">
            Sudden faults cannot be predicted, so only how soon the stop is flagged is reported.
            {rc === null ? ' Root-cause accuracy has not been evaluated yet.' : ` Root-cause top-1 accuracy: ${pct(rc)}.`}
          </p>
        </Card>
        <Card title="Feature importances" eyebrow="Failure risk model, top 12">
          <ImportanceBars items={m.feature_importances.slice(0, 12)} />
        </Card>
      </div>
      <Card variant="inset" title="How these were measured">
        <div className="flex items-start gap-3 text-sm text-muted">
          <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Both models were trained on simulated runs (seeds 1 to 200) and measured on {Object.values(m.setup.test_runs).reduce((a, b) => a + b, 0)} held-out simulated runs (seeds {m.setup.test_seeds[0]} to {m.setup.test_seeds[1]}) that were never used for training or tuning. The alert threshold ({dec(m.setup.anomaly_threshold, 4)}) is the 99th percentile of anomaly scores on healthy validation windows from the training seeds. These are held-out simulated runs, not a claim about real machines.
          </p>
        </div>
      </Card>
    </>
  );
}

export function ModelPage() {
  const state = useMetrics();
  return (
    <Shell>
      <Header m={state.status === 'ready' ? state.metrics : undefined} />
      {state.status === 'loading' && <Skeleton className="h-64" />}
      {state.status === 'missing' && <EmptyState />}
      {state.status === 'ready' && <Report m={state.metrics} />}
    </Shell>
  );
}
