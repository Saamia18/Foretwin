/** External check on real data (MetroPT-3). Every number is read from metrics.json `external`. */
import { Database, Info, Terminal } from 'lucide-react';
import { Card } from '../../components/Card';
import { dec, isExternal, leadText, pct, type ExternalCheck as Ext, type Metrics } from './metrics';

function NotRun() {
  return (
    <Card title="External check not run yet" eyebrow="Real data">
      <p className="text-sm text-muted">Place the MetroPT-3 CSV and its data description in <code className="num text-ink">ml/external/</code>, then run:</p>
      <pre className="num mt-3 flex items-center gap-2 overflow-x-auto rounded-xl border border-line bg-inset p-3 text-sm text-ink">
        <Terminal aria-hidden className="h-4 w-4 shrink-0 text-muted" />
        npm run ml:external
      </pre>
    </Card>
  );
}

type Row = [string, (e: Ext['test']['model']) => string];
const ROWS: Row[] = [
  ['Window precision (failure vs healthy)', (s) => pct(s.precision)],
  ['Window recall (inside reported failures)', (s) => pct(s.recall)],
  ['False alarms per day (healthy test days)', (s) => dec(s.false_alarms_per_day, 2)],
  ['Share of healthy test windows alerted', (s) => pct(s.alert_share_healthy)],
];

function Results({ e }: { e: Ext }) {
  const t = e.setup.test;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Isolation Forest vs fixed threshold" eyebrow={`${t.windows.toLocaleString('en-GB')} test windows, ${t.failure_windows} in failures`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[22rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">Measure</th>
                <th className="py-2 pr-3 text-right font-medium">Isolation Forest</th>
                <th className="py-2 text-right font-medium">Baseline</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([k, f]) => (
                <tr key={k} className="border-b border-line/60 last:border-0">
                  <td className="py-2 pr-3 text-ink">{k}</td>
                  <td className="num py-2 pr-3 text-right text-ink">{f(e.test.model)}</td>
                  <td className="num py-2 text-right text-ink">{f(e.test.baseline)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">{e.setup.persistence_rule}. Healthy test time: {dec(t.healthy_days, 1)} days.</p>
      </Card>
      <Card title="Seasonal drift" eyebrow="Monthly median of window means">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[18rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">Month</th>
                <th className="py-2 pr-3 text-right font-medium">Oil temperature (C)</th>
                <th className="py-2 text-right font-medium">Motor current (A)</th>
              </tr>
            </thead>
            <tbody>
              {e.drift.map((d) => (
                <tr key={d.month} className="border-b border-line/60 last:border-0">
                  <td className="num py-1.5 pr-3 text-ink">{d.month}</td>
                  <td className="num py-1.5 pr-3 text-right text-ink">{dec(d.oil_temp_median, 1)}</td>
                  <td className="num py-1.5 text-right text-ink">{dec(d.motor_current_median, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">Training used February only ({e.setup.fit.healthy_windows} fit and {e.setup.validation.healthy_windows} validation windows).</p>
      </Card>
    </div>
  );
}

function Events({ e }: { e: Ext }) {
  return (
    <Card title="Per failure report" eyebrow={`First sustained alert, searched from ${e.setup.lookback_days} days before the reported start`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-3 font-medium">Report</th>
              <th className="py-2 pr-3 font-medium">Reported interval</th>
              <th className="py-2 pr-3 text-right font-medium">Windows with data</th>
              <th className="py-2 pr-3 font-medium">Isolation Forest</th>
              <th className="py-2 font-medium">Baseline</th>
            </tr>
          </thead>
          <tbody>
            {e.events.map((ev) => (
              <tr key={ev.id} className="border-b border-line/60 align-top last:border-0">
                <td className="py-2 pr-3 text-ink">{ev.id}<span className="block text-xs text-muted">{ev.type}</span></td>
                <td className="num py-2 pr-3 text-ink">{ev.start}<span className="block text-xs text-muted">to {ev.end}</span></td>
                <td className="num py-2 pr-3 text-right text-ink">{ev.windows_in_interval} of {ev.expected_windows_in_interval}</td>
                <td className="py-2 pr-3 text-ink">{leadText(ev.model)}<span className="block text-xs text-muted">alerted {pct(ev.model_lookback_alert_share)} of the week before</span></td>
                <td className="py-2 text-ink">{leadText(ev.baseline)}<span className="block text-xs text-muted">alerted {pct(ev.baseline_lookback_alert_share)} of the week before</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">
        When a detector is already alerting for most of the week before a failure, its first alert is not an early warning of that failure.
      </p>
    </Card>
  );
}

export function ExternalCheckSection({ m }: { m: Metrics }) {
  const e = isExternal(m.external) ? m.external : null;
  return (
    <section aria-labelledby="external-check" className="mt-6 flex flex-col gap-5 border-t-2 border-dashed border-line pt-6">
      <header>
        <p className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-inset px-3 py-1 text-xs text-ink">
          <Database aria-hidden className="h-3.5 w-3.5" /> Real recorded data, not simulated
        </p>
        <h2 id="external-check" className="mt-2 text-lg text-ink sm:text-xl">External check</h2>
        <p className="mt-1 text-sm text-muted">
          The same windowing, feature code and Isolation Forest settings tried on one real compressor. Everything above this line is simulated; this section is not, and it is {e ? e.label : 'a small-sample check'}.
        </p>
      </header>
      {!e && <NotRun />}
      {e && (
        <>
          <Card variant="inset" title={e.dataset} eyebrow={`Licence ${e.licence}`}>
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
              {e.limits.map((l) => <li key={l}>{l}</li>)}
            </ul>
            <p className="mt-3 text-xs text-muted">Attribution: {e.attribution.join(' ')}</p>
          </Card>
          <Results e={e} />
          <Events e={e} />
          <Card variant="inset" title="How this was measured">
            <div className="flex items-start gap-3 text-xs text-muted">
              <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p>
                  Sampling: {e.sampling.rows.toLocaleString('en-GB')} rows from {e.sampling.first_timestamp} to {e.sampling.last_timestamp}, median gap {e.sampling.median_interval_s ?? '—'} s between timestamps ({e.sampling.gaps_over_1h} gaps over an hour). Resampled to 1 minute ({e.sampling.resample}); windows with fewer than {e.setup.min_coverage_minutes} of 60 minutes of data are skipped.
                </p>
                <p>Split by time, no shuffling: fit {e.setup.fit.from} to {e.setup.fit.to}, validation {e.setup.validation.from} to {e.setup.validation.to}, test {e.setup.test.from} to {e.setup.test.to}, scored once.</p>
                <p>Labels: {e.setup.label_rule}. Features: {e.setup.feature_rule}.</p>
                <p>Model: {e.setup.model_rule}. Baseline: {e.setup.baseline_rule}.</p>
              </div>
            </div>
          </Card>
        </>
      )}
    </section>
  );
}
