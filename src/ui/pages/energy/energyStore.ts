/** Energy view state: one analysed simulator run, its healthy baseline run, flags and the scheduling what-if. */
import { create } from 'zustand';
import { detectFlags, energyCost, fitBaselines, plantPower, type Baseline, type FlagInterval } from '../../../energy/analysis';
import { ENERGY_SCENARIOS, ENERGY_SEED, runSteps, type EnergyScenario } from '../../../energy/scenarios';
import { compareSchedule, type ScheduleComparison } from '../../../energy/schedule';
import type { FactoryStep } from '../../../sim/factory';
import { healthyScenario } from '../../../sim/scenario';
import type { MachineId } from '../../../sim/types';

export interface Analysis {
  steps: FactoryStep[];
  healthySteps: FactoryStep[];
  baselines: Record<MachineId, Baseline>;
  flags: FlagInterval[];
  plant: number[];
  healthyPlant: number[];
  total: { kwh: number; cost: number };
}

let healthyCache: { steps: FactoryStep[]; baselines: Record<MachineId, Baseline> } | null = null;

function analyse(name: EnergyScenario): Analysis {
  if (!healthyCache) {
    const steps = runSteps(ENERGY_SEED, healthyScenario(ENERGY_SEED));
    healthyCache = { steps, baselines: fitBaselines(steps) };
  }
  const steps = name === 'healthy' ? healthyCache.steps : runSteps(ENERGY_SEED, ENERGY_SCENARIOS[name].make(ENERGY_SEED));
  return {
    steps, healthySteps: healthyCache.steps, baselines: healthyCache.baselines,
    flags: detectFlags(steps, healthyCache.baselines),
    plant: steps.map(plantPower), healthyPlant: healthyCache.steps.map(plantPower),
    total: energyCost(steps),
  };
}

interface EnergyState {
  name: EnergyScenario;
  analysis: Analysis;
  /** Sample index shown in the 3D scene. */
  at: number;
  delays: Partial<Record<MachineId, number>>;
  schedule: ScheduleComparison | null;
  load: (name: EnergyScenario) => void;
  setAt: (i: number) => void;
  setDelay: (id: MachineId, minutes: number) => void;
  runSchedule: () => void;
}

export const useEnergy = create<EnergyState>((set, get) => ({
  name: 'mixer-overload-filler-stop',
  analysis: analyse('mixer-overload-filler-stop'),
  at: 200,
  delays: {},
  schedule: null,
  load: (name) => set({ name, analysis: analyse(name), schedule: null }),
  setAt: (at) => set({ at }),
  setDelay: (id, minutes) => set((s) => ({ delays: { ...s.delays, [id]: minutes }, schedule: null })),
  runSchedule: () => {
    const { name, delays, analysis } = get();
    set({ schedule: compareSchedule(ENERGY_SEED, ENERGY_SCENARIOS[name].make(ENERGY_SEED), delays, analysis.steps) });
  },
}));
