/** Dataset plan and CSV formatting. Pure; the file writing lives in scripts/gen-dataset.ts. */
import { DATASET, EPISODIC, MACHINES, TYPE_FAULTS, faultMode } from './config';
import { Rng, deriveSeed } from './rng';
import { faultScenario, healthyScenario, stopScenario } from './scenario';
import { MACHINE_IDS, type FaultType, type MachineId, type Sample, type Scenario } from './types';

export const CSV_COLUMNS = [
  'run_id', 'seed', 't', 'machine', 'temp', 'vib', 'press', 'energy', 'load', 'state', 'fault_type', 'ttf',
  'run_state', 'throughput', 'buffer_in_pct', 'cause_machine',
] as const;
export const CSV_HEADER = CSV_COLUMNS.join(',');

/** healthy: no faults. fault: one gradual or episodic fault. sudden / stop: cascade runs. */
export type RunKind = 'healthy' | 'fault' | 'sudden' | 'stop';

export interface RunPlan {
  runId: string;
  seed: number;
  kind: RunKind;
  faultType: FaultType | null;
  machine: MachineId | null;
}

type Job = Omit<RunPlan, 'runId' | 'seed'>;

export function seedRange([lo, hi]: readonly [number, number]): number[] {
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

/**
 * Single-fault jobs. Two in three are gradual, round-robin over every (machine, gradual fault)
 * pair, interleaved by machine; so 20 gradual runs already cover every pair once. The rest are
 * episodic: machines round-robin, sensor_dropout and shock alternating.
 */
function faultJobs(n: number): Job[] {
  const pairs: Array<[MachineId, FaultType]> = [];
  const gradual = (m: MachineId) => TYPE_FAULTS[MACHINES[m].type].filter((f) => faultMode(f) === 'gradual');
  const rounds = Math.max(...MACHINE_IDS.map((m) => gradual(m).length));
  for (let r = 0; r < rounds; r++) for (const m of MACHINE_IDS) if (gradual(m)[r]) pairs.push([m, gradual(m)[r]!]);
  const jobs: Job[] = [];
  let g = 0;
  let e = 0;
  for (let i = 0; i < n; i++) {
    if (i % 3 === 2) {
      jobs.push({ kind: 'fault', faultType: EPISODIC[e % EPISODIC.length]!, machine: MACHINE_IDS[e % MACHINE_IDS.length]! });
      e++;
    } else {
      const [m, f] = pairs[g % pairs.length]!;
      jobs.push({ kind: 'fault', faultType: f, machine: m });
      g++;
    }
  }
  return jobs;
}

/** Cascade jobs: alternate sudden faults (round-robin over machine/fault pairs) and operator stops (machines round-robin). */
function cascadeJobs(n: number): Job[] {
  const sudden: Array<[MachineId, FaultType]> = [];
  for (const m of MACHINE_IDS) for (const f of TYPE_FAULTS[MACHINES[m].type]) if (faultMode(f) === 'sudden') sudden.push([m, f]);
  const jobs: Job[] = [];
  for (let i = 0; i < n; i++) {
    const j = Math.floor(i / 2);
    if (i % 2 === 0) {
      const [m, f] = sudden[j % sudden.length]!;
      jobs.push({ kind: 'sudden', faultType: f, machine: m });
    } else {
      jobs.push({ kind: 'stop', faultType: null, machine: MACHINE_IDS[j % MACHINE_IDS.length]! });
    }
  }
  return jobs;
}

/**
 * About 30% healthy runs, 20% cascade runs (sudden faults and operator stops) and the
 * rest single gradual or episodic faults covering every machine and fault type. The assignment
 * is shuffled deterministically across seeds.
 */
export function planRuns(split: string, seeds: readonly number[]): RunPlan[] {
  const nHealthy = Math.round(seeds.length * DATASET.healthyFraction);
  const nCascade = Math.round(seeds.length * DATASET.cascadeFraction);
  const jobs: Job[] = [
    ...Array.from({ length: nHealthy }, (): Job => ({ kind: 'healthy', faultType: null, machine: null })),
    ...cascadeJobs(nCascade),
    ...faultJobs(seeds.length - nHealthy - nCascade),
  ];
  const rng = new Rng(deriveSeed(DATASET.planSeed, split));
  for (let i = jobs.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [jobs[i], jobs[j]] = [jobs[j]!, jobs[i]!];
  }
  return seeds.map((seed, i) => ({ runId: `${split}-${seed}`, seed, ...jobs[i]! }));
}

export function scenarioFor(plan: RunPlan, length?: number): Scenario {
  if (plan.kind === 'stop' && plan.machine) return stopScenario(plan.seed, plan.machine, length);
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
    s.runState, fmt(s.throughput, 3), fmt(s.bufferIn === null ? null : s.bufferIn * 100, 1), s.cause,
  ].join(',');
}
