/** Helpers shared by simulator tests. */
import type { MachineId, Sample } from './types';

export const of = (samples: readonly Sample[], m: MachineId) => samples.filter((s) => s.machine === m);
export const mean = (a: readonly number[]) => a.reduce((s, x) => s + x, 0) / a.length;
export const std = (a: readonly number[]) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};
export const kurtosis = (a: readonly number[]) => {
  const m = mean(a);
  const s = std(a);
  return mean(a.map((x) => ((x - m) / s) ** 4));
};
export const window = (s: readonly Sample[], from: number, to: number) => s.filter((x) => x.t >= from && x.t < to);
