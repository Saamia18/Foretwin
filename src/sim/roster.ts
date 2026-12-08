/**
 * The nine machines of the simplified bottling plant. Every number is an illustrative
 * value chosen to look plausible, not taken from any real plant. docs/sim-spec.md
 * section 5 lists them in tables.
 */
import { EPISODIC, TYPE_FAULTS } from './faultCatalog';
import type { FaultType, MachineId, MachineType, Zone } from './types';

export interface MachineConfig {
  id: MachineId;
  name: string;
  /** Short label for tight spaces. */
  short: string;
  zone: Zone;
  type: MachineType;
  /** Machine load = work x loadScale (+ jitter) while producing. */
  loadScale: number;
  /** Load while powered but starved or blocked (motors idling, mixer agitator still turning). */
  idleLoad: number;
  /** Temperature target = ambient + kLoad * load + fault heat; first-order lag with time constant tau (samples). */
  temp: { tau: number; kLoad: number; noise: number; what: string };
  /** Vibration RMS = base + kLoad * load, before fault gains. Noise = noiseRel * v + noiseAbs. */
  vib: { base: number; kLoad: number; noiseRel: number; noiseAbs: number };
  /** Pressure = base + kLoad * load; oil pressure also falls by tempCoef per C above the nominal temperature. */
  press: { base: number; kLoad: number; tempCoef: number; noiseRel: number; what: string };
  /** Power (kW) = base + kLoad * load^2. */
  energy: { base: number; kLoad: number; noiseRel: number };
  faults: readonly FaultType[];
}

type Params = Omit<MachineConfig, 'faults'>;

function machine(p: Params): MachineConfig {
  return { ...p, faults: [...TYPE_FAULTS[p.type], ...EPISODIC] };
}

export const MACHINES: Record<MachineId, MachineConfig> = {
  M1: machine({
    id: 'M1', name: 'Syrup mixer', short: 'Mixer', zone: 'preparation', type: 'mixer', loadScale: 1, idleLoad: 0.4,
    temp: { tau: 25, kLoad: 30, noise: 0.3, what: 'agitator motor housing' },
    vib: { base: 1.0, kLoad: 1.2, noiseRel: 0.04, noiseAbs: 0.03 },
    press: { base: 2.6, kLoad: -0.3, tempCoef: 0, noiseRel: 0.012, what: 'water inlet line pressure' },
    energy: { base: 0.6, kLoad: 4.4, noiseRel: 0.02 },
  }),
  M2: machine({
    id: 'M2', name: 'Transfer pump', short: 'Pump', zone: 'preparation', type: 'pump', loadScale: 0.9, idleLoad: 0.1,
    temp: { tau: 10, kLoad: 22, noise: 0.25, what: 'pump bearing housing' },
    vib: { base: 1.3, kLoad: 1.4, noiseRel: 0.05, noiseAbs: 0.03 },
    press: { base: 1.0, kLoad: 2.0, tempCoef: 0, noiseRel: 0.015, what: 'discharge pressure' },
    energy: { base: 0.4, kLoad: 3.0, noiseRel: 0.02 },
  }),
  M3: machine({
    id: 'M3', name: 'Chiller', short: 'Chiller', zone: 'preparation', type: 'chiller', loadScale: 1, idleLoad: 0.3,
    temp: { tau: 20, kLoad: 45, noise: 0.35, what: 'refrigerant compressor discharge' },
    vib: { base: 1.2, kLoad: 1.3, noiseRel: 0.04, noiseAbs: 0.03 },
    press: { base: 8.5, kLoad: 4.0, tempCoef: 0, noiseRel: 0.012, what: 'refrigerant discharge pressure' },
    energy: { base: 2.0, kLoad: 12, noiseRel: 0.02 },
  }),
  M4: machine({
    id: 'M4', name: 'Rotary filler', short: 'Filler', zone: 'line', type: 'filler', loadScale: 1, idleLoad: 0.2,
    temp: { tau: 30, kLoad: 26, noise: 0.3, what: 'carousel drive housing' },
    vib: { base: 0.8, kLoad: 1.1, noiseRel: 0.04, noiseAbs: 0.03 },
    press: { base: 1.2, kLoad: 0.6, tempCoef: 0, noiseRel: 0.012, what: 'product bowl pressure' },
    energy: { base: 1.2, kLoad: 5.5, noiseRel: 0.02 },
  }),
  M5: machine({
    id: 'M5', name: 'Capper', short: 'Capper', zone: 'line', type: 'capper', loadScale: 1, idleLoad: 0.15,
    temp: { tau: 20, kLoad: 24, noise: 0.3, what: 'capping head drive' },
    vib: { base: 0.9, kLoad: 1.2, noiseRel: 0.04, noiseAbs: 0.03 },
    press: { base: 7.0, kLoad: 0, tempCoef: 0, noiseRel: 0.01, what: 'supply air pressure at the capper' },
    energy: { base: 0.4, kLoad: 2.2, noiseRel: 0.02 },
  }),
  M6: machine({
    id: 'M6', name: 'Labeller', short: 'Labeller', zone: 'line', type: 'labeller', loadScale: 1, idleLoad: 0.15,
    temp: { tau: 20, kLoad: 20, noise: 0.25, what: 'label drum drive' },
    vib: { base: 0.6, kLoad: 0.9, noiseRel: 0.04, noiseAbs: 0.02 },
    press: { base: 2.0, kLoad: 0.5, tempCoef: 0, noiseRel: 0.015, what: 'glue line pressure' },
    energy: { base: 0.3, kLoad: 1.6, noiseRel: 0.02 },
  }),
  M7: machine({
    id: 'M7', name: 'Case packer', short: 'Packer', zone: 'line', type: 'packer', loadScale: 1, idleLoad: 0.15,
    temp: { tau: 20, kLoad: 22, noise: 0.3, what: 'gantry drive' },
    vib: { base: 1.0, kLoad: 1.4, noiseRel: 0.04, noiseAbs: 0.03 },
    press: { base: 7.0, kLoad: 0, tempCoef: 0, noiseRel: 0.01, what: 'supply air pressure at the packer' },
    energy: { base: 0.5, kLoad: 2.8, noiseRel: 0.02 },
  }),
  M8: machine({
    id: 'M8', name: 'Conveyor drive', short: 'Conveyor', zone: 'utilities', type: 'conveyor', loadScale: 1, idleLoad: 0.1,
    temp: { tau: 30, kLoad: 34, noise: 0.3, what: 'gearbox casing' },
    vib: { base: 0.9, kLoad: 1.3, noiseRel: 0.04, noiseAbs: 0.03 },
    press: { base: 1.6, kLoad: 0.4, tempCoef: 0.006, noiseRel: 0.012, what: 'gearbox lube-oil pressure' },
    energy: { base: 0.5, kLoad: 2.0, noiseRel: 0.02 },
  }),
  M9: machine({
    id: 'M9', name: 'Air compressor', short: 'Compressor', zone: 'utilities', type: 'compressor', loadScale: 1, idleLoad: 0.25,
    temp: { tau: 20, kLoad: 55, noise: 0.35, what: 'compressor discharge' },
    vib: { base: 1.6, kLoad: 1.6, noiseRel: 0.04, noiseAbs: 0.03 },
    press: { base: 7.0, kLoad: 0, tempCoef: 0, noiseRel: 0.012, what: 'receiver air pressure' },
    energy: { base: 2.5, kLoad: 8, noiseRel: 0.02 },
  }),
};

export function machinesOfType(type: MachineType): MachineId[] {
  return (Object.keys(MACHINES) as MachineId[]).filter((id) => MACHINES[id].type === type);
}
