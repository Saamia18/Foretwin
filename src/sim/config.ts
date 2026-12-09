/**
 * Every simulator constant lives here (machine parameters in roster.ts, fault
 * profiles in faultCatalog.ts, both re-exported). All values are illustrative
 * numbers for a simplified bottling plant, not taken from any real plant.
 * docs/sim-spec.md explains each one.
 */
import { MACHINES, type MachineConfig } from './roster';
import type { MachineId } from './types';

export * from './roster';
export * from './faultCatalog';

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
  /** Shares of runs: healthy, single gradual or episodic fault, cascade (sudden fault or operator stop). */
  healthyFraction: 0.3,
  cascadeFraction: 0.2,
  /** Operator stops in cascade runs: start and length in samples. */
  stopStart: [60, 300] as Range,
  stopLength: [20, 90] as Range,
  /** Seed for shuffling which run gets which fault (not for noise). */
  planSeed: 586,
} as const;

/** Label horizon used by the risk model: "fails within the next N samples". */
export const LABELS = { riskHorizon: 120 } as const;

/** Line speed demand: piecewise-constant setpoints smoothed by a first-order lag. */
export const DEMAND = {
  setpointRange: [0.45, 0.95] as Range,
  holdRange: [40, 120] as Range,
  tau: 8,
  noise: 0.01,
} as const;

/** Per-machine load jitter around the work it is doing. */
export const LOAD_NOISE = 0.015;
/** Sensor floor when a machine is off. */
export const OFF_NOISE = { vib: 0.03, press: 0.02 } as const;

/**
 * Material buffers, one per material edge. Content is measured in sim-minutes of rated
 * flow (a machine at throughput 1 moves 1 unit per sample). `bottles` is how many bottles
 * (or bottle-equivalents of liquid) the buffer holds when full, for the 3D queue.
 * `target` is the fill the line controller steers towards.
 */
export const BUFFERS = {
  'M1-M2': { minutes: 40, bottles: 400, target: 0.6, label: 'Mixer tank' },
  'M2-M4': { minutes: 8, bottles: 80, target: 0.5, label: 'Filler bowl and product pipe' },
  'M4-M5': { minutes: 6, bottles: 24, target: 0.5, label: 'Accumulation conveyor, filler to capper' },
  'M5-M6': { minutes: 5, bottles: 20, target: 0.5, label: 'Accumulation conveyor, capper to labeller' },
  'M6-M7': { minutes: 7, bottles: 28, target: 0.5, label: 'Accumulation conveyor, labeller to packer' },
} as const;
export type MaterialEdgeId = keyof typeof BUFFERS;

/** Plant-level propagation constants. */
export const PLANT = {
  /** Speed trim per unit of buffer error: want = lineSpeed * (1 + bufferGain * (target - fill_out)). */
  bufferGain: 0.3,
  /** A buffer at or below this content (sim-minutes) counts as empty; this close to capacity counts as full. */
  emptyEps: 1e-9,
  product: {
    /** Chilled product setpoint, C. */
    setpoint: 4,
    /** Product temperature lag, samples (product in pipe and bowl warms slowly). */
    tau: 12,
    /** Chiller capacity needed to hold the setpoint (the chiller has margin above this). */
    capacityNeeded: 0.6,
    /** Quality hold: the filler trips after `tripDelay` consecutive samples above `tripLimit`. */
    tripLimit: 8,
    tripDelay: 10,
    /** The hold releases once the product is back below this. */
    releaseBelow: 7,
  },
  air: {
    /** Receiver pressure lag, samples. */
    tau: 4,
    /** Capper and packer slow below this pressure (bar)... */
    slowBelow: 5.8,
    /** ...down to this fraction of rated speed at the trip pressure... */
    minSpeed: 0.4,
    /** ...and trip below this. They restart once pressure is back above resumeAbove. */
    tripBelow: 4.6,
    resumeAbove: 5.0,
  },
  /** Chiller load = base + perFlow * transfer pump throughput. */
  chillerWork: { base: 0.35, perFlow: 0.6 },
  /** Compressor load = base + perSpeed * line speed (air demand follows the line speed setting). */
  compressorWork: { base: 0.3, perSpeed: 0.35 },
} as const;

/**
 * Output scale for the plant summary: bottles per sim-minute at throughput 1 (the packer's
 * rated speed) and bottles per carton (the 2 x 3 groups the case packer lifts). Illustrative.
 */
export const OUTPUT = { ratedBottlesPerMinute: 120, bottlesPerCarton: 6 } as const;

/** Nominal temperature at load 0.75 and default ambient; reference for oil viscosity. */
export function nominalTemp(cfg: MachineConfig): number {
  return SIM.defaultAmbient + cfg.temp.kLoad * 0.75;
}

export const CHANNELS = ['temp', 'vib', 'press', 'energy'] as const;
export type Channel = (typeof CHANNELS)[number];

export interface ChannelSpec {
  /** Healthy value at load 0.75 and 24 C ambient. */
  nominal: number;
  /** Sensor noise standard deviation at nominal. */
  noise: number;
  /** Alarm limit: upper for temp, vib and energy; lower for pressure. */
  limit: number;
}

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
  /** Pressure low limit = pressLowFactor x nominal. Energy limit = energyFactor x full-load power. */
  pressLowFactor: 0.75,
  energyFactor: 1.3,
} as const;

/** Nominal value, noise and limit for each channel of a machine, derived from its parameters. */
export function channelSpecs(cfg: MachineConfig): Record<Channel, ChannelSpec> {
  const L = 0.75;
  const vib = cfg.vib.base + cfg.vib.kLoad * L;
  const press = cfg.press.base + cfg.press.kLoad * L;
  const energy = cfg.energy.base + cfg.energy.kLoad * L * L;
  return {
    temp: { nominal: nominalTemp(cfg), noise: cfg.temp.noise, limit: SIM.defaultAmbient + cfg.temp.kLoad + BASELINE_ALARM.tempMargin },
    vib: { nominal: vib, noise: cfg.vib.noiseRel * vib + cfg.vib.noiseAbs, limit: BASELINE_ALARM.vibFactor * (cfg.vib.base + cfg.vib.kLoad) },
    press: { nominal: press, noise: cfg.press.noiseRel * cfg.press.base, limit: BASELINE_ALARM.pressLowFactor * press },
    energy: { nominal: energy, noise: cfg.energy.noiseRel * energy, limit: BASELINE_ALARM.energyFactor * (cfg.energy.base + cfg.energy.kLoad) },
  };
}

export const CHANNEL_SPECS = Object.fromEntries(
  (Object.keys(MACHINES) as MachineId[]).map((id) => [id, channelSpecs(MACHINES[id])]),
) as Record<MachineId, Record<Channel, ChannelSpec>>;

/**
 * Illustrative time-of-use tariff for the energy page, in Indian rupees per kWh. Not a real
 * price: always shown as "illustrative tariff".
 */
export const TARIFF = { offPeak: 6, peak: 9, peakStartHour: 8, peakEndHour: 20, currency: 'INR', symbol: '₹', unit: '₹ per kWh' } as const;
