/** Runs the Energy view can analyse: real simulator scenarios, all on the same seed. */
import { SIM } from '../sim/config';
import { initFactory, stepFactory, type FactoryStep } from '../sim/factory';
import { faultScenario, healthyScenario, namedScenario } from '../sim/scenario';
import type { Scenario } from '../sim/types';

export const ENERGY_SEED = 7;

export const ENERGY_SCENARIOS = {
  healthy: { label: 'Healthy shift', make: (s: number) => healthyScenario(s) },
  'mixer-overload': { label: 'Mixer overload (gradual)', make: (s: number) => faultScenario(s, 'overload', 'M1') },
  'belt-overload': { label: 'Conveyor belt overload (gradual)', make: (s: number) => faultScenario(s, 'belt_overload', 'M8') },
  'mixer-overload-filler-stop': {
    label: 'Mixer overload, then the filler stops',
    make: (s: number): Scenario => ({ ...faultScenario(s, 'overload', 'M1'), stops: [{ machine: 'M4', start: 150, end: 260 }] }),
  },
  'compressor-air-loss': { label: 'Compressor air leak (gradual)', make: (s: number) => namedScenario('compressor-air-loss', s) },
} as const;
export type EnergyScenario = keyof typeof ENERGY_SCENARIOS;

/** Every step of a scenario from t = 0. */
export function runSteps(seed: number, sc: Scenario, length = sc.length ?? SIM.runLength): FactoryStep[] {
  let st = initFactory(seed, sc);
  const out: FactoryStep[] = [];
  for (let i = 0; i < length; i++) { const s = stepFactory(st, sc); st = s.state; out.push(s); }
  return out;
}
