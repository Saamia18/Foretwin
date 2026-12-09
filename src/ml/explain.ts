/**
 * Plain-words explanation of a score: the signals that sit furthest from the machine's healthy
 * baseline (the exported mean and std of its healthy training windows). Deviation is measured in
 * healthy standard deviations, so it says "how unusual", not "how much the model weighed it".
 */
import { FEATURE_NAMES } from './features';
import type { FeatureSpec } from './models';

export type SignalId =
  | 'vib_level' | 'vib_spikes' | 'vib_erratic' | 'vib_trend'
  | 'temp_level' | 'temp_trend'
  | 'press_level' | 'press_unsteady' | 'press_trend'
  | 'energy_level' | 'energy_unsteady' | 'temp_vib_together';

interface SignalDef {
  feature: string;
  up: string;
  down: string;
}

/** One feature per signal; the words depend on the direction of the deviation. */
export const SIGNALS: Record<SignalId, SignalDef> = {
  vib_level: { feature: 'vib_mean', up: 'vibration higher than usual', down: 'vibration lower than usual' },
  vib_spikes: { feature: 'vib_peak', up: 'sharp vibration spikes', down: 'vibration peaks lower than usual' },
  vib_erratic: { feature: 'vib_std', up: 'vibration more erratic', down: 'vibration steadier than usual' },
  vib_trend: { feature: 'vib_slope', up: 'vibration rising', down: 'vibration falling' },
  temp_level: { feature: 'temp_mean', up: 'running hotter than usual', down: 'running cooler than usual' },
  temp_trend: { feature: 'temp_slope', up: 'temperature rising', down: 'temperature falling' },
  press_level: { feature: 'press_mean', up: 'pressure higher than usual', down: 'pressure lower than usual' },
  press_unsteady: { feature: 'press_std', up: 'pressure unsteady', down: 'pressure steadier than usual' },
  press_trend: { feature: 'press_slope', up: 'pressure rising', down: 'pressure falling' },
  energy_level: { feature: 'energy_mean', up: 'drawing more power than usual', down: 'drawing less power than usual' },
  energy_unsteady: { feature: 'energy_std', up: 'power draw unsteady', down: 'power draw steadier than usual' },
  temp_vib_together: { feature: 'temp_vib_corr', up: 'temperature and vibration moving together', down: 'temperature and vibration moving apart' },
};

const IDX = Object.fromEntries(FEATURE_NAMES.map((n, i) => [n, i]));

export interface Contribution {
  id: SignalId;
  /** Signed deviation in healthy standard deviations. */
  z: number;
  dir: 'up' | 'down';
  text: string;
}

function strength(z: number): string {
  const a = Math.abs(z);
  return a >= 8 ? 'far outside its healthy range' : a >= 4 ? 'well outside its healthy range' : 'outside its healthy range';
}

/** Top `n` signals by |deviation|, ignoring those within `minZ` of the healthy mean. */
export function explain(x: readonly number[], baseline: FeatureSpec['healthy_baseline'][string] | undefined, n = 3, minZ = 2.5): Contribution[] {
  if (!baseline) return [];
  const out: Contribution[] = [];
  for (const [id, def] of Object.entries(SIGNALS) as Array<[SignalId, SignalDef]>) {
    const i = IDX[def.feature]!;
    const v = x[i]!;
    if (!Number.isFinite(v)) continue;
    const z = (v - baseline.mean[i]!) / baseline.std[i]!;
    if (Math.abs(z) < minZ) continue;
    const dir = z >= 0 ? 'up' : 'down';
    const words = dir === 'up' ? def.up : def.down;
    out.push({ id, z, dir, text: `${words.charAt(0).toUpperCase() + words.slice(1)} (${strength(z)})` });
  }
  return out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).slice(0, n);
}
