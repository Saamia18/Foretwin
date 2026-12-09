/**
 * Level 3 data: real windows from the simulator, their features (src/ml/features.ts), a random-cut
 * isolation demo, and the flagging round with precision and recall. Pure and seeded.
 */
import { FEATURE_NAMES, normalise, WINDOW, windowFeatures, windowEnds } from '../../ml/features';
import { scoreWindow, type AnomalyModel } from '../../ml/anomaly';
import { MACHINES } from '../../sim/config';
import { runPlant } from '../../sim/factory';
import { Rng, deriveSeed } from '../../sim/rng';
import { faultScenario, healthyScenario } from '../../sim/scenario';
import type { MachineId, Sample } from '../../sim/types';

export const LEVEL3_MACHINE: MachineId = 'M6';
export const CLOUD_FEATURES = ['vib_rms', 'temp_mean', 'vib_kurt'] as const;
export const CLOUD_LABELS = ['Vibration RMS', 'Temperature mean', 'Vibration kurtosis'] as const;
const IDX = CLOUD_FEATURES.map((f) => FEATURE_NAMES.indexOf(f));

export interface LabWindow {
  /** All features in FEATURE_NAMES order. */
  features: number[];
  /** The three cloud features (normalised by nominal). */
  xyz: [number, number, number];
  /** Ground truth: the machine was degrading or failed at the window's end. */
  anomalous: boolean;
  ran: boolean;
  /** Vibration and temperature over the window, divided by the machine's nominal values (for the round's chart). */
  vib: number[];
  temp: number[];
}

function windowsOf(samples: readonly Sample[], machine: MachineId, keep: (s: Sample) => boolean): LabWindow[] {
  const own = samples.filter((s) => s.machine === machine);
  const out: LabWindow[] = [];
  for (const end of windowEnds(own.length)) {
    const w = own.slice(end - WINDOW + 1, end + 1);
    const last = w[w.length - 1]!;
    if (!keep(last) || last.state === 'failed') continue;
    const f = windowFeatures(w, machine);
    out.push({
      features: f, xyz: [f[IDX[0]!]!, f[IDX[1]!]!, f[IDX[2]!]!], anomalous: last.state !== 'healthy', ran: w.every((s) => s.runState === 'running'),
      vib: normalise(w.map((s) => s.vib), machine, 'vib'), temp: normalise(w.map((s) => s.temp), machine, 'temp'),
    });
  }
  return out;
}

function shuffle<T>(xs: T[], rng: Rng): T[] {
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [xs[i], xs[j]] = [xs[j]!, xs[i]!]; }
  return xs;
}

const pickN = <T,>(xs: readonly T[], n: number, rng: Rng) => shuffle([...xs], rng).slice(0, n);

/**
 * Healthy windows from a healthy run and windows from the later part of a bearing-wear run on the
 * labeller (where the wear shows), mixed and shuffled. Labels are the simulator's ground truth.
 */
export function buildWindows(seed: number, healthyN: number, faultyN: number): LabWindow[] {
  const rng = new Rng(deriveSeed(seed, 'level3'));
  const healthy = windowsOf(runPlant(seed, healthyScenario(seed)).samples, LEVEL3_MACHINE, (s) => s.state === 'healthy');
  const faulty = windowsOf(runPlant(seed + 1, faultScenario(seed + 1, 'bearing_wear', LEVEL3_MACHINE)).samples, LEVEL3_MACHINE, (s) => s.state === 'degrading' && s.health < 0.6);
  return shuffle([...pickN(healthy, healthyN, rng), ...pickN(faulty, faultyN, rng)], rng);
}

export interface Cut { dim: number; value: number; remaining: number }

/** Random axis-aligned cuts that keep the target's side, until it is alone (one tree path of an isolation forest). */
export function isolationCuts(points: readonly (readonly number[])[], target: number, rng: Rng, maxCuts = 60): Cut[] {
  let idx = points.map((_, i) => i);
  const cuts: Cut[] = [];
  const dims = points[0]?.length ?? 0;
  while (idx.length > 1 && cuts.length < maxCuts) {
    const dim = Math.floor(rng.next() * dims);
    const vals = idx.map((i) => points[i]![dim]!);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1e-12) { if (idx.every((i) => points[i]!.every((v, d) => v === points[idx[0]!]![d]))) break; continue; }
    const value = lo + rng.next() * (hi - lo);
    const left = points[target]![dim]! <= value;
    idx = idx.filter((i) => (points[i]![dim]! <= value) === left);
    cuts.push({ dim, value, remaining: idx.length });
  }
  return cuts;
}

/** Average number of cuts to isolate a point over many random trials. */
export function meanPathLength(points: readonly (readonly number[])[], target: number, trials: number, seed: number): number {
  const rng = new Rng(deriveSeed(seed, `iso-${target}`));
  let total = 0;
  for (let i = 0; i < trials; i++) total += isolationCuts(points, target, rng).length;
  return total / trials;
}

export interface Prf { tp: number; fp: number; fn: number; tn: number; precision: number | null; recall: number | null }

/** Precision and recall of flags against the ground truth. Precision is null when nothing was flagged. */
export function precisionRecall(flags: readonly boolean[], truth: readonly boolean[]): Prf {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  truth.forEach((t, i) => {
    const f = flags[i] ?? false;
    if (f && t) tp++; else if (f) fp++; else if (t) fn++; else tn++;
  });
  return { tp, fp, fn, tn, precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null };
}

/** The exported Isolation Forest's verdict on each window (over the per-type threshold). */
export function modelFlags(windows: readonly LabWindow[], model: AnomalyModel): boolean[] {
  const type = MACHINES[LEVEL3_MACHINE].type;
  return windows.map((w) => scoreWindow(model, w.features, w.ran, type).overThreshold);
}

export const ROUND = { items: 30, seconds: 30, anomalous: 10 } as const;
export const CLOUD = { healthy: 70, anomalous: 12 } as const;
