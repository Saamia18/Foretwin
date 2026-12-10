/**
 * The live simulator, pure: a seeded factory, a clock and the latest step. The browser store
 * (liveSim.ts) drives it from requestAnimationFrame by passing elapsed milliseconds.
 * toSceneData() maps a step to what the 3D scene reads: run state, throughput, edge fills,
 * product temperature and air pressure. No React, no randomness of its own.
 */
import { CHANNEL_SPECS, SIM } from '../sim/config';
import { advance, createClock, setPaused, setSpeed, type ClockState, type Speed } from '../sim/clock';
import { initFactory, stepFactory, type FactoryState, type FactoryStep } from '../sim/factory';
import { machineFailureTime } from '../sim/faults';
import { namedScenario, NAMED_SCENARIOS, type ScenarioName } from '../sim/scenario';
import { injectFault, repair, stopNow } from '../sim/interventions';
import { MACHINE_IDS, type FaultType, type MachineId, type Scenario } from '../sim/types';
import type { EdgeVisuals, MachineVisuals, PlantVisual, SceneStatus } from '../three/types';

export const LIVE_SEED = 7;
/** Warm-up samples for a healthy shift, so buffers have settled when the view opens. */
const HEALTHY_WARMUP = 60;
/** Gradual faults start this many samples before the failure, so the end of the decline is live. */
const GRADUAL_LEAD = 40;

export interface LiveScene {
  machines: MachineVisuals;
  edges: EdgeVisuals;
  plant: PlantVisual;
}

export interface LiveCore {
  name: ScenarioName;
  seed: number;
  scenario: Scenario;
  state: FactoryState;
  last: FactoryStep;
  clock: ClockState;
  /** Every warm-up sample from t = 0, ending with `last`: the charts and the monitor start with history. */
  warm: FactoryStep[];
}

export function isScenarioName(s: string | null | undefined): s is ScenarioName {
  return !!s && s in NAMED_SCENARIOS;
}

/** Sample to start the live view at: the stop for sudden faults, shortly before failure for gradual ones. */
export function startSample(scenario: Scenario): number {
  const f = scenario.faults[0];
  if (!f) return HEALTHY_WARMUP;
  const failAt = machineFailureTime(scenario.faults, f.machine);
  if (failAt === null) return HEALTHY_WARMUP;
  const sudden = f.kind === 'progressive' && f.duration <= 5;
  return Math.max(1, sudden ? failAt : failAt - GRADUAL_LEAD);
}

export function createCore(name: ScenarioName = 'healthy', seed = LIVE_SEED, speed: Speed = 1): LiveCore {
  // Live runs are open-ended: the scenario's length only bounds where its fault may start.
  const scenario = namedScenario(name, seed);
  let state = initFactory(seed, scenario);
  let last = stepFactory(state, scenario);
  state = last.state;
  const warm = [last];
  // The first published sample is the start sample itself (for a sudden fault, the stop).
  for (let i = 1; i <= startSample(scenario); i++) {
    last = stepFactory(state, scenario);
    state = last.state;
    warm.push(last);
  }
  return { name, seed, scenario, state, last, clock: createClock(speed), warm };
}

/**
 * Advances by real elapsed time; returns the same object when no sample was due.
 * onStep sees every sample, so history and the event log miss nothing at 30x.
 */
export function tickCore(core: LiveCore, elapsedMs: number, onStep?: (step: FactoryStep) => void): LiveCore {
  const { clock, steps } = advance(core.clock, elapsedMs);
  if (!steps) return clock === core.clock ? core : { ...core, clock };
  let { state, last } = core;
  for (let i = 0; i < steps; i++) {
    last = stepFactory(state, core.scenario);
    state = last.state;
    onStep?.(last);
  }
  return { ...core, state, last, clock };
}

/** Operator actions, applied from the next sample on (see sim/interventions.ts). */
export const stopCore = (c: LiveCore, id: MachineId): LiveCore => ({ ...c, scenario: stopNow(c.scenario, id, c.state.t) });
export const injectCore = (c: LiveCore, id: MachineId, type: FaultType, severity: number): LiveCore => ({
  ...c,
  scenario: injectFault(c.scenario, id, type, c.state.t, severity),
});
export function repairCore(c: LiveCore, id: MachineId): LiveCore {
  const r = repair(c.state, c.scenario, id, c.state.t);
  return { ...c, state: r.state, scenario: r.scenario };
}

export const pauseCore = (c: LiveCore, paused: boolean): LiveCore => ({ ...c, clock: setPaused(c.clock, paused) });
export const speedCore = (c: LiveCore, speed: Speed): LiveCore => ({ ...c, clock: setSpeed(c.clock, speed) });

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** Failed = critical, tripped = stopped, otherwise the monitor's alert level (normal without models). */
function statusOf(runState: string, alert: SceneStatus = 'normal'): SceneStatus {
  if (runState === 'failed') return 'critical';
  if (runState === 'tripped') return 'stopped';
  return alert;
}

export function toSceneData(step: FactoryStep, alerts?: Partial<Record<MachineId, SceneStatus>> | null): LiveScene {
  const machines = {} as MachineVisuals;
  for (const s of step.samples) {
    const spec = CHANNEL_SPECS[s.machine];
    const own = s.faultType && s.faultType !== 'induced' ? s.faultType : '';
    machines[s.machine] = {
      status: statusOf(s.runState, alerts?.[s.machine]),
      runState: s.runState,
      throughput: clamp01(s.throughput),
      heat: clamp01((s.temp - spec.temp.nominal) / (spec.temp.limit - spec.temp.nominal)),
      vibration: clamp01((s.vib - spec.vib.nominal) / (spec.vib.limit - spec.vib.nominal)),
      ownFault: own,
      ratio: { temp: s.temp / spec.temp.nominal, vib: s.vib / spec.vib.nominal, press: s.press / spec.press.nominal, energy: s.energy / spec.energy.nominal },
    };
  }
  for (const id of MACHINE_IDS) if (!machines[id]) throw new Error(`toSceneData: no sample for ${id}`);
  const edges = {} as EdgeVisuals;
  for (const [id, fill] of Object.entries(step.plant.edges)) edges[id as keyof EdgeVisuals] = { fill: clamp01(fill) };
  return {
    machines,
    edges,
    plant: { t: step.plant.t, productTemp: step.plant.productTemp, airPressure: step.plant.airPressure, lineSpeed: step.plant.lineSpeed },
  };
}

export const SPEEDS = SIM.speeds;
