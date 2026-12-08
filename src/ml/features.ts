/**
 * Windowed features: the one feature definition, shared by training data (scripts/gen-features.ts)
 * and live inference in the browser. Pure; no React, no randomness.
 *
 * Each sensor channel is first divided by the machine type's nominal value (CHANNEL_SPECS in
 * config.ts, the healthy value at load 0.75 and 24 C ambient), so a healthy machine sits near 1
 * on every channel and one shared model serves all nine machines. docs/sim-spec.md section 11.
 */
import { CHANNEL_SPECS, CHANNELS, type Channel } from '../sim/config';
import type { MachineId, Reading } from '../sim/types';

export const WINDOW = 60;
export const STRIDE = 5;
/** Slopes are reported per sim-hour (60 samples) of the normalised signal. */
const SLOPE_SCALE = 60;

export const STATS = ['mean', 'std', 'rms', 'peak', 'kurt', 'slope'] as const;
export type Stat = (typeof STATS)[number];

export const FEATURE_NAMES: readonly string[] = [
  ...CHANNELS.flatMap((c) => STATS.map((s) => `${c}_${s}`)),
  'temp_vib_corr',
  'load_mean',
];

/** Neutral values for a channel with no finite readings in the window (healthy-looking, flat). */
const NEUTRAL: Record<Stat, number> = { mean: 1, std: 0, rms: 1, peak: 1, kurt: 0, slope: 0 };

/**
 * mean, population std, rms, peak (maximum), excess kurtosis (m4 / m2^2 - 3, 0 when flat)
 * and least-squares slope against the sample index (x SLOPE_SCALE). NaN readings are skipped;
 * the slope uses the original sample positions.
 */
export function channelStats(values: readonly number[]): Record<Stat, number> {
  const xs: number[] = [];
  const ys: number[] = [];
  values.forEach((v, i) => {
    if (Number.isFinite(v)) {
      xs.push(i);
      ys.push(v);
    }
  });
  const n = ys.length;
  if (n === 0) return { ...NEUTRAL };
  let sum = 0;
  let sumSq = 0;
  let peak = -Infinity;
  for (const y of ys) {
    sum += y;
    sumSq += y * y;
    if (y > peak) peak = y;
  }
  const mean = sum / n;
  let m2 = 0;
  let m4 = 0;
  for (const y of ys) {
    const d = (y - mean) ** 2;
    m2 += d;
    m4 += d * d;
  }
  m2 /= n;
  m4 /= n;
  const kurt = m2 > 1e-12 ? m4 / (m2 * m2) - 3 : 0;
  let slope = 0;
  if (n >= 2) {
    const xMean = xs.reduce((a, b) => a + b, 0) / n;
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < n; i++) {
      sxy += (xs[i]! - xMean) * (ys[i]! - mean);
      sxx += (xs[i]! - xMean) ** 2;
    }
    slope = sxx > 0 ? (sxy / sxx) * SLOPE_SCALE : 0;
  }
  return { mean, std: Math.sqrt(m2), rms: Math.sqrt(sumSq / n), peak, kurt, slope };
}

/** Pearson correlation over pairs where both values are finite; 0 when either side is flat. */
export function correlation(a: readonly number[], b: readonly number[]): number {
  const pa: number[] = [];
  const pb: number[] = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (Number.isFinite(a[i]!) && Number.isFinite(b[i]!)) {
      pa.push(a[i]!);
      pb.push(b[i]!);
    }
  }
  const n = pa.length;
  if (n < 2) return 0;
  const ma = pa.reduce((s, v) => s + v, 0) / n;
  const mb = pb.reduce((s, v) => s + v, 0) / n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (pa[i]! - ma) * (pb[i]! - mb);
    saa += (pa[i]! - ma) ** 2;
    sbb += (pb[i]! - mb) ** 2;
  }
  return saa > 1e-12 && sbb > 1e-12 ? sab / Math.sqrt(saa * sbb) : 0;
}

/** Divide a channel by the machine's nominal value. */
export function normalise(values: readonly number[], machine: MachineId, channel: Channel): number[] {
  const nominal = CHANNEL_SPECS[machine][channel].nominal;
  return values.map((v) => v / nominal);
}

/** Features for one window of readings (any length, normally WINDOW), in FEATURE_NAMES order. */
export function windowFeatures(window: readonly Reading[], machine: MachineId): number[] {
  const norm = {} as Record<Channel, number[]>;
  const out: number[] = [];
  for (const c of CHANNELS) {
    norm[c] = normalise(window.map((r) => r[c]), machine, c);
    const st = channelStats(norm[c]);
    for (const s of STATS) out.push(st[s]);
  }
  out.push(correlation(norm.temp, norm.vib));
  const loads = window.map((r) => r.load).filter(Number.isFinite);
  out.push(loads.length ? loads.reduce((a, b) => a + b, 0) / loads.length : 0);
  return out;
}

/** Last-sample indices of every full window in a series of `length` samples. */
export function windowEnds(length: number, window = WINDOW, stride = STRIDE): number[] {
  const ends: number[] = [];
  for (let end = window - 1; end < length; end += stride) ends.push(end);
  return ends;
}
