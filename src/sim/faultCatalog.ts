/**
 * Which faults each machine type can get, whether each is gradual, sudden or episodic,
 * and the effect sizes at full severity. Illustrative numbers, not measured.
 * docs/sim-spec.md section 6 explains each one.
 */
import type { EpisodicFault, FaultMode, FaultType, MachineType, ProgressiveFault } from './types';

type Range = readonly [number, number];

export const EPISODIC: readonly EpisodicFault[] = ['sensor_dropout', 'shock'];

/** Faults that make sense for each type. Every type also gets the two episodic faults. */
export const TYPE_FAULTS: Record<MachineType, readonly ProgressiveFault[]> = {
  mixer: ['agitator_unbalance', 'overload', 'overheating'],
  pump: ['cavitation', 'filter_clog', 'bearing_wear', 'pressure_drop'],
  chiller: ['refrigerant_leak', 'fan_unbalance', 'overheating'],
  filler: ['bearing_wear', 'valve_sticking', 'bearing_seizure'],
  capper: ['chuck_wear', 'capper_jam'],
  labeller: ['bearing_wear'],
  packer: ['air_leak', 'packer_jam'],
  conveyor: ['bearing_wear', 'pinion_pitting', 'belt_overload', 'belt_snap'],
  compressor: ['air_leak', 'overheating'],
};

/**
 * Effect sizes at full severity (s = 1). Each effect scales with s:
 *  heat        +heat * s  C added to the temperature target
 *  vibRel      vibration x (1 + vibRel * s)
 *  vibExp      vibration x exp(vibExp * s)          (bearing wear: exponential growth)
 *  vibLoad2    vibration + vibLoad2 * s * load^2   (unbalance: centrifugal force)
 *  vibNoise    vibration noise x (1 + vibNoise * s)
 *  impulseProb chance per sample of an impulse = impulseProb * s
 *  impulseGain impulse multiplies vibration by 1 + impulseGain * s
 *  pressDrop   pressure x (1 - pressDrop * s)
 *  pressNoise  pressure noise x (1 + pressNoise * s)
 *  energyRel   power x (1 + energyRel * s)
 *  loadPin     load pulled towards 1 by min(1, loadPin * s)
 *  rateDrop    capability (max output, cooling or air delivery) x (1 - rateDrop * s)
 */
export interface FaultEffectSizes {
  heat: number;
  vibRel: number;
  vibExp: number;
  vibLoad2: number;
  vibNoise: number;
  impulseProb: number;
  impulseGain: number;
  pressDrop: number;
  pressNoise: number;
  energyRel: number;
  loadPin: number;
  rateDrop: number;
}

export interface ProgressiveProfile extends FaultEffectSizes {
  mode: Exclude<FaultMode, 'episodic'>;
  onset: Range;
  duration: Range;
  shape: Range;
  /** Plain-language description for docs and the UI. */
  what: string;
}

const NONE: FaultEffectSizes = {
  heat: 0, vibRel: 0, vibExp: 0, vibLoad2: 0, vibNoise: 0, impulseProb: 0,
  impulseGain: 0, pressDrop: 0, pressNoise: 0, energyRel: 0, loadPin: 0, rateDrop: 0,
};

const GRADUAL_SLOW = { mode: 'gradual', onset: [40, 150], duration: [200, 320] } as const;
const GRADUAL = { mode: 'gradual', onset: [60, 190], duration: [150, 280] } as const;
/** Sudden: a 2 to 3 sample ramp (the stop itself), anywhere in the run with time left to watch the cascade. */
const SUDDEN = { mode: 'sudden', onset: [60, 300], duration: [2, 3], shape: [1, 1] } as const;

/**
 * Every gradual fault degrades for at least 140 samples (> riskHorizon), and onset + duration
 * stays below runLength so every failure lands inside the run (config.test.ts checks both).
 */
export const FAULT_PROFILES: Record<ProgressiveFault, ProgressiveProfile> = {
  bearing_wear: { ...NONE, ...GRADUAL_SLOW, shape: [1.6, 2.4], vibExp: 1.6, heat: 9, energyRel: 0.12, what: 'rolling-bearing wear' },
  overheating: { ...NONE, ...GRADUAL, shape: [1, 1.4], heat: 42, energyRel: 0.06, what: 'cooling loss, winding or discharge overheating' },
  pressure_drop: { ...NONE, ...GRADUAL, shape: [1, 1.5], pressDrop: 0.55, heat: 3, rateDrop: 0.3, what: 'seal or impeller wear, discharge pressure falls' },
  overload: { ...NONE, ...GRADUAL, shape: [1, 1.3], loadPin: 4, heat: 22, vibRel: 0.6, energyRel: 0.35, what: 'agitator overload (thick batch, dragging seal)' },
  agitator_unbalance: { ...NONE, ...GRADUAL_SLOW, shape: [1.2, 1.8], vibLoad2: 4, what: 'agitator paddle imbalance; force grows with speed squared' },
  cavitation: {
    ...NONE, ...GRADUAL, shape: [1, 1.5], pressDrop: 0.35, pressNoise: 7, vibNoise: 4, impulseProb: 0.1, impulseGain: 1.2,
    energyRel: -0.3, rateDrop: 0.35, what: 'vapour bubbles collapsing at the impeller, or running dry',
  },
  filter_clog: { ...NONE, ...GRADUAL, shape: [1.2, 1.8], pressDrop: 0.45, energyRel: -0.15, heat: 4, rateDrop: 0.5, what: 'suction strainer clogging; flow and pressure fall smoothly' },
  refrigerant_leak: { ...NONE, ...GRADUAL, shape: [1.1, 1.6], pressDrop: 0.5, heat: 25, energyRel: 0.15, rateDrop: 0.75, what: 'refrigerant escaping: pressure falls, temperature rises, cooling fades' },
  fan_unbalance: { ...NONE, ...GRADUAL_SLOW, shape: [1.2, 1.8], vibLoad2: 3.5, heat: 8, rateDrop: 0.15, what: 'condenser fan imbalance' },
  valve_sticking: { ...NONE, ...GRADUAL, shape: [1, 1.5], pressNoise: 4, impulseProb: 0.05, impulseGain: 0.8, rateDrop: 0.35, what: 'filling valves sticking, slower and uneven fills' },
  bearing_seizure: { ...NONE, ...SUDDEN, vibRel: 3, heat: 10, energyRel: 0.6, loadPin: 1, what: 'carousel bearing seizes; the filler stops' },
  chuck_wear: { ...NONE, ...GRADUAL, shape: [1.1, 1.6], vibNoise: 2.5, vibRel: 0.5, energyRel: 0.1, rateDrop: 0.3, what: 'worn capping chucks slip; more retries, slower' },
  capper_jam: { ...NONE, ...SUDDEN, vibRel: 1.5, energyRel: 0.5, loadPin: 1, what: 'a cap or bottle jams the capping turret' },
  packer_jam: { ...NONE, ...SUDDEN, vibRel: 1.2, energyRel: 0.4, loadPin: 1, what: 'a carton jams the case packer' },
  air_leak: { ...NONE, ...GRADUAL, shape: [1, 1.5], pressDrop: 0.4, energyRel: 0.45, heat: 5, what: 'compressed air escaping; the compressor works harder' },
  pinion_pitting: { ...NONE, ...GRADUAL_SLOW, shape: [1.2, 1.8], impulseProb: 0.12, impulseGain: 3, heat: 7, energyRel: 0.04, what: 'gearbox pinion tooth-flank pitting, an impulse at each damaged mesh' },
  belt_overload: { ...NONE, ...GRADUAL, shape: [1, 1.3], loadPin: 3, heat: 15, vibRel: 0.3, energyRel: 0.3, rateDrop: 0.2, what: 'belt dragging (debris, tight guide), drive overloaded' },
  belt_snap: { ...NONE, ...SUDDEN, impulseProb: 1, impulseGain: 2, energyRel: -0.5, what: 'the conveyor belt snaps; the drive spins unloaded, then trips' },
};

/** Per-type adjustments where the same fault behaves differently on a different machine. */
export const PROFILE_OVERRIDES: Partial<Record<MachineType, Partial<Record<ProgressiveFault, Partial<FaultEffectSizes>>>>> = {
  // A leak in the packer's own pneumatics lowers the pressure it sees; its electrical load is unchanged.
  packer: { air_leak: { pressDrop: 0.45, energyRel: 0, heat: 0 } },
};

export const DROPOUT_PROFILE = { episodes: [1, 3] as Range, length: [5, 40] as Range, nanShare: 0.5 } as const;
export const SHOCK_PROFILE = { events: [1, 3] as Range, length: [1, 2] as Range, amplitude: [4, 9] as Range } as const;

export function faultMode(type: FaultType): FaultMode {
  return type === 'sensor_dropout' || type === 'shock' ? 'episodic' : FAULT_PROFILES[type].mode;
}

/** Effect sizes for a fault on a given machine type (profile plus any per-type override). */
export function effectSizes(type: ProgressiveFault, machineType: MachineType): FaultEffectSizes {
  return { ...FAULT_PROFILES[type], ...PROFILE_OVERRIDES[machineType]?.[type] };
}
