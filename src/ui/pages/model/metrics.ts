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
