/**
 * Every simulator constant lives here. Values are chosen to be plausible for a
 * small bench-scale line (0.5 HP motor class), not taken from any real plant.
 * docs/sim-spec.md explains each one.
 */
import type { FaultType, MachineId, ProgressiveFault } from './types';

type Range = readonly [number, number];

export const SIM = {
  /** Sim-minutes per sample. */
  sampleMinutes: 1,
  /** Samples per generated run (8 sim-hours). */
  runLength: 480,
  /** Live default: samples per real second at 1x. */
  liveSamplesPerSecond: 1,
  speeds: [1, 5, 30] as const,
  /** Most steps one clock advance may produce (stops a stalled tab from catching up forever). */
  maxStepsPerAdvance: 120,
  /** Wall-clock hour at t = 0, used later for the energy tariff. */
  startHour: 6,
  defaultAmbient: 24,
  ambientRange: [20, 28] as Range,
} as const;

/** Seed ranges. Training and test never overlap. */
export const SEEDS = { train: [1, 200] as Range, test: [1001, 1060] as Range } as const;

export const DATASET = {
  healthyFraction: 0.4,
  /** Seed for shuffling which run gets which fault (not for noise). */
  planSeed: 586,
} as const;

/** Label horizon used by the risk model: "fails within the next N samples". */
export const LABELS = { riskHorizon: 120 } as const;

/** Line demand: piecewise-constant setpoints smoothed by a first-order lag. */
export const DEMAND = {
  setpointRange: [0.45, 0.95] as Range,
  holdRange: [40, 120] as Range,
  tau: 8,
  noise: 0.01,
} as const;

/** Per-machine load jitter around the line demand. */
export const LOAD_NOISE = 0.015;
/** Sensor floor when a machine is off. */
export const OFF_NOISE = { vib: 0.03, press: 0.02 } as const;

export interface MachineConfig {
  id: MachineId;
  name: string;
  kind: 'compressor' | 'pump' | 'motor' | 'gearbox';
  /** Machine load = line demand x loadScale (+ jitter). */
  loadScale: number;
  /** Temperature target = ambient + kLoad * load + fault heat; first-order lag with time constant tau (samples). */
  temp: { tau: number; kLoad: number; noise: number };
  /** Vibration RMS = base + kLoad * load, before fault gains. Noise = noiseRel * v + noiseAbs. */
  vib: { base: number; kLoad: number; noiseRel: number; noiseAbs: number };
  /** Pressure = base + kLoad * load; oil pressure also falls by tempCoef per C above the nominal temperature. */
  press: { base: number; kLoad: number; tempCoef: number; noiseRel: number; what: string };
  /** Power = base + kLoad * load^2. */
  energy: { base: number; kLoad: number; noiseRel: number };
  faults: readonly FaultType[];
}

const EPISODIC = ['sensor_dropout', 'shock'] as const;

export const MACHINES: Record<MachineId, MachineConfig> = {
  M1: {
    id: 'M1',
    name: 'Air compressor',
    kind: 'compressor',
    loadScale: 0.95,
    temp: { tau: 20, kLoad: 55, noise: 0.35 },
    vib: { base: 1.6, kLoad: 1.6, noiseRel: 0.04, noiseAbs: 0.03 },
    press: { base: 7.2, kLoad: -0.4, tempCoef: 0, noiseRel: 0.012, what: 'receiver line pressure' },
    energy: { base: 0.25, kLoad: 1.0, noiseRel: 0.02 },
    faults: ['bearing_wear', 'overheating', 'air_leak', ...EPISODIC],
  },
  M2: {
    id: 'M2',
    name: 'Centrifugal slurry pump',
    kind: 'pump',
    loadScale: 0.9,
    temp: { tau: 10, kLoad: 22, noise: 0.25 },
    vib: { base: 1.3, kLoad: 1.4, noiseRel: 0.05, noiseAbs: 0.03 },
    press: { base: 0.8, kLoad: 1.6, tempCoef: 0, noiseRel: 0.015, what: 'discharge pressure' },
    energy: { base: 0.15, kLoad: 0.6, noiseRel: 0.02 },
    faults: ['bearing_wear', 'pressure_drop', 'cavitation', ...EPISODIC],
  },
  M3: {
    id: 'M3',
    name: 'Induction motor (0.5 HP class)',
    kind: 'motor',
    loadScale: 1,
    temp: { tau: 25, kLoad: 36, noise: 0.3 },
    vib: { base: 0.5, kLoad: 0.9, noiseRel: 0.04, noiseAbs: 0.02 },
    press: { base: 1.0, kLoad: 0.2, tempCoef: 0.006, noiseRel: 0.012, what: 'bearing lube-oil pressure' },
    energy: { base: 0.08, kLoad: 0.42, noiseRel: 0.02 },
    faults: ['bearing_wear', 'overheating', 'pressure_drop', 'overload', 'rotor_unbalance', ...EPISODIC],
  },
  M4: {
    id: 'M4',
    name: 'Helical gearbox',
    kind: 'gearbox',
    loadScale: 1,
    temp: { tau: 30, kLoad: 34, noise: 0.3 },
    vib: { base: 0.9, kLoad: 1.3, noiseRel: 0.04, noiseAbs: 0.03 },
    press: { base: 1.6, kLoad: 0.4, tempCoef: 0.006, noiseRel: 0.012, what: 'gear lube-oil pressure' },
    energy: { base: 0.03, kLoad: 0.03, noiseRel: 0.02 },
    faults: ['bearing_wear', 'overheating', 'pressure_drop', 'overload', 'pinion_pitting', ...EPISODIC],
  },
};

/** Upstream to downstream. */
export const LINE_ORDER: readonly MachineId[] = ['M1', 'M2', 'M3', 'M4'];

/** Nominal temperature at load 0.75 and default ambient; reference for oil viscosity. */
export function nominalTemp(cfg: MachineConfig): number {
  return SIM.defaultAmbient + cfg.temp.kLoad * 0.75;
}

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
 */
export interface ProgressiveProfile {
  onset: Range;
  duration: Range;
  shape: Range;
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
}

const NONE = {
  heat: 0, vibRel: 0, vibExp: 0, vibLoad2: 0, vibNoise: 0, impulseProb: 0,
  impulseGain: 0, pressDrop: 0, pressNoise: 0, energyRel: 0, loadPin: 0,
};

/**
 * Every progressive fault takes at least 140 samples from onset to failure (> riskHorizon),
 * and onset + duration stays below runLength so every failure lands inside the run.
 */
export const FAULT_PROFILES: Record<ProgressiveFault, ProgressiveProfile> = {
  bearing_wear: { ...NONE, onset: [40, 150], duration: [200, 320], shape: [1.6, 2.4], vibExp: 1.6, heat: 9, energyRel: 0.12 },
  overheating: { ...NONE, onset: [60, 200], duration: [140, 240], shape: [1, 1.4], heat: 42, energyRel: 0.06 },
  pressure_drop: { ...NONE, onset: [60, 200], duration: [140, 260], shape: [1, 1.5], pressDrop: 0.55, heat: 3 },
  overload: { ...NONE, onset: [60, 200], duration: [140, 240], shape: [1, 1.3], loadPin: 4, heat: 22, vibRel: 0.6, energyRel: 0.35 },
  air_leak: { ...NONE, onset: [60, 190], duration: [160, 280], shape: [1, 1.5], pressDrop: 0.4, energyRel: 0.45, heat: 5 },
  cavitation: {
    ...NONE, onset: [60, 190], duration: [160, 280], shape: [1, 1.5],
    pressDrop: 0.35, pressNoise: 7, vibNoise: 4, impulseProb: 0.1, impulseGain: 1.2, energyRel: -0.3,
  },
  rotor_unbalance: { ...NONE, onset: [40, 150], duration: [200, 320], shape: [1.2, 1.8], vibLoad2: 4 },
  pinion_pitting: { ...NONE, onset: [40, 150], duration: [200, 320], shape: [1.2, 1.8], impulseProb: 0.12, impulseGain: 3, heat: 7, energyRel: 0.04 },
};

export const DROPOUT_PROFILE = { episodes: [1, 3] as Range, length: [5, 40] as Range, nanShare: 0.5 } as const;
export const SHOCK_PROFILE = { events: [1, 3] as Range, length: [1, 2] as Range, amplitude: [4, 9] as Range } as const;

/** Fixed-threshold baseline alarm (the baseline to beat). */
export const BASELINE_ALARM = {
  /** Consecutive samples over a limit before the alarm raises. */
  persist: 5,
  /** Consecutive samples under the clear level before it clears. */
  clearAfter: 10,
  /** Clear level = limit x (1 - hysteresis). */
  hysteresis: 0.1,
  /** Vibration limit = vibFactor x healthy vibration at full load. */
  vibFactor: 1.5,
  /** Temperature limit = healthy full-load temperature at default ambient + tempMargin C. */
  tempMargin: 12,
} as const;

/** Illustrative time-of-use tariff for the energy page. Not a real price. */
export const TARIFF = { offPeak: 0.1, peak: 0.22, peakStartHour: 8, peakEndHour: 20, unit: 'per kWh' } as const;
