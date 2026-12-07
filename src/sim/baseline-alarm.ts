/**
 * The plain fixed-threshold alarm: the baseline the ML models must beat.
 * Raises after `persist` consecutive samples over a vibration or temperature limit;
 * clears after `clearAfter` consecutive samples below limit x (1 - hysteresis).
 * Missing readings (NaN) neither raise nor clear: counters hold.
 */
import { BASELINE_ALARM, MACHINES, SIM, type MachineConfig } from './config';
import type { MachineId } from './types';

export interface AlarmLimits {
  vib: number;
  temp: number;
}

export interface AlarmState {
  active: boolean;
  above: number;
  below: number;
}

export const ALARM_IDLE: AlarmState = { active: false, above: 0, below: 0 };

export function limitsFor(cfg: MachineConfig, opts = BASELINE_ALARM): AlarmLimits {
  return {
    vib: opts.vibFactor * (cfg.vib.base + cfg.vib.kLoad),
    temp: SIM.defaultAmbient + cfg.temp.kLoad + opts.tempMargin,
  };
}

export const ALARM_LIMITS: Record<MachineId, AlarmLimits> = {
  M1: limitsFor(MACHINES.M1),
  M2: limitsFor(MACHINES.M2),
  M3: limitsFor(MACHINES.M3),
  M4: limitsFor(MACHINES.M4),
};

export function stepAlarm(
  prev: AlarmState,
  reading: { temp: number; vib: number },
  limits: AlarmLimits,
  opts: { persist: number; clearAfter: number; hysteresis: number } = BASELINE_ALARM,
): AlarmState {
  if (!Number.isFinite(reading.temp) || !Number.isFinite(reading.vib)) return prev;
  const over = reading.vib > limits.vib || reading.temp > limits.temp;
  const k = 1 - opts.hysteresis;
  const clear = reading.vib < limits.vib * k && reading.temp < limits.temp * k;
  if (!prev.active) {
    const above = over ? prev.above + 1 : 0;
    return above >= opts.persist ? { active: true, above: 0, below: 0 } : { active: false, above, below: 0 };
  }
  const below = clear ? prev.below + 1 : 0;
  return below >= opts.clearAfter ? { ...ALARM_IDLE } : { active: true, above: 0, below };
}

export function runAlarm(series: ReadonlyArray<{ temp: number; vib: number }>, limits: AlarmLimits): boolean[] {
  let s = ALARM_IDLE;
  return series.map((r) => (s = stepAlarm(s, r, limits)).active);
}
