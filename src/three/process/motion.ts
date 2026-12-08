/**
 * Damped speeds and phases for moving parts. A machine never stops instantly: its speed eases
 * towards the goal (its simulator throughput) with a time constant of about 0.4 s, so a stop
 * winds down over about a second. Under reduced motion the speed is 0 (slow loops stop). Pure.
 */
import { dampFactor } from '../fly';

/** Rate for dampFactor: 95% of the way in about 1.2 s. */
export const WIND_RATE = 2.5;

export function windSpeed(current: number, goal: number, dt: number, reduced = false): number {
  if (reduced) return 0;
  const g = Number.isFinite(goal) ? goal : 0;
  return current + (g - current) * dampFactor(WIND_RATE, Math.min(Math.max(dt, 0), 0.1));
}

/** A spinning or travelling part: damped speed and the phase it integrates. */
export interface Spin {
  speed: number;
  phase: number;
}

export function stepSpin(s: Spin, goal: number, dt: number, reduced = false): Spin {
  const speed = windSpeed(s.speed, goal, dt, reduced);
  return { speed, phase: s.phase + speed * Math.min(Math.max(dt, 0), 0.1) };
}

/** Shared belt state, written by the conveyor each frame and read by the bottle system. */
export interface BeltMotion {
  speed: number;
  travel: number;
}
