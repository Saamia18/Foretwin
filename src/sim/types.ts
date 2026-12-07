/** Shared simulator types. No runtime code beyond constant lists. */

export const MACHINE_IDS = ['M1', 'M2', 'M3', 'M4'] as const;
export type MachineId = (typeof MACHINE_IDS)[number];

export const FAULT_TYPES = [
  'bearing_wear',
  'overheating',
  'pressure_drop',
  'overload',
  'sensor_dropout',
  'shock',
  'air_leak',
  'cavitation',
  'rotor_unbalance',
  'pinion_pitting',
] as const;
export type FaultType = (typeof FAULT_TYPES)[number];
export type EpisodicFault = 'sensor_dropout' | 'shock';
export type ProgressiveFault = Exclude<FaultType, EpisodicFault>;

export type HealthState = 'healthy' | 'degrading' | 'failed';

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

/** A planned stop over samples [start, end). */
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
}

export interface Reading {
  /** Temperature, C. */
  temp: number;
  /** Vibration RMS, mm/s. */
  vib: number;
  /** Pressure, bar (line pressure for M1/M2, oil pressure for M3/M4). */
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
  faultType: FaultType | '';
  /** Samples until failure; null if this machine does not fail in the scenario. */
  ttf: number | null;
  /** Health index, 1 = new, 0 = failed. Ground truth, not a sensor. */
  health: number;
  /** Fraction of rated output delivered this sample. 0 if down or starved. */
  throughput: number;
  running: boolean;
  starved: boolean;
}
