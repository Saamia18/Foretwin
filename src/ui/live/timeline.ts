/**
 * "Plain alarm vs Foretwin" for the current run: when each first fired on the faulty machine, and
 * the lead time each gave before the machine stopped. Pure; facts about this one run only.
 */
import { faultMode } from '../../sim/config';
import type { MachineId, Scenario } from '../../sim/types';
import type { MachineMl } from '../../ml/monitor';
import type { FaultType } from '../../sim/types';

export interface AlarmTimeline {
  machine: MachineId;
  fault: FaultType;
  mode: 'gradual' | 'sudden' | 'episodic';
  /** First observed sample (the start of the axis). */
  start: number;
  now: number;
  /** Foretwin: first Watch and first Warning (the alert). */
  watch: number | null;
  alert: number | null;
  /** Plain fixed-threshold alarm. */
  plain: number | null;
  stopped: number | null;
  /** Sudden: when the root-cause card first named this machine. */
  diagnosed: number | null;
}

/** The fault the timeline follows: the most recently added non-episodic fault, if any. */
export function timelineFault(scenario: Scenario): { machine: MachineId; type: FaultType } | null {
  for (let i = scenario.faults.length - 1; i >= 0; i--) {
    const f = scenario.faults[i]!;
    if (f.kind === 'progressive') return { machine: f.machine, type: f.type };
  }
  return null;
}

export function buildTimeline(scenario: Scenario, ml: Record<MachineId, MachineMl>, start: number, now: number, diagnosed: number | null): AlarmTimeline | null {
  const f = timelineFault(scenario);
  if (!f) return null;
  const m = ml[f.machine];
  return {
    machine: f.machine, fault: f.type, mode: faultMode(f.type), start, now,
    watch: m.first.watch, alert: m.first.warning, plain: m.first.baseline, stopped: m.first.stopped, diagnosed,
  };
}

/** Lead time before the stop (positive = before), or null if either is missing. */
export const leadTime = (fired: number | null, stopped: number | null) => (fired !== null && stopped !== null ? stopped - fired : null);
