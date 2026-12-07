/** Dataset plan and CSV formatting. Pure; the file writing lives in scripts/gen-dataset.ts. */
import { DATASET, MACHINES, LINE_ORDER } from './config';
import { Rng, deriveSeed } from './rng';
import { faultScenario, healthyScenario } from './scenario';
import { FAULT_TYPES, type FaultType, type MachineId, type Sample, type Scenario } from './types';

export const CSV_COLUMNS = [
  'run_id', 'seed', 't', 'machine', 'temp', 'vib', 'press', 'energy', 'load', 'state', 'fault_type', 'ttf',
] as const;
export const CSV_HEADER = CSV_COLUMNS.join(',');

export interface RunPlan {
  runId: string;
  seed: number;
  faultType: FaultType | null;
  machine: MachineId | null;
}

export function seedRange([lo, hi]: readonly [number, number]): number[] {
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

/**
 * ~40% healthy runs; the rest get one fault each, fault types round-robin (so they
 * are spread evenly) and machines round-robin within each type's eligible machines.
 * The assignment is then shuffled deterministically across seeds.
 */
export function planRuns(split: string, seeds: readonly number[], healthyFraction = DATASET.healthyFraction): RunPlan[] {
  const nHealthy = Math.round(seeds.length * healthyFraction);
  const used: Partial<Record<FaultType, number>> = {};
  const jobs: Array<{ faultType: FaultType | null; machine: MachineId | null }> = [];
  for (let i = 0; i < nHealthy; i++) jobs.push({ faultType: null, machine: null });
  for (let i = 0; i < seeds.length - nHealthy; i++) {
    const type = FAULT_TYPES[i % FAULT_TYPES.length]!;
    const eligible = LINE_ORDER.filter((m) => MACHINES[m].faults.includes(type));
    const k = used[type] ?? 0;
    used[type] = k + 1;
    jobs.push({ faultType: type, machine: eligible[k % eligible.length]! });
  }
  const rng = new Rng(deriveSeed(DATASET.planSeed, split));
  for (let i = jobs.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [jobs[i], jobs[j]] = [jobs[j]!, jobs[i]!];
  }
  return seeds.map((seed, i) => ({ runId: `${split}-${seed}`, seed, ...jobs[i]! }));
}

export function scenarioFor(plan: RunPlan, length?: number): Scenario {
  return plan.faultType && plan.machine
    ? faultScenario(plan.seed, plan.faultType, plan.machine, length)
    : healthyScenario(plan.seed, length);
}

/** Fixed decimals; NaN and null become an empty field. */
export function fmt(v: number | null, decimals: number): string {
  if (v === null || !Number.isFinite(v)) return '';
  const s = v.toFixed(decimals);
  return s === `-${(0).toFixed(decimals)}` ? s.slice(1) : s;
}

export function sampleToCsvRow(runId: string, seed: number, s: Sample): string {
  return [
    runId, seed, s.t, s.machine,
    fmt(s.temp, 2), fmt(s.vib, 3), fmt(s.press, 3), fmt(s.energy, 3), fmt(s.load, 3),
    s.state, s.faultType, s.ttf === null ? '' : s.ttf,
  ].join(',');
}
