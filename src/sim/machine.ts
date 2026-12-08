/**
 * One machine, one sample. stepMachine is a pure function: the RNG state is part
 * of MachineState, so the same input always gives the same output.
 */
import { LOAD_NOISE, OFF_NOISE, SIM, nominalTemp, type MachineConfig } from './config';
import type { FaultEffects } from './faults';
import { Rng, clamp } from './rng';
import type { MachineId, Reading } from './types';

export interface MachineState {
  id: MachineId;
  /** True (unmeasured) temperature, C. */
  T: number;
  failed: boolean;
  /** Last reading actually reported, for flatline dropouts. */
  last: Reading | null;
  rng: number;
}

/** produce: doing work. idle: powered but starved or blocked. off: tripped or stopped. */
export type MachineMode = 'produce' | 'idle' | 'off';

export interface MachineInput {
  mode: MachineMode;
  /** Work this sample while producing, 0 to 1 (its throughput, or its duty for utilities). */
  work: number;
  ambient: number;
  /** Health index after this sample; the machine fails when it reaches 0. */
  health: number;
  effects: FaultEffects;
  /**
   * True pressure set by the plant (supply air at the capper and packer, receiver pressure
   * at the compressor). Read even when the machine is off, like a gauge; fault pressure
   * factors are already included.
   */
  pressure?: number;
}

export interface MachineStep {
  state: MachineState;
  /** What the sensors report (may be NaN or frozen during a dropout). */
  reading: Reading;
  /** Powered and not failed. */
  on: boolean;
}

export function initMachine(cfg: MachineConfig, ambient: number, work: number, rngSeed: number): MachineState {
  const load = clamp(work * cfg.loadScale, 0, 1);
  // Start at thermal steady state so runs have no warm-up transient.
  return { id: cfg.id, T: ambient + cfg.temp.kLoad * load, failed: false, last: null, rng: rngSeed };
}

export function stepMachine(cfg: MachineConfig, prev: MachineState, input: MachineInput): MachineStep {
  const rng = new Rng(prev.rng);
  // Fixed draw order and count every step, whatever branch runs below.
  const gLoad = rng.gauss();
  const gTemp = rng.gauss();
  const gVib = rng.gauss();
  const gPress = rng.gauss();
  const gEnergy = rng.gauss();
  const uImpulse = rng.next();
  const uImpulseSize = rng.next();

  const fx = input.effects;
  const failed = prev.failed || input.health <= 0;
  const on = !failed && input.mode !== 'off';

  // Load: work scaled per machine with small jitter; overload pulls it towards 1. Idle = idleLoad.
  let load = 0;
  if (on && input.mode === 'produce') {
    load = clamp(input.work * cfg.loadScale + LOAD_NOISE * gLoad, 0, 1);
    load = load + (1 - load) * fx.loadPin;
  } else if (on) {
    load = cfg.idleLoad;
  }

  // Temperature: first-order lag towards ambient + kLoad * load + fault heat (dt = 1 sample).
  const target = on ? input.ambient + cfg.temp.kLoad * load + fx.heat : input.ambient;
  const T = prev.T + (target - prev.T) / cfg.temp.tau;
  const temp = T + cfg.temp.noise * gTemp;

  // Vibration RMS: grows linearly with load, multiplied by fault gain, plus load^2 unbalance term.
  let vib: number;
  if (on) {
    const v = (cfg.vib.base + cfg.vib.kLoad * load) * fx.vibGain + fx.vibLoad2 * load * load;
    const sigma = (cfg.vib.noiseRel * v + cfg.vib.noiseAbs) * fx.vibNoiseGain;
    vib = v + sigma * gVib;
    // Impulses (pitting, cavitation bursts): occasional multiplicative spikes.
    if (uImpulse < fx.impulseProb) vib *= fx.impulseGain * (0.7 + 0.6 * uImpulseSize);
    vib += fx.shockAdd;
  } else {
    vib = OFF_NOISE.vib * Math.abs(gVib);
  }
  vib = Math.max(0, vib);

  // Pressure: plant-set (air) when given; otherwise nominal + load term, oil thinning, fault factor.
  let press: number;
  const pNoise = cfg.press.noiseRel * cfg.press.base * fx.pressNoiseGain * gPress;
  if (input.pressure !== undefined) {
    press = input.pressure + pNoise;
  } else if (on) {
    let p = cfg.press.base + cfg.press.kLoad * load;
    if (cfg.press.tempCoef > 0) p *= 1 - cfg.press.tempCoef * (T - nominalTemp(cfg));
    press = p * fx.pressFactor + pNoise;
  } else {
    press = OFF_NOISE.press * Math.abs(gPress);
  }
  press = Math.max(0, press);

  // Power: base + kLoad * load^2, scaled by fault penalty. Off = 0.
  let energy = 0;
  if (on) {
    const e = (cfg.energy.base + cfg.energy.kLoad * load * load) * fx.energyFactor;
    energy = Math.max(0, e + cfg.energy.noiseRel * e * gEnergy);
  }

  const truth: Reading = { temp, vib, press, energy, load };
  let reading = truth;
  if (fx.dropout === 'nan') {
    reading = { temp: NaN, vib: NaN, press: NaN, energy: NaN, load };
  } else if (fx.dropout === 'flatline') {
    const l = prev.last ?? truth;
    reading = { temp: l.temp, vib: l.vib, press: l.press, energy: l.energy, load };
  }
  const last = fx.dropout ? prev.last ?? truth : truth;

  return { state: { id: prev.id, T, failed, last, rng: rng.state }, reading, on };
}

/** Exposed for docs and the twin UI: the fixed sample time in minutes. */
export const SAMPLE_MINUTES = SIM.sampleMinutes;
