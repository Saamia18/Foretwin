/**
 * Live interventions on a running plant: stop a machine now, inject a fault now, repair it.
 * Pure: each returns a new scenario (and, for repair, a new factory state). Fault parameters
 * come from the profile midpoints, so the same action at the same sample gives the same run.
 * Used by the live twin and the what-if lab; generated datasets never use them.
 */
import { DROPOUT_PROFILE, FAULT_PROFILES, MACHINES, SHOCK_PROFILE, faultMode } from './config';
import type { FactoryState } from './factory';
import type { FaultSpec, FaultType, MachineId, Scenario } from './types';

/** Starting severity range offered for gradual faults (how far the damage has already progressed). */
export const SEVERITY_RANGE = [0.1, 0.9] as const;

const mid = (r: readonly [number, number]) => (r[0] + r[1]) / 2;
const lerp = (r: readonly [number, number], k: number) => r[0] + (r[1] - r[0]) * k;
const clampSev = (s: number) => Math.min(SEVERITY_RANGE[1], Math.max(SEVERITY_RANGE[0], Number.isFinite(s) ? s : 0.5));

/** Operator stop from sample t until repaired: the machine trips, no damage. */
export function stopNow(scenario: Scenario, machine: MachineId, t: number): Scenario {
  if (scenario.stops.some((s) => s.machine === machine && t >= s.start && t < s.end)) return scenario;
  return { ...scenario, stops: [...scenario.stops, { machine, start: t, end: Infinity }] };
}

/**
 * The fault spec for an injection at sample t.
 * Gradual: duration and shape at the profile midpoints, onset set back so the severity at t equals
 * `severity`; it keeps building until the machine fails. Sudden: the profile's short ramp from t.
 * Shock: one event at t with amplitude scaled by severity. Sensor dropout: missing readings for a
 * length scaled by severity.
 */
export function faultSpecAt(type: FaultType, machine: MachineId, t: number, severity: number): FaultSpec {
  if (!MACHINES[machine].faults.includes(type)) {
    throw new Error(`${type} does not apply to ${machine} (${MACHINES[machine].name})`);
  }
  const k = (clampSev(severity) - SEVERITY_RANGE[0]) / (SEVERITY_RANGE[1] - SEVERITY_RANGE[0]);
  if (type === 'shock') {
    return { kind: 'shock', type, machine, events: [{ start: t, length: SHOCK_PROFILE.length[1], amplitude: lerp(SHOCK_PROFILE.amplitude, k) }] };
  }
  if (type === 'sensor_dropout') {
    return { kind: 'dropout', type, machine, events: [{ start: t, length: Math.round(lerp(DROPOUT_PROFILE.length, k)), mode: 'nan' }] };
  }
  const p = FAULT_PROFILES[type];
  if (p.mode === 'sudden') return { kind: 'progressive', type, machine, onset: t, duration: p.duration[0], shape: 1 };
  const duration = Math.round(mid(p.duration));
  const shape = mid(p.shape);
  const done = Math.round(Math.pow(clampSev(severity), 1 / shape) * duration);
  return { kind: 'progressive', type, machine, onset: t - done, duration, shape };
}

export function injectFault(scenario: Scenario, machine: MachineId, type: FaultType, t: number, severity: number): Scenario {
  return { ...scenario, faults: [...scenario.faults, faultSpecAt(type, machine, t, severity)] };
}

/** Operator line-speed change from sample t: factor x the demanded speed (clamped to 0.3 to 1). */
export function setLineSpeed(scenario: Scenario, t: number, factor: number): Scenario {
  const f = Math.min(1, Math.max(0.3, Number.isFinite(factor) ? factor : 1));
  return { ...scenario, speed: [...(scenario.speed ?? []).filter((s) => s.start !== t), { start: t, factor: f }] };
}

/** Whether the severity slider means anything for this fault (sudden faults always stop the machine). */
export function hasSeverity(type: FaultType): boolean {
  return faultMode(type) !== 'sudden';
}

/**
 * Repair at sample t: removes every fault on the machine, ends its operator stops and clears
 * the failed latch, so it restarts on the next sample (buffers and supplies permitting).
 */
export function repair(state: FactoryState, scenario: Scenario, machine: MachineId, t: number): { state: FactoryState; scenario: Scenario } {
  const faults = scenario.faults.filter((f) => f.machine !== machine);
  const stops = scenario.stops
    .map((s) => (s.machine === machine && s.end > t ? { ...s, end: Math.max(s.start, t) } : s))
    .filter((s) => s.end > s.start);
  const m = state.machines[machine];
  return {
    scenario: { ...scenario, faults, stops },
    state: m.failed ? { ...state, machines: { ...state.machines, [machine]: { ...m, failed: false } } } : state,
  };
}

/** Whether there is anything to repair: a fault, an operator stop in force, or a failure. */
export function needsRepair(state: FactoryState, scenario: Scenario, machine: MachineId): boolean {
  const t = state.t;
  return (
    state.machines[machine].failed ||
    scenario.faults.some((f) => f.machine === machine) ||
    scenario.stops.some((s) => s.machine === machine && t >= s.start && t < s.end)
  );
}
