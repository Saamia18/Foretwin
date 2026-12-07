/**
 * The four-machine line. A failed or stopped machine starves everything downstream
 * (throughput 0, downstream machines idle at zero load). No buffers, no blocking upstream.
 */
import { LINE_ORDER, MACHINES } from './config';
import { initDemand, stepDemand, type DemandState } from './demand';
import { effectsAt, machineFailureTime } from './faults';
import { initMachine, stepMachine, type MachineState } from './machine';
import { deriveSeed } from './rng';
import type { HealthState, MachineId, Sample, Scenario } from './types';

export interface FactoryState {
  t: number;
  demand: DemandState;
  machines: Record<MachineId, MachineState>;
}

export function initFactory(seed: number, scenario: Scenario): FactoryState {
  const demand = initDemand(seed);
  const machines = {} as Record<MachineId, MachineState>;
  for (const id of LINE_ORDER) {
    machines[id] = initMachine(MACHINES[id], scenario.ambient, demand.level, deriveSeed(seed, `machine-${id}`));
  }
  return { t: 0, demand, machines };
}

function isStopped(scenario: Scenario, id: MachineId, t: number): boolean {
  return scenario.stops.some((s) => s.machine === id && t >= s.start && t < s.end);
}

/** Advances the line by one sample. Returns one Sample per machine, upstream first. */
export function stepFactory(prev: FactoryState, scenario: Scenario): { state: FactoryState; samples: Sample[] } {
  const t = prev.t;
  const demand = stepDemand(prev.demand, t);
  const machines = { ...prev.machines };
  const samples: Sample[] = [];
  let upstreamDown = false;

  for (const id of LINE_ORDER) {
    const effects = effectsAt(scenario.faults, id, t);
    const health = 1 - effects.severity;
    const enabled = !isStopped(scenario, id, t);
    const step = stepMachine(MACHINES[id], prev.machines[id], {
      demand: demand.level,
      enabled,
      starved: upstreamDown,
      ambient: scenario.ambient,
      health,
      effects,
    });
    machines[id] = step.state;
    const failed = step.state.failed;
    const down = failed || !enabled;
    const failAt = machineFailureTime(scenario.faults, id);
    const state: HealthState = failed ? 'failed' : effects.degrading ? 'degrading' : 'healthy';
    samples.push({
      ...step.reading,
      t,
      machine: id,
      state,
      faultType: effects.activeType,
      ttf: failAt === null ? null : Math.max(0, failAt - t),
      health: failed ? 0 : health,
      throughput: down || upstreamDown ? 0 : step.reading.load,
      running: step.on,
      starved: upstreamDown,
    });
    upstreamDown = upstreamDown || down;
  }
  return { state: { t: t + 1, demand, machines }, samples };
}

/** Runs a whole scenario. Samples are time-major, machines upstream first within each t. */
export function run(seed: number, scenario: Scenario): Sample[] {
  let state = initFactory(seed, scenario);
  const out: Sample[] = [];
  for (let i = 0; i < scenario.length; i++) {
    const r = stepFactory(state, scenario);
    state = r.state;
    out.push(...r.samples);
  }
  return out;
}
