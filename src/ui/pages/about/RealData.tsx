/** About: the two small checks on public real datasets. Every number is read from public/models/metrics.json. */
import { dec, isExternal, isExternalV2, pct, useMetrics, type ExternalSide, type Metrics } from '../model/metrics';
import { isSkab, isSkabV2, type SkabFileResult, type SkabSide } from '../model/skab';
import { Section } from './Section';

const detected = (files: readonly SkabFileResult[], k: 'model' | 'baseline') => files.filter((f) => f[k] !== null).length;
const metro = (s: ExternalSide) => `precision ${pct(s.precision)}, recall ${pct(s.recall)}, ${dec(s.false_alarms_per_day, 2)} false alarms per healthy day`;
const skab = (s: SkabSide) => `F1 ${dec(s.f1, 2)}, ${s.false_alarms_per_hour === null ? '—' : dec(s.false_alarms_per_hour, 2)} false alarms per hour`;

function Results() {
  const state = useMetrics();
  if (state.status === 'loading') return <p className="text-muted">Loading results…</p>;
  const m: Partial<Metrics> = state.status === 'ready' ? state.metrics : {};
  const e1 = isExternal(m.external) ? m.external : null;
  const e2 = e1 && isExternalV2(m.external_v2) ? m.external_v2 : null;
  const s1 = isSkab(m.external_skab) ? m.external_skab : null;
  const s2 = s1 && isSkabV2(m.external_skab_v2) ? m.external_skab_v2 : null;
  const n = s1?.files.length;
  return (
    <>
      <p>
        <strong className="font-medium">Results.</strong>{' '}
        {e1 ? (
          <>
            On MetroPT-3 the Isolation Forest reached {metro(e1.test.model)} in version 1
            {e2 && <>, and {metro(e2.test.model)} in version 2, alerting within the {e2.setup.lookback_days}-day look-back for {e2.events.filter((ev) => ev.model).length} of {e2.events.length} failure reports</>}.{' '}
          </>
        ) : <>MetroPT-3 check not run yet (<code className="num">npm run ml:external</code>). </>}
        {s1 ? (
          <>
            On SKAB the Isolation Forest reached {skab(s1.test.model)} in version 1 and detected {detected(s1.files, 'model')} of {n} test anomalies
            {s2 && <>; version 2 reached {skab(s2.test.model)} and detected {detected(s2.files, 'model')} of {n}</>}.
            The fixed-threshold baseline detected {detected(s1.files, 'baseline')} of {n}{s2 && <> in version 1 and {detected(s2.files, 'baseline')} of {n} in version 2</>}.
          </>
        ) : <>SKAB check not run yet (<code className="num">npm run ml:skab</code>).</>}
        {' '}Full tables are in the Model report.
      </p>
      <p>
        <strong className="font-medium">Limits.</strong> One machine in each dataset, not a connected plant.
        {e1 && <> MetroPT-3 has only {e1.events.length} failure reports.</>}
        {s1 && <> SKAB gives {s1.setup.test.files} test files from a laboratory rig, with anomalies induced on purpose, so it measures detection delay rather than lead time.</>}
        {' '}Version 2 of each check was designed after seeing version 1, so it is exploratory. These are small checks, not an accuracy claim.
      </p>
    </>
  );
}

export function RealData() {
  return (
    <Section id="real-data" title="Real data">
      <p>
        The detection method (the same window features and Isolation Forest settings) was also tried on two public real
        datasets, as small checks. <strong className="font-medium">MetroPT-3</strong> is recorded from the air compressor of
        a real metro train (UCI dataset 791, CC BY 4.0; Davari et al., 2021; Veloso et al., 2022).{' '}
        <strong className="font-medium">SKAB</strong> is recorded from a laboratory water-pump testbed with real sensors
        (GPL v3.0; Katser and Kozitsin, 2020; doi:10.34740/KAGGLE/DSV/1693952).
      </p>
      <Results />
    </Section>
  );
}
