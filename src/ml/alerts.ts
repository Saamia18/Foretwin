/**
 * Alert state machine per machine: Normal -> Watch -> Warning -> Critical, one level at a time.
 * Escalating needs `raise` consecutive samples at or above the next level; stepping down needs
 * `clear` consecutive samples below the current level using slightly lower (hysteresis) limits.
 * Only a machine that is running, or has broken down itself, can escalate: a machine that is
 * starved, blocked or tripped by something else holds its state (it is behaving normally).
 */
import type { RunState } from '../sim/types';

export const ALERT_LEVELS = ['normal', 'watch', 'warning', 'critical'] as const;
export type AlertLevel = (typeof ALERT_LEVELS)[number];

export const ALERT_RULE = {
  /** Samples at or above the next level before escalating (3 windows x stride 5, as evaluated). */
  raise: 15,
  /** Samples below the current level before stepping down one level. */
  clear: 30,
  /** Score / threshold for Watch; Warning at 1 (the evaluated alert threshold). */
  watchRatio: 0.95,
  /** Risk for Watch on its own, and for Critical together with an over-threshold score. */
  watchRisk: 0.25,
  criticalRisk: 0.5,
  /** Clearing uses the limits multiplied by this. */
  hysteresis: 0.9,
} as const;

export interface AlertState {
  level: AlertLevel;
  up: number;
  down: number;
}

export const ALERT_IDLE: AlertState = { level: 'normal', up: 0, down: 0 };

const rank = (l: AlertLevel) => ALERT_LEVELS.indexOf(l);

/** Level the current scores point to. k < 1 lowers the limits (used for clearing). */
export function rawLevel(ratio: number, risk: number, k = 1, rule = ALERT_RULE): AlertLevel {
  if (!Number.isFinite(ratio)) return 'normal';
  const over = ratio >= 1 * k;
  if (over && risk >= rule.criticalRisk * k) return 'critical';
  if (over) return 'warning';
  if (ratio >= rule.watchRatio * k || risk >= rule.watchRisk * k) return 'watch';
  return 'normal';
}

export function canEscalate(runState: RunState): boolean {
  return runState === 'running' || runState === 'failed';
}

export function stepAlert(prev: AlertState, ratio: number, risk: number, runState: RunState, rule = ALERT_RULE): AlertState {
  if (!canEscalate(runState) || !Number.isFinite(ratio)) return prev;
  const cur = rank(prev.level);
  const raw = rank(rawLevel(ratio, risk, 1, rule));
  const rawClear = rank(rawLevel(ratio, risk, rule.hysteresis, rule));
  const up = raw > cur ? prev.up + 1 : 0;
  if (up >= rule.raise && cur < ALERT_LEVELS.length - 1) return { level: ALERT_LEVELS[cur + 1]!, up: 0, down: 0 };
  const down = rawClear < cur ? prev.down + 1 : 0;
  if (down >= rule.clear && cur > 0) return { level: ALERT_LEVELS[cur - 1]!, up: 0, down: 0 };
  return { level: prev.level, up, down };
}
