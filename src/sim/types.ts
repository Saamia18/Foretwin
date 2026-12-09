/** Shared simulator types. No runtime code beyond constant lists. */

export const MACHINE_IDS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9'] as const;
export type MachineId = (typeof MACHINE_IDS)[number];

export const MACHINE_TYPES = [
  'mixer', 'pump', 'chiller', 'filler', 'capper', 'labeller', 'packer', 'conveyor', 'compressor',
] as const;
export type MachineType = (typeof MACHINE_TYPES)[number];

export const ZONES = ['preparation', 'line', 'utilities'] as const;
export type Zone = (typeof ZONES)[number];

export const FAULT_TYPES = [
  // Generic
  'bearing_wear',
  'overheating',
  'pressure_drop',
  'overload',
  'sensor_dropout',
  'shock',
  // Signature, by machine type
  'agitator_unbalance',
  'cavitation',
  'filter_clog',
  'refrigerant_leak',
  'fan_unbalance',
  'valve_sticking',
  'bearing_seizure',
  'chuck_wear',
  'capper_jam',
  'packer_jam',
  'air_leak',
  'pinion_pitting',
  'belt_overload',
  'belt_snap',
] as const;
export type FaultType = (typeof FAULT_TYPES)[number];
export type EpisodicFault = 'sensor_dropout' | 'shock';
/** Faults with a severity ramp: gradual ones (predictable) and sudden ones (a 2 to 3 sample ramp, then a stop). */
export type ProgressiveFault = Exclude<FaultType, EpisodicFault>;
export type FaultMode = 'gradual' | 'sudden' | 'episodic';
/** What a sample's fault_type column may hold. "induced" = the effect comes from another machine. */
export type LoggedFault = FaultType | 'induced' | '';

export type HealthState = 'healthy' | 'degrading' | 'failed';

export const RUN_STATES = ['running', 'starved', 'blocked', 'tripped', 'failed'] as const;
/**
 * running: producing. starved: powered, nothing to work on. blocked: powered, nowhere to put output.
 * tripped: stopped by a protection (quality hold, low air) or an operator stop, no damage.
 * failed: the machine itself has broken down.
 */
export type RunState = (typeof RUN_STATES)[number];

/** A fault whose severity ramps 0 -> 1 from onset; the machine fails when it reaches 1. */
export interface ProgressiveFaultSpec {
  kind: 'progressive';
  type: ProgressiveFault;
  machine: MachineId;
  /** First sample of degradation. */
  onset: number;
  /** Samples from onset to failure. */
  duration: number;
  /** Curve exponent: s = ((t - onset) / duration) ^ shape. Above 1 = slow start, fast end. */
  shape: number;
}

export interface DropoutEvent {
  start: number;
  length: number;
  /** nan: readings missing. flatline: readings frozen at the last good value. */
  mode: 'nan' | 'flatline';
}

export interface DropoutFaultSpec {
  kind: 'dropout';
  type: 'sensor_dropout';
  machine: MachineId;
  events: DropoutEvent[];
}

export interface ShockEvent {
  start: number;
  length: number;
  /** Vibration added during the event, mm/s. */
  amplitude: number;
}

export interface ShockFaultSpec {
  kind: 'shock';
  type: 'shock';
  machine: MachineId;
  events: ShockEvent[];
}

export type FaultSpec = ProgressiveFaultSpec | DropoutFaultSpec | ShockFaultSpec;

/** A planned (operator) stop over samples [start, end). The machine is tripped, not damaged. */
export interface StopSpec {
  machine: MachineId;
  start: number;
  end: number;
}

export interface Scenario {
  length: number;
  /** Ambient temperature, C. */
  ambient: number;
  faults: FaultSpec[];
  stops: StopSpec[];
  /**
   * Operator line-speed settings: from sample `start` the line runs at `factor` x the demanded
   * speed, until the next entry. Absent = full demanded speed (generated datasets never set it).
   */
  speed?: SpeedSpec[];
}

export interface SpeedSpec {
  start: number;
  factor: number;
}

export interface Reading {
  /** Temperature, C. */
  temp: number;
  /** Vibration RMS, mm/s. */
  vib: number;
  /** Pressure, bar (what it measures depends on the machine, see roster.ts). */
  press: number;
  /** Electrical power, kW. */
  energy: number;
  /** Load, 0 to 1 of rated. */
  load: number;
}

export interface Sample extends Reading {
  t: number;
  machine: MachineId;
  state: HealthState;
  faultType: LoggedFault;
  /** Samples until failure; null if this machine does not fail in the scenario. */
  ttf: number | null;
  /** Health index, 1 = new, 0 = failed. Ground truth, not a sensor. */
  health: number;
  /** Fraction of rated output delivered this sample, 0 to 1. */
  throughput: number;
  runState: RunState;
  /** Root-cause machine when this machine is affected by another one, '' otherwise. */
  cause: MachineId | '';
  /** Fill of the inbound material buffer after this sample, 0 to 1; null if the machine has none. */
  bufferIn: number | null;
  /** Powered and not failed. */
  running: boolean;
  /** runState === 'starved' (kept for older callers). */
  starved: boolean;
}
