/** Types and formatting for the `external_skab` block of metrics.json (npm run ml:skab): real lab data. */
import type { Prf } from './metrics';

export interface SkabSide extends Prf { false_alarms_per_hour: number | null; false_alarm_episodes: number; normal_hours: number }
export interface SkabDelay { delay_s: number; alerting_at_start: boolean }
export interface SkabFileResult {
  file: string;
  description: string;
  anomaly_start_s: number;
  duration_s: number;
  windows: number;
  anomaly_windows: number;
  model: SkabDelay | null;
  baseline: SkabDelay | null;
}
export interface SkabCheck {
  name: string;
  label: string;
  dataset: string;
  licence: string;
  attribution: string[];
  facts: string[];
  limits: string[];
  setup: {
    feature_rule: string;
    sampling: string;
    split_rule: string;
    label_rule: string;
    fit: { files: number; normal_windows: number };
    validation: { files: number; normal_windows: number };
    test: { files: number; windows: number; anomaly_windows: number; pre_anomaly_windows: number };
    model_rule: string;
    baseline_rule: string;
    persistence_rule: string;
    false_alarm_rule: string;
    delay_rule: string;
  };
  test: { model: SkabSide; baseline: SkabSide };
  files: SkabFileResult[];
}

/** Loose shape check; anything else reads as "not run yet". */
export function isSkab(x: unknown): x is SkabCheck {
  const e = x as Partial<SkabCheck> | null;
  return !!e && !!e.test?.model && !!e.test?.baseline && Array.isArray(e.files) && Array.isArray(e.limits) && !!e.setup;
}

/** v2 of the SKAB check: per-file calibration (ml/skab_v2.py), exploratory. */
export interface SkabV2 {
  name: string;
  label: string;
  limits: string[];
  setup: {
    calibration_rows: number;
    calibration_rule: string;
    fit: { files: number; normal_windows: number };
    validation: { files: number; normal_windows: number };
    test: SkabCheck['setup']['test'];
    model_rule: string;
    baseline_rule: string;
    false_alarm_rule: string;
  };
  test: { model: SkabSide; baseline: SkabSide };
  files: SkabFileResult[];
}

export function isSkabV2(x: unknown): x is SkabV2 {
  const e = x as Partial<SkabV2> | null;
  return !!e && !!e.test?.model && !!e.test?.baseline && Array.isArray(e.files) && Array.isArray(e.limits) && !!e.setup;
}

/** Detection delay in words; never a lead time. */
export function delayText(d: SkabDelay | null): string {
  if (!d) return 'not detected';
  return `${Math.round(d.delay_s)} s after the start${d.alerting_at_start ? ' (already alerting before it)' : ''}`;
}
