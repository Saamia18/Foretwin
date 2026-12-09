/**
 * Level 2 data: a clean simulated channel with known noise, gaps and spikes injected on top, the
 * four fixes and the score (error reduction against the clean signal). Pure and seeded.
 * The simulator's readings already include its own sensor noise; "clean" here means the channel
 * as simulated, before the extra noise, gaps and spikes this level adds.
 */
import { CHANNEL_SPECS } from '../../sim/config';
import { runPlant } from '../../sim/factory';
import { Rng, deriveSeed } from '../../sim/rng';
import { healthyScenario } from '../../sim/scenario';
import type { MachineId } from '../../sim/types';

export const SIGNAL_MACHINE: MachineId = 'M6';
export const SIGNAL = { start: 60, length: 180, noiseRel: 0.08, gaps: 3, gapLen: [4, 8], spikes: 5, spikeRel: [3, 6] } as const;

export interface Signal {
  clean: number[];
  raw: number[];
  gaps: [number, number][];
  spikes: number[];
  nominal: number;
}

export function buildSignal(seed: number): Signal {
  const samples = runPlant(seed, healthyScenario(seed, SIGNAL.start + SIGNAL.length)).samples.filter((s) => s.machine === SIGNAL_MACHINE);
  const clean = samples.slice(SIGNAL.start).map((s) => s.vib);
  const nominal = CHANNEL_SPECS[SIGNAL_MACHINE].vib.nominal;
  const rng = new Rng(deriveSeed(seed, 'level2'));
  const raw = clean.map((v) => v + SIGNAL.noiseRel * nominal * rng.gauss());
  const n = raw.length;
  const gaps: [number, number][] = [];
  const slot = Math.floor(n / SIGNAL.gaps);
  for (let g = 0; g < SIGNAL.gaps; g++) {
    const len = SIGNAL.gapLen[0] + Math.floor(rng.next() * (SIGNAL.gapLen[1] - SIGNAL.gapLen[0] + 1));
    const start = g * slot + 5 + Math.floor(rng.next() * (slot - len - 10));
    gaps.push([start, start + len - 1]);
    for (let i = start; i < start + len; i++) raw[i] = Number.NaN;
  }
  const inGap = (i: number) => gaps.some(([a, b]) => i >= a - 2 && i <= b + 2);
  const spikes: number[] = [];
  while (spikes.length < SIGNAL.spikes) {
    const i = 3 + Math.floor(rng.next() * (n - 6));
    if (inGap(i) || spikes.some((s) => Math.abs(s - i) < 6)) continue;
    spikes.push(i);
    raw[i] = clean[i]! + (SIGNAL.spikeRel[0] + rng.next() * (SIGNAL.spikeRel[1] - SIGNAL.spikeRel[0])) * nominal;
  }
  spikes.sort((a, b) => a - b);
  return { clean, raw, gaps, spikes, nominal };
}

export type Fix = 'fill-gaps' | 'remove-spikes' | 'smooth' | 'normalise';
export const FIXES: readonly Fix[] = ['fill-gaps', 'remove-spikes', 'smooth', 'normalise'];
export const FIX_LABEL: Record<Fix, string> = { 'fill-gaps': 'Fill gaps', 'remove-spikes': 'Remove spikes', smooth: 'Smooth', normalise: 'Normalise' };
export const FIX_HOW: Record<Fix, string> = {
  'fill-gaps': 'Straight line between the readings either side of a gap.',
  'remove-spikes': 'Replace a reading more than 3.5 robust spreads from the median of its 7 neighbours with that median.',
  smooth: 'Centred moving average over 5 readings.',
  normalise: 'Divide by the machine\'s nominal vibration, so 1 means nominal.',
};

const finite = (xs: readonly number[]) => xs.filter(Number.isFinite);
const median = (xs: readonly number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

export function fillGaps(xs: readonly number[]): number[] {
  const out = [...xs];
  const idx = out.map((v, i) => (Number.isFinite(v) ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return out;
  for (let i = 0; i < out.length; i++) {
    if (Number.isFinite(out[i])) continue;
    const prev = [...idx].reverse().find((j) => j < i);
    const next = idx.find((j) => j > i);
    if (prev === undefined) out[i] = xs[next!]!;
    else if (next === undefined) out[i] = xs[prev]!;
    else out[i] = xs[prev]! + ((xs[next]! - xs[prev]!) * (i - prev)) / (next - prev);
  }
  return out;
}

export function removeSpikes(xs: readonly number[], half = 3, k = 3.5): number[] {
  return xs.map((v, i) => {
    if (!Number.isFinite(v)) return v;
    const win = finite(xs.slice(Math.max(0, i - half), i + half + 1));
    if (win.length < 3) return v;
    const m = median(win);
    const mad = median(win.map((x) => Math.abs(x - m))) * 1.4826;
    return Math.abs(v - m) > k * Math.max(mad, 1e-9) ? m : v;
  });
}

export function smooth(xs: readonly number[], half = 2): number[] {
  return xs.map((_, i) => {
    const win = finite(xs.slice(Math.max(0, i - half), i + half + 1));
    return win.length ? win.reduce((a, b) => a + b, 0) / win.length : Number.NaN;
  });
}

export const normalise = (xs: readonly number[], nominal: number) => xs.map((v) => v / nominal);

export function applyFixes(raw: readonly number[], fixes: readonly Fix[], nominal: number): number[] {
  let xs = [...raw];
  for (const f of fixes) {
    if (f === 'fill-gaps') xs = fillGaps(xs);
    else if (f === 'remove-spikes') xs = removeSpikes(xs);
    else if (f === 'smooth') xs = smooth(xs);
    else xs = normalise(xs, nominal);
  }
  return xs;
}

/**
 * Root-mean-square error against the clean signal. A missing reading counts as if you had guessed
 * the mean of the readings you do have, so leaving gaps is not free.
 */
export function signalError(xs: readonly number[], clean: readonly number[]): number {
  const f = finite(xs);
  const guess = f.length ? f.reduce((a, b) => a + b, 0) / f.length : 0;
  let s = 0;
  clean.forEach((c, i) => { const v = Number.isFinite(xs[i]) ? xs[i]! : guess; s += (v - c) ** 2; });
  return Math.sqrt(s / clean.length);
}

/** The score: how much of the raw stream's error the fixes removed (0 to 1). Normalising rescales both sides, so it never changes the score by itself. */
export function cleaningScore(sig: Signal, fixes: readonly Fix[]): { rawError: number; error: number; reduction: number } {
  const scale = fixes.includes('normalise') ? sig.nominal : 1;
  const clean = sig.clean.map((v) => v / scale);
  const rawError = signalError(sig.raw.map((v) => v / scale), clean);
  const error = signalError(applyFixes(sig.raw, fixes, sig.nominal), clean);
  return { rawError, error, reduction: rawError > 0 ? Math.max(0, 1 - error / rawError) : 0 };
}

/** Seed of the level's stream, and the reduction needed to finish the task (needs spikes removed before smoothing). */
export const SIGNAL_SEED = 4;
export const CLEAN_TARGET = 0.91;
