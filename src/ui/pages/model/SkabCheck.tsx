/**
 * Real data: the SKAB water-pump testbed check, after the MetroPT-3 section of the Model Report.
 * Every number is read from metrics.json `external_skab` (npm run ml:skab).
 */
import { Database, Info, Terminal } from 'lucide-react';
import { Card } from '../../components/Card';
import { dec, pct } from './metrics';
import { delayText, isSkab, type SkabSide } from './skab';

const th = 'py-2 pr-3 font-medium';
const ROWS: Array<[string, (s: SkabSide) => string]> = [
  ['Window precision', (s) => pct(s.precision)],
  ['Window recall (labelled anomaly windows)', (s) => pct(s.recall)],
  ['Window F1', (s) => dec(s.f1, 2)],
  ['False alarms per hour (normal part before each anomaly)', (s) => (s.false_alarms_per_hour === null ? '—' : dec(s.false_alarms_per_hour, 2))],
];

export function SkabCheckSection({ m }: { m: { external_skab?: unknown } }) {
  const e = isSkab(m.external_skab) ? m.external_skab : null;
  return (
    <section aria-labelledby="skab-check" className="mt-6 flex flex-col gap-5 border-t-2 border-dashed border-line pt-6">
      <header>
        <p className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-inset px-3 py-1 text-xs text-ink">
          <Database aria-hidden className="h-3.5 w-3.5" /> Real recorded data, not simulated
        </p>
        <h2 id="skab-check" className="mt-2 text-lg text-ink sm:text-xl">Real data: SKAB pump testbed</h2>
        <p className="mt-1 text-sm text-muted">
          The same windowing, feature code and Isolation Forest settings on a real laboratory water-pump testbed (not a factory). The anomalies were induced on purpose, so this reports detection delay, never lead time. {e ? `Results ${e.label}.` : ''}
        </p>
      </header>
      {!e && (
        <Card title="SKAB check not run yet" eyebrow="Real data">
          <p className="text-sm text-muted">Extract the SKAB repository into <code className="num text-ink">ml/external/skab/</code>, then run:</p>
          <pre className="num mt-3 flex items-center gap-2 overflow-x-auto rounded-xl border border-line bg-inset p-3 text-sm text-ink">
            <Terminal aria-hidden className="h-4 w-4 shrink-0 text-muted" />
            npm run ml:skab
          </pre>
        </Card>
      )}
      {e && (
        <>
          <Card title="Isolation Forest and fixed threshold" eyebrow={`${e.setup.test.files} test files, scored once`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[30rem] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className={th}>Measure</th>
                    <th className={`${th} text-right`}>Isolation Forest</th>
                    <th className="py-2 text-right font-medium">Fixed threshold</th>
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
            <p className="mt-3 text-xs text-muted">
              {e.setup.test.windows.toLocaleString('en-GB')} test windows ({e.setup.test.anomaly_windows} labelled anomalous); false alarms counted over {dec(e.test.model.normal_hours, 2)} hours of normal running before the anomalies. {e.setup.persistence_rule}.
            </p>
          </Card>
          <Card title="Per test file" eyebrow="Detection delay after the labelled anomaly start">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className={th}>File</th>
                    <th className={th}>Induced anomaly (SKAB README)</th>
                    <th className={th}>Isolation Forest</th>
                    <th className="py-2 font-medium">Fixed threshold</th>
                  </tr>
                </thead>
                <tbody>
                  {e.files.map((f) => (
                    <tr key={f.file} className="border-b border-line/60 align-top last:border-0">
                      <td className="num py-2 pr-3 text-ink">{f.file}<span className="block text-xs text-muted">starts at {Math.round(f.anomaly_start_s)} s of {Math.round(f.duration_s)} s</span></td>
                      <td className="py-2 pr-3 text-ink">{f.description}</td>
                      <td className="py-2 pr-3 text-ink">{delayText(f.model)}</td>
                      <td className="py-2 text-ink">{delayText(f.baseline)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card variant="inset" title={e.dataset} eyebrow={`Licence ${e.licence}`}>
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
              {[...e.facts, ...e.limits].map((l) => <li key={l}>{l}</li>)}
            </ul>
            <p className="mt-3 text-xs text-muted">Attribution: {e.attribution.join(' ')}</p>
          </Card>
          <Card variant="inset" title="How this was measured">
            <div className="flex items-start gap-3 text-xs text-muted">
              <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p>Sampling: {e.setup.sampling}. Features: {e.setup.feature_rule}.</p>
                <p>Split: {e.setup.split_rule} ({e.setup.fit.files} train, {e.setup.validation.files} validation, {e.setup.test.files} test files). Labels: {e.setup.label_rule}.</p>
                <p>Model: {e.setup.model_rule}; fit on {e.setup.fit.normal_windows} and thresholded on {e.setup.validation.normal_windows} normal windows. Fixed threshold: {e.setup.baseline_rule}.</p>
                <p>False alarms: {e.setup.false_alarm_rule}. Delay: {e.setup.delay_rule}.</p>
              </div>
            </div>
          </Card>
        </>
      )}
    </section>
  );
}
