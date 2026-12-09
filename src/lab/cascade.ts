/**
 * Cascade timeline: when each machine was first affected (stopped running) after a break.
 * Pure; read from simulator run states only.
 */
import { OUTPUT } from '../sim/config';
import type { FactoryStep } from '../sim/factory';
import { MATERIAL_CHAIN } from '../sim/graph';
import type { MachineId, RunState } from '../sim/types';

export const LAST_MACHINE = MATERIAL_CHAIN[MATERIAL_CHAIN.length - 1]!;

/** Bottles packed in one sample (packer throughput x rated speed). */
export function bottlesIn(step: FactoryStep): number {
  return (step.samples.find((s) => s.machine === LAST_MACHINE)?.throughput ?? 0) * OUTPUT.ratedBottlesPerMinute;
}

/** kWh used by the whole plant in one sample (1 sample = 1 minute). */
export function kwhIn(step: FactoryStep): number {
  return step.samples.reduce((a, s) => a + (Number.isFinite(s.energy) ? s.energy : 0), 0) / 60;
}

export interface CascadeEntry {
  machine: MachineId;
  /** The first non-running state it entered: starved, blocked, tripped or failed. */
  state: Exclude<RunState, 'running'>;
  t: number;
  /** Samples after the break. */
  after: number;
  /** The machine that was broken. */
  root: boolean;
}

/** Records the first time each machine stops running at or after `origin`. Feed it steps in order. */
export class CascadeTracker {
  readonly entries: CascadeEntry[] = [];
  private seen = new Set<MachineId>();
  constructor(readonly origin: number, readonly roots: ReadonlySet<MachineId>) {}

  observe(step: FactoryStep): boolean {
    if (step.plant.t < this.origin) return false;
    let added = false;
    for (const s of step.samples) {
      if (s.runState === 'running' || this.seen.has(s.machine)) continue;
      this.seen.add(s.machine);
      this.entries.push({ machine: s.machine, state: s.runState, t: step.plant.t, after: step.plant.t - this.origin, root: this.roots.has(s.machine) });
      added = true;
    }
    return added;
  }
}

/** The cascade over a run: machines in the order they were first affected (roots first on ties). */
export function cascadeTimeline(steps: readonly FactoryStep[], origin: number, roots: Iterable<MachineId>): CascadeEntry[] {
  const tr = new CascadeTracker(origin, new Set(roots));
  for (const s of steps) tr.observe(s);
  return [...tr.entries].sort((a, b) => a.t - b.t || Number(b.root) - Number(a.root) || a.machine.localeCompare(b.machine));
}
