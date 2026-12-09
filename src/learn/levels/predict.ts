/**
 * Level 4 data: a real seeded run of a gradual fault, the trend of its most telling channel with
 * the fixed alarm threshold, the decision point, and an illustrative cost model. Pure.
 */
import { runSteps } from '../../energy/scenarios';
import { CHANNEL_SPECS } from '../../sim/config';
import type { FactoryStep } from '../../sim/factory';
import { namedScenario } from '../../sim/scenario';
import type { MachineId } from '../../sim/types';

export const PREDICT = { scenario: 'chiller-failure', machine: 'M3' as MachineId, seed: 12, smooth: 15 } as const;

export interface Trend {
  steps: FactoryStep[];
  /** Raw and trailing-mean temperature and pressure of the machine. */
  temp: number[];
  tempSmooth: number[];
  press: number[];
  pressSmooth: number[];
  /** Fixed alarm limits from config: temperature upper, pressure lower. */
  tempLimit: number;
  pressLimit: number;
  tempNominal: number;
  /** First sample the smoothed temperature is above the alarm limit (null if never before the failure). */
  alarmAt: number | null;
  /** Ground truth: first sample the machine is failed. */
  failureAt: number;
  /** Decision point: the smoothed temperature is halfway from nominal to the alarm limit. The learner sees the run up to here. */
  decideAt: number;
}

function trailing(xs: readonly number[], w: number): number[] {
  return xs.map((_, i) => {
    const win = xs.slice(Math.max(0, i - w + 1), i + 1).filter(Number.isFinite);
    return win.length ? win.reduce((a, b) => a + b, 0) / win.length : Number.NaN;
  });
}

export function buildTrend(seed: number = PREDICT.seed): Trend {
  const steps = runSteps(seed, namedScenario(PREDICT.scenario, seed));
  const own = steps.map((st) => st.samples.find((s) => s.machine === PREDICT.machine)!);
  const spec = CHANNEL_SPECS[PREDICT.machine];
  const temp = own.map((s) => s.temp), press = own.map((s) => s.press);
  const tempSmooth = trailing(temp, PREDICT.smooth), pressSmooth = trailing(press, PREDICT.smooth);
  const failureAt = own.findIndex((s) => s.state === 'failed');
  if (failureAt < 0) throw new Error('Level 4 run has no failure');
  const halfway = spec.temp.nominal + 0.5 * (spec.temp.limit - spec.temp.nominal);
  const decide = tempSmooth.findIndex((v, i) => i >= PREDICT.smooth && v >= halfway);
  const alarm = tempSmooth.findIndex((v, i) => i >= PREDICT.smooth && v >= spec.temp.limit);
  return {
    steps, temp, tempSmooth, press, pressSmooth, tempLimit: spec.temp.limit, pressLimit: spec.press.limit, tempNominal: spec.temp.nominal,
    alarmAt: alarm >= 0 && alarm < failureAt ? alarm : null, failureAt,
    decideAt: decide >= 0 && decide < failureAt ? decide : Math.max(0, failureAt - 120),
  };
}

/** Illustrative cost units, not money: a planned stop, an unplanned failure, and useful life given up by servicing early. */
export const COST = { plannedStop: 20, unplannedFailure: 100, lifePerHour: 6, maxAhead: 240 } as const;

export interface Outcome { kind: 'planned' | 'unplanned'; cost: number; hoursEarly: number }

/** Cost of servicing at sample tm when the machine fails at tf. At or after the failure it is unplanned. */
export function maintenanceCost(tm: number, tf: number, c = COST): Outcome {
  if (tm >= tf) return { kind: 'unplanned', cost: c.unplannedFailure, hoursEarly: 0 };
  const hoursEarly = (tf - tm) / 60;
  return { kind: 'planned', cost: c.plannedStop + c.lifePerHour * hoursEarly, hoursEarly };
}

/** 0 to 1: the best achievable cost (servicing just before the failure) over the chosen cost. */
export function maintenanceScore(tm: number, tf: number, c = COST): number {
  const best = maintenanceCost(tf - 1, tf, c).cost;
  return best / maintenanceCost(tm, tf, c).cost;
}
