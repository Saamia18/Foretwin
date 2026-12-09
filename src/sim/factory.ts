/**
 * The bottling plant. Each sample: fault effects per machine -> plant propagation
 * (plant.ts: buffers, supplies, run states, root causes) -> sensor readings per machine
 * (machine.ts). The 3D scene reads only runState, throughput and edge fills from here.
 */
import { MACHINES, PLANT } from './config';
import { initDemand, stepDemand, type DemandState } from './demand';
import { effectsAt, machineFailureTime, type FaultEffects } from './faults';
import { ROLES, inboundMaterial, type EdgeId } from './graph';
import { initMachine, stepMachine, type MachineInput, type MachineState } from './machine';
import { initPlant, stepPlant, type PlantState, type PlantStep } from './plant';
import { deriveSeed } from './rng';
import { MACHINE_IDS, type HealthState, type MachineId, type Sample, type Scenario } from './types';

export interface FactoryState {
  t: number;
  demand: DemandState;
  machines: Record<MachineId, MachineState>;
  plant: PlantState;
}

/** Plant-wide values after a sample, for the scene and the twin UI. */
export interface PlantSnapshot {
  t: number;
  /** Line speed setpoint, 0 to 1. */
  lineSpeed: number;
  /** Product temperature at the filler, C. */
  productTemp: number;
  /** Compressed-air receiver pressure, bar. */
  airPressure: number;
  fillerHold: boolean;
  /** Fill of every edge, 0 to 1. */
  edges: Record<EdgeId, number>;
}

export interface FactoryStep {
  state: FactoryState;
  /** One Sample per machine, M1 to M9. */
  samples: Sample[];
  plant: PlantSnapshot;
}

/** Work a utility does, from the line's rates (see PLANT.chillerWork and compressorWork). */
function utilityWork(id: MachineId, rate: Record<MachineId, number>, lineSpeed: number): number | null {
  if (id === ROLES.chiller) return PLANT.chillerWork.base + PLANT.chillerWork.perFlow * rate[ROLES.chilledFlow];
  if (id === ROLES.airSource) return PLANT.compressorWork.base + PLANT.compressorWork.perSpeed * lineSpeed;
  return null;
}

export function initFactory(seed: number, scenario: Scenario): FactoryState {
  const demand = initDemand(seed);
  const plant = initPlant(scenario.ambient);
  const machines = {} as Record<MachineId, MachineState>;
  for (const id of MACHINE_IDS) {
    const work = id === ROLES.chiller ? PLANT.chillerWork.base + PLANT.chillerWork.perFlow * demand.level
      : id === ROLES.airSource ? PLANT.compressorWork.base + PLANT.compressorWork.perSpeed * demand.level
      : demand.level;
    machines[id] = initMachine(MACHINES[id], scenario.ambient, work, deriveSeed(seed, `machine-${id}`));
  }
  return { t: 0, demand, machines, plant };
}

export function isStopped(scenario: Scenario, id: MachineId, t: number): boolean {
  return scenario.stops.some((s) => s.machine === id && t >= s.start && t < s.end);
}

function machineInput(id: MachineId, p: PlantStep, lineSpeed: number, ambient: number, health: number, effects: FaultEffects): MachineInput {
  const rs = p.runState[id];
  const mode = rs === 'running' ? 'produce' : rs === 'starved' || rs === 'blocked' ? 'idle' : 'off';
  const work = utilityWork(id, p.rate, lineSpeed) ?? p.rate[id];
  return { mode, work, ambient, health, effects, pressure: p.pressure[id] };
}

/** Advances the plant by one sample. */
export function stepFactory(prev: FactoryState, scenario: Scenario): FactoryStep {
  const t = prev.t;
  const demand = stepDemand(prev.demand, t);
  const lineSpeed = demand.level * lineSpeedFactor(scenario, t);

  const effects = {} as Record<MachineId, FaultEffects>;
  const failed = {} as Record<MachineId, boolean>;
  const stopped = {} as Record<MachineId, boolean>;
  const rateFactor = {} as Record<MachineId, number>;
  const pressFactor = {} as Record<MachineId, number>;
  for (const id of MACHINE_IDS) {
    const e = effectsAt(scenario.faults, id, t);
    effects[id] = e;
    failed[id] = prev.machines[id].failed || 1 - e.severity <= 0;
    stopped[id] = isStopped(scenario, id, t);
    rateFactor[id] = e.rateFactor;
    pressFactor[id] = e.pressFactor;
  }

  const p = stepPlant(prev.plant, { lineSpeed, ambient: scenario.ambient, failed, stopped, rateFactor, pressFactor });

  const machines = { ...prev.machines };
  const samples: Sample[] = [];
  for (const id of MACHINE_IDS) {
    const fx = effects[id];
    const health = 1 - fx.severity;
    const step = stepMachine(MACHINES[id], prev.machines[id], machineInput(id, p, lineSpeed, scenario.ambient, health, fx));
    machines[id] = step.state;
    const isFailed = step.state.failed;
    const failAt = machineFailureTime(scenario.faults, id);
    const state: HealthState = isFailed ? 'failed' : fx.degrading ? 'degrading' : 'healthy';
    const cause = p.cause[id];
    const inE = inboundMaterial(id);
    samples.push({
      ...step.reading,
      t,
      machine: id,
      state,
      faultType: fx.activeType || (cause ? 'induced' : ''),
      ttf: failAt === null ? null : Math.max(0, failAt - t),
      health: isFailed ? 0 : health,
      throughput: p.rate[id],
      runState: p.runState[id],
      cause: cause ?? '',
      bufferIn: inE ? p.edges[inE.id] : null,
      running: step.on,
      starved: p.runState[id] === 'starved',
    });
  }
  const s = p.state;
  return {
    state: { t: t + 1, demand, machines, plant: s },
    samples,
    plant: { t, lineSpeed, productTemp: s.productTemp, airPressure: s.airPressure, fillerHold: s.fillerHold, edges: p.edges },
  };
}

/** Operator line-speed factor in force at sample t (1 when none is set). */
export function lineSpeedFactor(scenario: Scenario, t: number): number {
  let f = 1;
  let at = -Infinity;
  for (const s of scenario.speed ?? []) if (s.start <= t && s.start >= at) { f = s.factor; at = s.start; }
  return f;
}

/** Runs a whole scenario and keeps the plant snapshots too. */
export function runPlant(seed: number, scenario: Scenario): { samples: Sample[]; plant: PlantSnapshot[] } {
  let state = initFactory(seed, scenario);
  const samples: Sample[] = [];
  const plant: PlantSnapshot[] = [];
  for (let i = 0; i < scenario.length; i++) {
    const r = stepFactory(state, scenario);
    state = r.state;
    samples.push(...r.samples);
    plant.push(r.plant);
  }
  return { samples, plant };
}

/** Runs a whole scenario. Samples are time-major, machines M1 to M9 within each t. */
export function run(seed: number, scenario: Scenario): Sample[] {
  return runPlant(seed, scenario).samples;
}
