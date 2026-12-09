/** Words for run states, faults and sim time used across the live twin. */
import { MACHINES, SIM } from '../../sim/config';
import type { FaultType, LoggedFault, MachineId, RunState } from '../../sim/types';

export const RUN_STATE_WORD: Record<RunState, string> = {
  running: 'Running',
  starved: 'Starved',
  blocked: 'Blocked',
  tripped: 'Tripped',
  failed: 'Failed',
};

const FAULT_WORDS: Partial<Record<FaultType, string>> = {
  bearing_wear: 'Bearing wear',
  bearing_seizure: 'Bearing seizure',
  pinion_pitting: 'Gearbox pinion pitting',
  refrigerant_leak: 'Refrigerant leak',
  fan_unbalance: 'Condenser fan unbalance',
  agitator_unbalance: 'Agitator unbalance',
  sensor_dropout: 'Sensor dropout',
  shock: 'Shock (transient)',
};

export function faultLabel(type: FaultType | LoggedFault): string {
  if (!type) return '';
  if (type === 'induced') return 'Caused by another machine';
  const w = FAULT_WORDS[type];
  if (w) return w;
  const s = type.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "M4 Rotary filler". */
export const machineName = (id: MachineId) => `${id} ${MACHINES[id].name}`;

/** Sim time as a clock, starting at SIM.startHour: 1 sample = 1 sim-minute. */
export function simClock(t: number): string {
  const mins = Math.max(0, Math.floor(t * SIM.sampleMinutes)) + SIM.startHour * 60;
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Elapsed seconds as mm:ss. */
export function mmss(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
