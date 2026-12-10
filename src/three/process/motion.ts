/**
 * Damped speeds and phases for moving parts. A machine never stops instantly: its speed eases
 * towards the goal (its simulator throughput) with a time constant of about 0.4 s, so a stop
 * winds down over about a second. Under reduced motion the speed is 0 (slow loops stop). Pure.
 */
import { BUFFERS, SIM } from '../../sim/config';
import { dampFactor } from '../fly';
import { BOTTLE_PITCH } from '../queueLayout';

/** Bottles the line moves per sim-minute at full throughput (the accumulation conveyors' bottles / minutes). */
export const BOTTLES_PER_MINUTE = BUFFERS['M4-M5'].bottles / BUFFERS['M4-M5'].minutes;
/**
 * Belt speed in scene units per real second at full throughput. At 1x one sim-minute lasts one real
 * second, so bottles spaced one pitch apart arrive at exactly the simulator's flow rate and a queue
 * grows or drains as fast as the simulator's buffer does.
 */
export const BELT_SPEED = (BOTTLE_PITCH * BOTTLES_PER_MINUTE * SIM.liveSamplesPerSecond) / SIM.sampleMinutes;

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
