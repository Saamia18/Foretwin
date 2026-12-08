/** Turns fault specs into per-sample effects on one machine. Pure. */
import { MACHINES, effectSizes } from './config';
import type { FaultSpec, FaultType, MachineId, ProgressiveFaultSpec } from './types';

export interface FaultEffects {
  heat: number;
  vibGain: number;
  vibLoad2: number;
  vibNoiseGain: number;
  impulseProb: number;
  impulseGain: number;
  pressFactor: number;
  pressNoiseGain: number;
  energyFactor: number;
  loadPin: number;
  /** Capability multiplier (max output, cooling or air delivery), 0 to 1. */
  rateFactor: number;
  /** Vibration added by a shock event, mm/s. */
  shockAdd: number;
  dropout: 'nan' | 'flatline' | null;
  /** Fault active on this sample, '' if none. */
  activeType: FaultType | '';
  /** Highest progressive severity, 0 to 1. Health index = 1 - severity. */
  severity: number;
  /** True once any progressive fault has started (state "degrading"). */
  degrading: boolean;
}

export const NO_EFFECTS: FaultEffects = {
  heat: 0, vibGain: 1, vibLoad2: 0, vibNoiseGain: 1, impulseProb: 0, impulseGain: 1,
  pressFactor: 1, pressNoiseGain: 1, energyFactor: 1, loadPin: 0, rateFactor: 1, shockAdd: 0,
  dropout: null, activeType: '', severity: 0, degrading: false,
};

/** s(t) = 0 before onset, ((t - onset) / duration)^shape after, capped at 1. */
export function severityAt(spec: ProgressiveFaultSpec, t: number): number {
  if (t < spec.onset) return 0;
  const x = Math.min(1, (t - spec.onset) / spec.duration);
  return Math.pow(x, spec.shape);
}

/** Sample at which a progressive fault reaches s = 1 and the machine fails. */
export function failureTime(spec: ProgressiveFaultSpec): number {
  return spec.onset + spec.duration;
}

/** Earliest failure time for a machine, or null if no fault on it ever fails. */
export function machineFailureTime(faults: readonly FaultSpec[], machine: MachineId): number | null {
  let best: number | null = null;
  for (const f of faults) {
    if (f.kind !== 'progressive' || f.machine !== machine) continue;
    const ft = failureTime(f);
    if (best === null || ft < best) best = ft;
  }
  return best;
}

export function effectsAt(faults: readonly FaultSpec[], machine: MachineId, t: number): FaultEffects {
  const e: FaultEffects = { ...NO_EFFECTS };
  for (const f of faults) {
    if (f.machine !== machine) continue;
    if (f.kind === 'progressive') {
      if (t < f.onset) continue;
      const s = severityAt(f, t);
      const p = effectSizes(f.type, MACHINES[machine].type);
      e.degrading = true;
      e.activeType = f.type;
      e.severity = Math.max(e.severity, s);
      e.heat += p.heat * s;
      e.vibGain *= (1 + p.vibRel * s) * Math.exp(p.vibExp * s);
      e.vibLoad2 += p.vibLoad2 * s;
      e.vibNoiseGain *= 1 + p.vibNoise * s;
      e.impulseProb = Math.max(e.impulseProb, p.impulseProb * s);
      e.impulseGain = Math.max(e.impulseGain, 1 + p.impulseGain * s);
      e.pressFactor *= 1 - p.pressDrop * s;
      e.pressNoiseGain *= 1 + p.pressNoise * s;
      e.energyFactor *= 1 + p.energyRel * s;
      e.loadPin = Math.max(e.loadPin, Math.min(1, p.loadPin * s));
      e.rateFactor *= Math.max(0, 1 - p.rateDrop * s);
    } else if (f.kind === 'shock') {
      for (const ev of f.events) {
        if (t >= ev.start && t < ev.start + ev.length) {
          e.shockAdd += ev.amplitude;
          if (!e.activeType) e.activeType = 'shock';
        }
      }
    } else {
      for (const ev of f.events) {
        if (t >= ev.start && t < ev.start + ev.length) {
          e.dropout = ev.mode;
          if (!e.activeType) e.activeType = 'sensor_dropout';
        }
      }
    }
  }
  return e;
}
