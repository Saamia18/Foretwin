/** Builds scenarios with randomised fault parameters. Same seed, same scenario. */
import { DATASET, DROPOUT_PROFILE, FAULT_PROFILES, MACHINES, SHOCK_PROFILE, SIM } from './config';
import { Rng, deriveSeed } from './rng';
import type { DropoutEvent, FaultSpec, FaultType, MachineId, Scenario, ShockEvent } from './types';

function ambientFor(rng: Rng): number {
  return Math.round(rng.range(...SIM.ambientRange) * 10) / 10;
}

export function healthyScenario(seed: number, length: number = SIM.runLength): Scenario {
  const rng = new Rng(deriveSeed(seed, 'scenario'));
  return { length, ambient: ambientFor(rng), faults: [], stops: [] };
}

/** Splits [margin, length - margin) into n slots and picks one start per slot, so events never overlap. */
function spreadStarts(rng: Rng, n: number, length: number, maxLen: number): number[] {
  const lo = 30;
  const hi = length - maxLen - 10;
  const slot = (hi - lo) / n;
  return Array.from({ length: n }, (_, i) => Math.floor(lo + i * slot + rng.next() * (slot - maxLen)));
}

export function makeFault(rng: Rng, type: FaultType, machine: MachineId, length: number): FaultSpec {
  if (!MACHINES[machine].faults.includes(type)) {
    throw new Error(`${type} does not apply to ${machine} (${MACHINES[machine].name})`);
  }
  if (type === 'sensor_dropout') {
    const n = rng.int(...DROPOUT_PROFILE.episodes);
    const starts = spreadStarts(rng, n, length, DROPOUT_PROFILE.length[1]);
    const events: DropoutEvent[] = starts.map((start) => ({
      start,
      length: rng.int(...DROPOUT_PROFILE.length),
      mode: rng.next() < DROPOUT_PROFILE.nanShare ? 'nan' : 'flatline',
    }));
    return { kind: 'dropout', type, machine, events };
  }
  if (type === 'shock') {
    const n = rng.int(...SHOCK_PROFILE.events);
    const starts = spreadStarts(rng, n, length, SHOCK_PROFILE.length[1]);
    const events: ShockEvent[] = starts.map((start) => ({
      start,
      length: rng.int(...SHOCK_PROFILE.length),
      amplitude: Math.round(rng.range(...SHOCK_PROFILE.amplitude) * 100) / 100,
    }));
    return { kind: 'shock', type, machine, events };
  }
  const p = FAULT_PROFILES[type];
  return {
    kind: 'progressive',
    type,
    machine,
    onset: rng.int(...p.onset),
    duration: rng.int(...p.duration),
    shape: Math.round(rng.range(...p.shape) * 100) / 100,
  };
}

export function faultScenario(seed: number, type: FaultType, machine: MachineId, length: number = SIM.runLength): Scenario {
  const base = healthyScenario(seed, length);
  const rng = new Rng(deriveSeed(seed, 'fault'));
  return { ...base, faults: [makeFault(rng, type, machine, length)] };
}

/** An operator stop on one machine; everything else healthy. */
export function stopScenario(seed: number, machine: MachineId, length: number = SIM.runLength): Scenario {
  const base = healthyScenario(seed, length);
  const rng = new Rng(deriveSeed(seed, 'stop'));
  const start = Math.min(rng.int(...DATASET.stopStart), Math.max(0, length - 40));
  const end = Math.min(length, start + rng.int(...DATASET.stopLength));
  return { ...base, stops: [{ machine, start, end }] };
}

/** Named scenarios for the live twin, the what-if lab and tests. */
export const NAMED_SCENARIOS = {
  healthy: { label: 'Healthy shift', fault: null },
  'filler-stop': { label: 'Filler bearing seizure (sudden)', fault: { type: 'bearing_seizure', machine: 'M4' } },
  'capper-jam': { label: 'Capper jam (sudden)', fault: { type: 'capper_jam', machine: 'M5' } },
  'chiller-failure': { label: 'Chiller refrigerant leak (gradual)', fault: { type: 'refrigerant_leak', machine: 'M3' } },
  'conveyor-drive-pitting': { label: 'Conveyor gearbox pinion pitting (gradual)', fault: { type: 'pinion_pitting', machine: 'M8' } },
  'compressor-air-loss': { label: 'Compressor air leak (gradual)', fault: { type: 'air_leak', machine: 'M9' } },
} as const satisfies Record<string, { label: string; fault: { type: FaultType; machine: MachineId } | null }>;
export type ScenarioName = keyof typeof NAMED_SCENARIOS;

export function namedScenario(name: ScenarioName, seed: number, length: number = SIM.runLength): Scenario {
  const f = NAMED_SCENARIOS[name].fault;
  return f ? faultScenario(seed, f.type, f.machine, length) : healthyScenario(seed, length);
}
