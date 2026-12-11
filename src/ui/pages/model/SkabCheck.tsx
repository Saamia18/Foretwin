/**
 * Real data: the SKAB water-pump testbed check, after the MetroPT-3 section of the Model Report.
 * Every number is read from metrics.json `external_skab` (npm run ml:skab).
 */
import { Database, Info, Terminal } from 'lucide-react';
import { Card } from '../../components/Card';
import { dec, pct } from './metrics';
import { delayText, isSkab, isSkabV2, type SkabSide } from './skab';

const th = 'py-2 pr-3 font-medium';
const ROWS: Array<[string, (s: SkabSide) => string]> = [
  ['Window precision', (s) => pct(s.precision)],
  ['Window recall (labelled anomaly windows)', (s) => pct(s.recall)],
  ['Window F1', (s) => dec(s.f1, 2)],
  ['False alarms per hour (normal part before each anomaly)', (s) => (s.false_alarms_per_hour === null ? '—' : dec(s.false_alarms_per_hour, 2))],
];

const V1 = 'v1: fixed scale';

export function SkabCheckSection({ m }: { m: { external_skab?: unknown; external_skab_v2?: unknown } }) {
  const e = isSkab(m.external_skab) ? m.external_skab : null;
  const v2 = e && isSkabV2(m.external_skab_v2) ? m.external_skab_v2 : null;
  return (
    <section aria-labelledby="skab-check" className="mt-6 flex flex-col gap-5 border-t-2 border-dashed border-line pt-6">
      <header>
        <p className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-inset px-3 py-1 text-xs text-ink">
          <Database aria-hidden className="h-3.5 w-3.5" /> Real recorded data, not simulated
        </p>
        <h2 id="skab-check" className="mt-2 text-lg text-ink sm:text-xl">Real data: SKAB pump testbed</h2>
        <p className="mt-1 text-sm text-muted">
          The same windowing, feature code and Isolation Forest settings on a real laboratory water-pump testbed (not a factory). The anomalies were induced on purpose, so this reports detection delay, never lead time. {e ? `Results ${e.label}.` : ''}{v2 ? ` ${v2.label}.` : ''}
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
          <Card title={v2 ? 'Isolation Forest and fixed threshold, v1 and v2' : 'Isolation Forest and fixed threshold'} eyebrow={`${e.setup.test.files} test files, each version scored once`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className={th} />
                    <th colSpan={2} className={`${th} text-right`}>{V1}</th>
                    {v2 && <th colSpan={2} className="py-2 text-right font-medium">{v2.name}</th>}
                  </tr>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className={th}>Measure</th>
                    <th className={`${th} text-right`}>Isolation Forest</th>
                    <th className={`${th} text-right`}>Fixed threshold</th>
                    {v2 && <th className={`${th} text-right`}>Isolation Forest</th>}
                    {v2 && <th className="py-2 text-right font-medium">Fixed threshold</th>}
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map(([k, f]) => (
                    <tr key={k} className="border-b border-line/60 last:border-0">
                      <td className="py-2 pr-3 text-ink">{k}</td>
                      <td className="num py-2 pr-3 text-right text-ink">{f(e.test.model)}</td>
                      <td className="num py-2 pr-3 text-right text-ink">{f(e.test.baseline)}</td>
                      {v2 && <td className="num py-2 pr-3 text-right text-ink">{f(v2.test.model)}</td>}
                      {v2 && <td className="num py-2 text-right text-ink">{f(v2.test.baseline)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted">
              {V1}: {e.setup.test.windows.toLocaleString('en-GB')} test windows ({e.setup.test.anomaly_windows} labelled anomalous), false alarms over {dec(e.test.model.normal_hours, 2)} hours of normal running before the anomalies.
              {v2 && ` ${v2.name}: ${v2.setup.test.windows.toLocaleString('en-GB')} windows scored (${v2.setup.test.anomaly_windows} anomalous; the first ${v2.setup.calibration_rows} rows of each file are calibration), false alarms over ${dec(v2.test.model.normal_hours, 2)} hours.`}
              {' '}{e.setup.persistence_rule}.
            </p>
          </Card>
          <Card title="Per test file" eyebrow="Detection delay after the labelled anomaly start">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[56rem] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className={th}>File</th>
                    <th className={th}>Induced anomaly (SKAB README)</th>
                    <th className={th}>v1 Isolation Forest</th>
                    <th className={th}>v1 fixed threshold</th>
                    {v2 && <th className={th}>v2 Isolation Forest</th>}
                    {v2 && <th className="py-2 font-medium">v2 fixed threshold</th>}
                  </tr>
                </thead>
                <tbody>
                  {e.files.map((f) => {
                    const f2 = v2?.files.find((x) => x.file === f.file);
                    return (
                      <tr key={f.file} className="border-b border-line/60 align-top last:border-0">
                        <td className="num py-2 pr-3 text-ink">{f.file}<span className="block text-xs text-muted">starts at {Math.round(f.anomaly_start_s)} s of {Math.round(f.duration_s)} s</span></td>
                        <td className="py-2 pr-3 text-ink">{f.description}</td>
                        <td className="py-2 pr-3 text-ink">{delayText(f.model)}</td>
                        <td className="py-2 pr-3 text-ink">{delayText(f.baseline)}</td>
                        {v2 && <td className="py-2 pr-3 text-ink">{f2 ? delayText(f2.model) : '—'}</td>}
                        {v2 && <td className="py-2 text-ink">{f2 ? delayText(f2.baseline) : '—'}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <Card variant="inset" title={e.dataset} eyebrow={`Licence ${e.licence}`}>
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
              {[...e.facts, ...e.limits].map((l) => <li key={l}>{l}</li>)}
              {v2?.limits.map((l) => <li key={l}>{v2.name}: {l}</li>)}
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
                {v2 && <p>{v2.name}: {v2.setup.calibration_rule}. Model: {v2.setup.model_rule}; fit on {v2.setup.fit.normal_windows} and thresholded on {v2.setup.validation.normal_windows} normal windows. Fixed threshold: {v2.setup.baseline_rule}.</p>}
              </div>
            </div>
          </Card>
        </>
      )}
    </section>
  );
}
