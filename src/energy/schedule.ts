/**
 * Scheduling what-if: delay chosen machines' start (they are held off from the start of the shift
 * for the chosen minutes), rerun the simulator over the same seed and compare peak demand. Pure.
 */
import { MATERIAL_CHAIN } from '../sim/graph';
import { OUTPUT } from '../sim/config';
import type { FactoryStep } from '../sim/factory';
import type { MachineId, Scenario } from '../sim/types';
import { energyCost, plantPower } from './analysis';
import { runSteps } from './scenarios';

/** Peak demand is the highest rolling mean of plant power over this many samples (15 min, as utilities bill it). */
export const DEMAND_WINDOW = 15;
export const DELAY_OPTIONS = [0, 15, 30, 60, 90, 120] as const;

export function peakDemand(steps: readonly FactoryStep[], window = DEMAND_WINDOW): { kw: number; t: number } {
  const p = steps.map(plantPower);
  let sum = 0, best = { kw: 0, t: steps[0]?.plant.t ?? 0 };
  for (let i = 0; i < p.length; i++) {
    sum += p[i]!;
    if (i >= window) sum -= p[i - window]!;
    if (i >= window - 1 && sum / window > best.kw) best = { kw: sum / window, t: steps[i]!.plant.t };
  }
  return best;
}

/** The scenario with each chosen machine held off from t = 0 for its delay (an operator stop). */
export function withStartDelays(sc: Scenario, delays: Partial<Record<MachineId, number>>): Scenario {
  const stops = Object.entries(delays)
    .filter(([, d]) => (d ?? 0) > 0)
    .map(([machine, d]) => ({ machine: machine as MachineId, start: 0, end: Math.round(d!) }));
  return stops.length ? { ...sc, stops: [...sc.stops, ...stops] } : sc;
}

export interface RunSummary { peakKw: number; peakAt: number; kwh: number; cost: number; bottles: number }

const LAST = MATERIAL_CHAIN[MATERIAL_CHAIN.length - 1]!;

export function summarize(steps: readonly FactoryStep[]): RunSummary {
  const peak = peakDemand(steps);
  const { kwh, cost } = energyCost(steps);
  const bottles = steps.reduce((p, st) => p + (st.samples.find((s) => s.machine === LAST)?.throughput ?? 0) * OUTPUT.ratedBottlesPerMinute, 0);
  return { peakKw: peak.kw, peakAt: peak.t, kwh, cost, bottles };
}

export interface ScheduleComparison { base: RunSummary; shifted: RunSummary; deltaPeakKw: number; delays: Partial<Record<MachineId, number>> }

export function compareSchedule(seed: number, sc: Scenario, delays: Partial<Record<MachineId, number>>, baseSteps?: readonly FactoryStep[]): ScheduleComparison {
  const base = summarize(baseSteps ?? runSteps(seed, sc));
  const shifted = summarize(runSteps(seed, withStartDelays(sc, delays)));
  return { base, shifted, deltaPeakKw: shifted.peakKw - base.peakKw, delays };
}
