/** Types, loader and formatting for public/models/metrics.json (written by `npm run ml`). */
import { useEffect, useState } from 'react';

export interface Confusion { tp: number; fp: number; fn: number; tn: number }
export interface Prf { precision: number; recall: number; f1: number; confusion: Confusion }
export interface Dist { median: number | null; p10: number | null; values: number[] }
export interface EventSide { detected: number; recall: number; lead_time: Dist; plant_lead_time: Dist }
export interface GroupRow {
  fault_type?: string;
  machine_type?: string;
  n_events: number;
  model: number;
  baseline: number;
  n_windows: number;
  model_windows: number | null;
  baseline_windows: number | null;
}
export interface Metrics {
  generated: string;
  label: string;
  units: string;
  setup: {
    test_seeds: [number, number];
    test_runs: Record<string, number>;
    anomaly_threshold?: number;
    anomaly_thresholds?: Record<string, Record<string, number>>;
    model_version?: string;
    risk_horizon: number;
    alert_rule: string;
    baseline_rule: string;
  };
  gradual: {
    window_level: { n_windows: number; positives: number; model: Prf; baseline: Prf };
    events: { n: number; model: EventSide; baseline: EventSide };
    false_alarms_per_day: { plant_sim_days: number; healthy_runs: number; model: number; baseline: number };
    risk: { roc_auc: number; pr_auc: number; n_windows: number; positives: number; positive_rate: number; horizon: number };
    recall_by_fault_type: GroupRow[];
    recall_by_machine_type: GroupRow[];
  };
  sudden: { n_runs: number; model: { flagged: number; delay: Dist }; baseline: { flagged: number; delay: Dist } };
  episodic: Record<string, { n_runs: number; model_alerted: number; baseline_alerted: number }>;
  feature_importances: Array<{ name: string; importance: number }>;
  anomaly_training?: { fit_windows: number; validation_windows: number; validation_runs: number; threshold_rule: string };
  rootcause?: Record<string, unknown>;
  external?: unknown;
  external_v2?: unknown;
  external_skab?: unknown;
  external_skab_v2?: unknown;
  /** The first model's metrics, kept for comparison. */
  v1?: Metrics;
}

export type MetricsState = { status: 'loading' } | { status: 'missing' } | { status: 'ready'; metrics: Metrics };

/** A loose shape check so a stray HTML fallback or an old file reads as "missing", not a crash. */
export function isMetrics(x: unknown): x is Metrics {
  const m = x as Partial<Metrics> | null;
  return !!m && typeof m === 'object' && !!m.gradual?.events && !!m.gradual.window_level && Array.isArray(m.feature_importances);
}

export function useMetrics(): MetricsState {
  const [state, setState] = useState<MetricsState>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    fetch(`${import.meta.env.BASE_URL}models/metrics.json`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((json: unknown) => {
        if (live) setState(isMetrics(json) ? { status: 'ready', metrics: json } : { status: 'missing' });
      });
    return () => {
      live = false;
    };
  }, []);
  return state;
}

/** Display formatting only: values come straight from the file. null shows as an em dash. */
export const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(1)}%`);
export const dec = (v: number | null | undefined, d = 3) => (v === null || v === undefined ? '—' : v.toFixed(d));
export const mins = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v.toFixed(0)} min`);
export const label = (s: string) => s.replace(/_/g, ' ');

/** Root-cause top-1 accuracy, if a root-cause evaluation has been merged in. */
export function rootCauseAccuracy(m: Metrics): number | null {
  const v = m.rootcause?.['top1_accuracy'];
  return typeof v === 'number' ? v : null;
}

/** The MetroPT-3 external check (npm run ml:external): real data, kept apart from the simulated results. */
export interface ExternalLead { first_alert: string; lead_hours: number; at_lookback_limit: boolean }
export interface ExternalEvent {
  id: string;
  start: string;
  end: string;
  type: string;
  report: string;
  windows_in_interval: number;
  expected_windows_in_interval: number;
  model: ExternalLead | null;
  baseline: ExternalLead | null;
  model_lookback_alert_share: number | null;
  baseline_lookback_alert_share: number | null;
}
export interface ExternalSide extends Prf { false_alarms_per_day: number; alert_share_healthy: number }
export interface ExternalCheck {
  dataset: string;
  licence: string;
  attribution: string[];
  label: string;
  limits: string[];
  sampling: { rows: number; median_interval_s: number | null; first_timestamp: string; last_timestamp: string; minutes_with_data: number; minutes_in_span: number; gaps_over_1h: number; resample: string };
  setup: {
    min_coverage_minutes: number;
    label_rule: string;
    fit: { from: string; to: string; healthy_windows: number };
    validation: { from: string; to: string; healthy_windows: number };
    test: { from: string; to: string; windows: number; failure_windows: number; healthy_windows: number; healthy_days: number };
    model_rule: string;
    baseline_rule: string;
    persistence_rule: string;
    feature_rule: string;
    lookback_days: number;
  };
  test: { model: ExternalSide; baseline: ExternalSide };
  events: ExternalEvent[];
  drift: Array<{ month: string; oil_temp_median: number; motor_current_median: number }>;
}

/** Loose shape check for the external block; anything else reads as "not run yet". */
export function isExternal(x: unknown): x is ExternalCheck {
  const e = x as Partial<ExternalCheck> | null;
  return !!e && typeof e === 'object' && !!e.test?.model && !!e.test.baseline && Array.isArray(e.events) && Array.isArray(e.limits);
}

/** v2 of the external check: adaptive baseline (ml/external_v2.py). */
export interface ExternalV2 {
  name: string;
  label: string;
  limits: string[];
  setup: Omit<ExternalCheck['setup'], 'min_coverage_minutes' | 'label_rule'> & { baseline_rule_adaptive: string; test: ExternalCheck['setup']['test'] & { windows_with_data: number } };
  test: { model: ExternalSide; baseline: ExternalSide };
  events: Array<ExternalEvent & { lookback_windows_scored: number; lookback_windows_with_data: number }>;
}

export function isExternalV2(x: unknown): x is ExternalV2 {
  const e = x as Partial<ExternalV2> | null;
  return !!e && typeof e === 'object' && !!e.test?.model && !!e.test.baseline && Array.isArray(e.events) && !!e.setup?.test;
}

const MEASURES: Array<[string, (s: ExternalSide) => number, 'higher' | 'lower']> = [
  ['precision', (s) => s.precision, 'higher'],
  ['recall', (s) => s.recall, 'higher'],
  ['false alarms per day', (s) => s.false_alarms_per_day, 'lower'],
  ['share of healthy time in alert', (s) => s.alert_share_healthy, 'lower'],
];

/** Plain-words comparison of the v2 and v1 Isolation Forest, from the numbers in the file. */
export function v2Verdict(v1: ExternalSide, v2: ExternalSide): { better: boolean; text: string } {
  const worse = MEASURES.filter(([, f, dir]) => (dir === 'higher' ? f(v2) < f(v1) : f(v2) > f(v1))).map(([k]) => k);
  const better = MEASURES.filter(([, f, dir]) => (dir === 'higher' ? f(v2) > f(v1) : f(v2) < f(v1))).map(([k]) => k);
  if (worse.length === 0 && better.length > 0) return { better: true, text: `v2 is better than v1 on ${better.join(', ')}, and no worse on the rest.` };
  if (worse.length === 0) return { better: false, text: 'v2 is not better than v1: the measures are the same.' };
  return { better: false, text: `v2 is not better than v1 overall: it is worse on ${worse.join(', ')}.` };
}

/** Lead before a reported failure start, in words. Values come straight from the file. */
export function leadText(l: ExternalLead | null): string {
  if (!l) return 'No alert';
  const h = Math.abs(l.lead_hours).toFixed(1);
  const side = l.lead_hours >= 0 ? `${h} h before start` : `${h} h after start`;
  return l.at_lookback_limit ? `${side} (look-back limit)` : side;
}
