/**
 * The live monitor. Fed one observed sample per machine per sim-minute (readings and run state,
 * never ground truth), it keeps the latest 60-sample window per machine, computes the features
 * with the shared definition (features.ts), runs the exported anomaly and risk models, steps the
 * alert state machine and the plain fixed-threshold alarm, and records when each first fired.
 * At 1x one sample arrives per real second, so scores update every second.
 * Pure apart from its own mutable state; the same code runs in the browser and in scripts.
 */
import { ALARM_IDLE, ALARM_LIMITS, stepAlarm, type AlarmState } from '../sim/baseline-alarm';
import { MACHINES } from '../sim/config';
import { MACHINE_IDS, type MachineId, type Reading, type RunState } from '../sim/types';
import { ALERT_IDLE, stepAlert, type AlertLevel, type AlertState } from './alerts';
import { scoreWindow } from './anomaly';
import { explain, type Contribution } from './explain';
import { WINDOW, windowFeatures } from './features';
import type { MlModels } from './models';
import { failureRisk } from './risk';
import { TREND_RULE, healthIndex, timeToThreshold } from './trend';

export interface Observation extends Reading {
  machine: MachineId;
  runState: RunState;
}

/** First sample at which something happened, in the current monitor run. */
export interface FirstTimes {
  watch: number | null;
  warning: number | null;
  critical: number | null;
  /** Plain fixed-threshold alarm. */
  baseline: number | null;
  /** First failed or tripped sample. */
  stopped: number | null;
}

export interface MachineMl {
  /** Anomaly score 0 to 1, NaN until a full window. */
  score: number;
  threshold: number;
  /** score / threshold (1 = the evaluated alert threshold). */
  ratio: number;
  risk: number;
  regime: 'running' | 'idle' | null;
  alert: AlertLevel;
  /** Sample at which the current alert level (above normal) was first entered in this episode. */
  alertSince: number | null;
  baseline: boolean;
  runState: RunState;
  /** Sample at which the current run state started. */
  stateSince: number;
  explanation: Contribution[];
  /** Illustrative samples until the health-index trend reaches the fixed limit; null if no clear trend. */
  timeToThreshold: number | null;
  first: FirstTimes;
}

export interface AlertChange {
  t: number;
  machine: MachineId;
  from: AlertLevel;
  to: AlertLevel;
}

interface Track {
  readings: Reading[];
  ran: boolean[];
  hi: number[];
  alert: AlertState;
  alarm: AlarmState;
  out: MachineMl;
}

const NO_FIRST: FirstTimes = { watch: null, warning: null, critical: null, baseline: null, stopped: null };
const SMOOTH = 5;

function blank(t: number): MachineMl {
  return {
    score: NaN, threshold: NaN, ratio: NaN, risk: NaN, regime: null, alert: 'normal', alertSince: null, baseline: false,
    runState: 'running', stateSince: t, explanation: [], timeToThreshold: null, first: { ...NO_FIRST },
  };
}

export class Monitor {
  private tracks = {} as Record<MachineId, Track>;
  t = -1;

  constructor(readonly models: MlModels) {
    this.reset();
  }

  reset(): void {
    for (const id of MACHINE_IDS) {
      this.tracks[id] = { readings: [], ran: [], hi: [], alert: { ...ALERT_IDLE }, alarm: { ...ALARM_IDLE }, out: blank(0) };
    }
    this.t = -1;
  }

  /** Observes one sample for every machine; returns alert level changes. */
  observe(t: number, obs: readonly Observation[]): AlertChange[] {
    this.t = t;
    const changes: AlertChange[] = [];
    for (const o of obs) {
      const c = this.step(t, o);
      if (c) changes.push(c);
    }
    return changes;
  }

  /** Forget when this machine first alerted or stopped (a new fault was injected on it). */
  resetFirst(id: MachineId): void {
    const tr = this.tracks[id];
    tr.out = { ...tr.out, first: { ...NO_FIRST } };
  }

  get(id: MachineId): MachineMl {
    return this.tracks[id].out;
  }

  snapshot(): Record<MachineId, MachineMl> {
    return Object.fromEntries(MACHINE_IDS.map((id) => [id, { ...this.tracks[id].out }])) as Record<MachineId, MachineMl>;
  }

  private step(t: number, o: Observation): AlertChange | null {
    const tr = this.tracks[o.machine];
    const prev = tr.out;
    const reading: Reading = { temp: o.temp, vib: o.vib, press: o.press, energy: o.energy, load: o.load };
    tr.readings.push(reading);
    tr.ran.push(o.runState === 'running');
    if (tr.readings.length > WINDOW) {
      tr.readings.shift();
      tr.ran.shift();
    }
    const out: MachineMl = { ...prev, first: { ...prev.first } };
    if (o.runState !== prev.runState || prev.stateSince > t) out.stateSince = t;
    out.runState = o.runState;
    if ((o.runState === 'failed' || o.runState === 'tripped') && out.first.stopped === null) out.first.stopped = t;

    // Plain alarm on the raw readings (its own 5-sample persistence).
    tr.alarm = stepAlarm(tr.alarm, reading, ALARM_LIMITS[o.machine]);
    out.baseline = tr.alarm.active;
    if (out.baseline && out.first.baseline === null) out.first.baseline = t;

    // Health index on a short moving average, for the trend estimate.
    const recent = tr.readings.slice(-SMOOTH);
    const avg = (k: keyof Reading) => {
      const v = recent.map((r) => r[k]).filter(Number.isFinite);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
    };
    tr.hi.push(o.runState === 'running' ? healthIndex(o.machine, { temp: avg('temp'), vib: avg('vib'), press: avg('press'), energy: avg('energy') }) : NaN);
    if (tr.hi.length > TREND_RULE.samples) tr.hi.shift();

    if (tr.readings.length === WINDOW) {
      const x = windowFeatures(withoutTransient(tr.readings), o.machine);
      const s = scoreWindow(this.models.anomaly, x, tr.ran.every(Boolean), MACHINES[o.machine].type);
      out.score = s.score;
      out.threshold = s.threshold;
      out.ratio = s.score / s.threshold;
      out.regime = s.regime;
      out.risk = failureRisk(this.models.risk, x);
      out.explanation = explain(x, this.models.features.healthy_baseline[o.machine]);
      tr.alert = stepAlert(tr.alert, out.ratio, out.risk, o.runState);
    }
    out.alert = tr.alert.level;
    out.timeToThreshold = out.alert !== 'normal' && o.runState === 'running' ? timeToThreshold(tr.hi) : null;

    let change: AlertChange | null = null;
    if (out.alert !== prev.alert) {
      change = { t, machine: o.machine, from: prev.alert, to: out.alert };
      out.alertSince = out.alert === 'normal' ? null : (prev.alertSince ?? t);
      if (out.alert !== 'normal' && out.first[out.alert] === null) out.first[out.alert] = t;
    }
    tr.out = out;
    return change;
  }
}

/** Shock guard: outlier = vibration above median + SHOCK_GUARD.k x MAD (with a floor on MAD). */
export const SHOCK_GUARD = { k: 8, madFloor: 0.02, maxRun: 2 } as const;

/**
 * Drops a single isolated vibration transient (one run of at most 2 outlier samples) from the
 * window before scoring, so a knock does not raise an alert. Repeated impulses (pitting,
 * cavitation) are two or more separate runs and are kept. A lone early impulse looks the same as
 * a shock, so this can delay detection of impulsive faults slightly.
 */
export function withoutTransient(window: readonly Reading[], g = SHOCK_GUARD): readonly Reading[] {
  const vib = window.map((r) => r.vib);
  const fin = vib.filter(Number.isFinite).sort((a, b) => a - b);
  if (fin.length < 10) return window;
  const med = fin[Math.floor(fin.length / 2)]!;
  const dev = fin.map((v) => Math.abs(v - med)).sort((a, b) => a - b);
  const mad = Math.max(dev[Math.floor(dev.length / 2)]!, g.madFloor * Math.max(med, 0.1));
  const out = vib.map((v) => Number.isFinite(v) && v > med + g.k * mad);
  const runs: Array<[number, number]> = [];
  out.forEach((o, i) => {
    if (!o) return;
    const last = runs[runs.length - 1];
    if (last && last[1] === i - 1) last[1] = i;
    else runs.push([i, i]);
  });
  if (runs.length !== 1 || runs[0]![1] - runs[0]![0] + 1 > g.maxRun) return window;
  const [a, b] = runs[0]!;
  return window.map((r, i) => (i >= a && i <= b ? { ...r, vib: NaN } : r));
}

/** Observations from simulator samples (readings and run state only). */
export function observationsOf(samples: readonly Observation[]): Observation[] {
  return samples.map((s) => ({ machine: s.machine, runState: s.runState, temp: s.temp, vib: s.vib, press: s.press, energy: s.energy, load: s.load }));
}
