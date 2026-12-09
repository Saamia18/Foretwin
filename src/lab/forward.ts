/**
 * Forward-run comparison for the What-If Lab: copies of the simulator run on from the current
 * state with the same seed (the machine states carry their own noise streams), one per action.
 * Pure and deterministic; every number is from a real simulator run.
 */
import { initFactory, stepFactory, type FactoryState } from '../sim/factory';
import { repair, setLineSpeed } from '../sim/interventions';
import { MACHINE_IDS, type MachineId, type Scenario } from '../sim/types';
import { bottlesIn, kwhIn } from './cascade';

export const FORWARD = {
  slowFactor: 0.7,
  /** Stop for maintenance now: the machine is out this many samples, then repaired. */
  maintSamples: 30,
  hours: [1, 2, 4, 8] as const,
} as const;

export type LabAction = 'carry-on' | 'slow' | 'maintain';
export const ACTION_LABEL: Record<LabAction, string> = {
  'carry-on': 'Carry on',
  slow: `Slow the line (${Math.round(FORWARD.slowFactor * 100)} %)`,
  maintain: 'Stop for maintenance now',
};

export interface RunTotals {
  bottles: number;
  energyKwh: number;
  /** First failure of each machine during the run, in samples from now (0 = already failed). */
  failures: { machine: MachineId; after: number }[];
  /** The target machine's ground-truth health index at the end of the run (1 = as new). */
  targetHealthEnd: number | null;
}

export interface ActionOutcome extends RunTotals {
  action: LabAction;
  /** Bottles fewer than the fault-free reference over the same hours. */
  lostBottles: number;
}

export interface Comparison {
  from: number;
  samples: number;
  target: MachineId | null;
  reference: RunTotals;
  outcomes: ActionOutcome[];
}

/** Repairs every machine at sample t: the fault-free version of the plant from here on. */
export function cleanCopy(state: FactoryState, scenario: Scenario): { state: FactoryState; scenario: Scenario } {
  let s = state, sc = scenario;
  for (const id of MACHINE_IDS) ({ state: s, scenario: sc } = repair(s, sc, id, state.t));
  return { state: s, scenario: { ...sc, faults: [], stops: [] } };
}

/** Runs `samples` steps from `state`; `repairAt` applies a repair to a machine at a sample. */
export function runForward(
  state: FactoryState, scenario: Scenario, samples: number, target: MachineId | null, repairAt?: { machine: MachineId; t: number },
): RunTotals {
  let st = state, sc = scenario;
  let bottles = 0, energyKwh = 0;
  const failures = new Map<MachineId, number>();
  let health: number | null = null;
  for (let i = 0; i < samples; i++) {
    if (repairAt && st.t === repairAt.t) ({ state: st, scenario: sc } = repair(st, sc, repairAt.machine, st.t));
    const step = stepFactory(st, sc);
    st = step.state;
    bottles += bottlesIn(step);
    energyKwh += kwhIn(step);
    for (const s of step.samples) {
      if (s.runState === 'failed' && !failures.has(s.machine)) failures.set(s.machine, i);
      if (s.machine === target) health = s.health;
    }
  }
  return { bottles, energyKwh, failures: [...failures].map(([machine, after]) => ({ machine, after })).sort((a, b) => a.after - b.after), targetHealthEnd: health };
}

/** Compares carry on, slow the line and stop for maintenance now over the next `hours`. */
export function compareActions(state: FactoryState, scenario: Scenario, target: MachineId | null, hours: number): Comparison {
  const samples = Math.round(hours * 60);
  const t = state.t;
  const clean = cleanCopy(state, scenario);
  const reference = runForward(clean.state, clean.scenario, samples, target);
  const actions: LabAction[] = target ? ['carry-on', 'slow', 'maintain'] : ['carry-on', 'slow'];
  const outcomes = actions.map((action): ActionOutcome => {
    let sc = scenario;
    let repairAt: { machine: MachineId; t: number } | undefined;
    if (action === 'slow') sc = setLineSpeed(scenario, t, FORWARD.slowFactor);
    if (action === 'maintain' && target) {
      sc = { ...scenario, stops: [...scenario.stops, { machine: target, start: t, end: t + FORWARD.maintSamples }] };
      repairAt = { machine: target, t: t + FORWARD.maintSamples };
    }
    const r = runForward(state, sc, samples, target, repairAt);
    return { action, ...r, lostBottles: Math.max(0, reference.bottles - r.bottles) };
  });
  return { from: t, samples, target, reference, outcomes };
}

/** A fresh factory for tests and the lab: the state at sample `t` of a scenario. */
export function stateAt(seed: number, scenario: Scenario, t: number): FactoryState {
  let st = initFactory(seed, scenario);
  for (let i = 0; i < t; i++) st = stepFactory(st, scenario).state;
  return st;
}
