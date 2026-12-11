/**
 * Real data: the MetroPT-3 compressor check, the lead section of the Model Report. Every number is read
 * from metrics.json: `external` (v1: fixed baseline) and `external_v2` (v2: adaptive baseline).
 */
import { AlertTriangle, CheckCircle2, Database, Info, Terminal } from 'lucide-react';
import { Card } from '../../components/Card';
import { dec, isExternal, isExternalV2, leadText, pct, v2Verdict, type ExternalCheck as Ext, type ExternalEvent, type ExternalSide, type ExternalV2 } from './metrics';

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

const V1 = 'v1: fixed baseline';
const ROWS: Array<[string, (s: ExternalSide) => string]> = [
  ['Window precision (failure vs healthy)', (s) => pct(s.precision)],
  ['Window recall (inside reported failures)', (s) => pct(s.recall)],
  ['False alarms per day (healthy test days)', (s) => dec(s.false_alarms_per_day, 2)],
  ['Share of healthy test time in alert', (s) => pct(s.alert_share_healthy)],
];
const th = 'py-2 pr-3 font-medium';

function VerdictNote({ v1, v2 }: { v1: Ext; v2: ExternalV2 }) {
  const v = v2Verdict(v1.test.model, v2.test.model);
  const Icon = v.better ? CheckCircle2 : AlertTriangle;
  const tone = v.better ? 'border-ok/60 bg-ok-tint text-ok-ink' : 'border-warn/60 bg-warn-tint text-warn-ink';
  return (
    <div role="note" className={`flex items-start gap-3 rounded-card border p-4 text-sm ${tone}`}>
      <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        <span className="font-medium">{v.better ? 'Better on these measures' : 'Not better'}:</span> {v.text} Isolation Forest compared. {v2.name} was {v2.label}.
      </p>
    </div>
  );
}

function SideBySide({ v1, v2 }: { v1: Ext; v2: ExternalV2 | null }) {
  const t1 = v1.setup.test;
  const t2 = v2?.setup.test;
  return (
    <Card title="Isolation Forest and fixed threshold, v1 and v2" eyebrow={`Test period ${t1.from.slice(0, 10)} to ${t1.to.slice(0, 10)}, scored once`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className={th} />
              <th colSpan={2} className={`${th} text-right`}>{V1}</th>
              {v2 && <th colSpan={2} className={`${th} text-right`}>{v2.name}</th>}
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
                <td className="num py-2 pr-3 text-right text-ink">{f(v1.test.model)}</td>
                <td className="num py-2 pr-3 text-right text-ink">{f(v1.test.baseline)}</td>
                {v2 && <td className="num py-2 pr-3 text-right text-ink">{f(v2.test.model)}</td>}
                {v2 && <td className="num py-2 text-right text-ink">{f(v2.test.baseline)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">
        {V1}: {t1.windows.toLocaleString('en-GB')} test windows ({t1.failure_windows} in failures), {dec(t1.healthy_days, 1)} healthy days.
        {t2 && ` ${v2!.name}: ${t2.windows.toLocaleString('en-GB')} of ${t2.windows_with_data.toLocaleString('en-GB')} test windows scored (${t2.failure_windows} in failures), ${dec(t2.healthy_days, 1)} healthy days; the rest had under 7 days of reference.`}
        {' '}{v1.setup.persistence_rule}.
      </p>
    </Card>
  );
}

function LeadCell({ ev }: { ev: { lead: ExternalEvent['model']; share: number | null } }) {
  return <td className="py-2 pr-3 text-ink">{leadText(ev.lead)}<span className="block text-xs text-muted">alerted {pct(ev.share)} of the week before</span></td>;
}

function Events({ v1, v2 }: { v1: Ext; v2: ExternalV2 | null }) {
  return (
    <Card title="Per failure report" eyebrow={`First sustained alert, searched from ${v1.setup.lookback_days} days before the reported start`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[56rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className={th}>Report</th>
              <th className={th}>Reported interval</th>
              <th className={th}>v1 Isolation Forest</th>
              <th className={th}>v1 fixed threshold</th>
              {v2 && <th className={th}>v2 Isolation Forest</th>}
              {v2 && <th className={th}>v2 fixed threshold</th>}
            </tr>
          </thead>
          <tbody>
            {v1.events.map((ev, i) => {
              const e2 = v2?.events[i];
              return (
                <tr key={ev.id} className="border-b border-line/60 align-top last:border-0">
                  <td className="py-2 pr-3 text-ink">{ev.id}<span className="block text-xs text-muted">{ev.type}; {ev.windows_in_interval} of {ev.expected_windows_in_interval} windows with data</span></td>
                  <td className="num py-2 pr-3 text-ink">{ev.start}<span className="block text-xs text-muted">to {ev.end}</span></td>
                  <LeadCell ev={{ lead: ev.model, share: ev.model_lookback_alert_share }} />
                  <LeadCell ev={{ lead: ev.baseline, share: ev.baseline_lookback_alert_share }} />
                  {e2 && <LeadCell ev={{ lead: e2.model, share: e2.model_lookback_alert_share }} />}
                  {e2 && <LeadCell ev={{ lead: e2.baseline, share: e2.baseline_lookback_alert_share }} />}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">
        Lead times are within the {v1.setup.lookback_days}-day look-back only. When a detector is already alerting for much of the week before a failure, its first alert is not an early warning of that failure.
      </p>
    </Card>
  );
}

function Drift({ v1, v2 }: { v1: Ext; v2: ExternalV2 | null }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Seasonal drift" eyebrow="Monthly median of window means">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[18rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className={th}>Month</th>
                <th className={`${th} text-right`}>Oil temperature (C)</th>
                <th className="py-2 text-right font-medium">Motor current (A)</th>
              </tr>
            </thead>
            <tbody>
              {v1.drift.map((d) => (
                <tr key={d.month} className="border-b border-line/60 last:border-0">
                  <td className="num py-1.5 pr-3 text-ink">{d.month}</td>
                  <td className="num py-1.5 pr-3 text-right text-ink">{dec(d.oil_temp_median, 1)}</td>
                  <td className="num py-1.5 text-right text-ink">{dec(d.motor_current_median, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">{V1} trained on February only ({v1.setup.fit.healthy_windows} fit and {v1.setup.validation.healthy_windows} validation windows), so later, warmer months look abnormal to it.</p>
      </Card>
      <Card title={v2 ? `${v2.name}: what changed` : 'v2: adaptive baseline'} eyebrow={v2 ? v2.label : 'Not run yet'}>
        {v2 ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
            <li>Features: {v2.setup.feature_rule}.</li>
            <li>Baseline: {v2.setup.baseline_rule_adaptive}.</li>
            <li>Training: {v2.setup.fit.healthy_windows} fit and {v2.setup.validation.healthy_windows} validation windows, all in February.</li>
            {v2.limits.map((l) => <li key={l}>{l}</li>)}
          </ul>
        ) : (
          <p className="text-sm text-muted">Run <code className="num text-ink">npm run ml:external</code> to add it.</p>
        )}
      </Card>
    </div>
  );
}

export function ExternalCheckSection({ m }: { m: { external?: unknown; external_v2?: unknown } }) {
  const e = isExternal(m.external) ? m.external : null;
  const v2 = e && isExternalV2(m.external_v2) ? m.external_v2 : null;
  return (
    <section aria-labelledby="external-check" className="flex flex-col gap-5">
      <header>
        <p className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-inset px-3 py-1 text-xs text-ink">
          <Database aria-hidden className="h-3.5 w-3.5" /> Real recorded data, not simulated
        </p>
        <h2 id="external-check" className="mt-2 text-lg text-ink sm:text-xl">Real data: MetroPT-3 compressor</h2>
        <p className="mt-1 text-sm text-muted">
          The same windowing, feature code and Isolation Forest settings tried on one real air compressor. The pipeline works here on one machine with no vibration channel, not on a connected plant. This is {e ? e.label : 'a small-sample check'}.
        </p>
      </header>
      {!e && <NotRun />}
      {e && (
        <>
          {v2 && <VerdictNote v1={e} v2={v2} />}
          <SideBySide v1={e} v2={v2} />
          <Events v1={e} v2={v2} />
          <Drift v1={e} v2={v2} />
          <Card variant="inset" title={e.dataset} eyebrow={`Licence ${e.licence}`}>
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
              {e.limits.map((l) => <li key={l}>{V1}: {l}</li>)}
            </ul>
            <p className="mt-3 text-xs text-muted">Attribution: {e.attribution.join(' ')}</p>
          </Card>
          <Card variant="inset" title="How this was measured">
            <div className="flex items-start gap-3 text-xs text-muted">
              <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p>
                  Sampling: {e.sampling.rows.toLocaleString('en-GB')} rows from {e.sampling.first_timestamp} to {e.sampling.last_timestamp}, median gap {e.sampling.median_interval_s ?? '—'} s between timestamps ({e.sampling.gaps_over_1h} gaps over an hour). Resampled to 1 minute ({e.sampling.resample}); windows with fewer than {e.setup.min_coverage_minutes} of 60 minutes of data are skipped.
                </p>
                <p>Split by time, no shuffling: fit {e.setup.fit.from} to {e.setup.fit.to}, validation {e.setup.validation.from} to {e.setup.validation.to}, test {e.setup.test.from} to {e.setup.test.to}.</p>
                <p>Labels (both versions): {e.setup.label_rule}.</p>
                <p>{V1}: features {e.setup.feature_rule}. Model: {e.setup.model_rule}. Fixed threshold: {e.setup.baseline_rule}.</p>
                {v2 && <p>{v2.name}: model {v2.setup.model_rule}. Fixed threshold: {v2.setup.baseline_rule}.</p>}
              </div>
            </div>
          </Card>
        </>
      )}
    </section>
  );
}
