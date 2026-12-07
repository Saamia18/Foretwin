/**
 * Drives fixed simulation steps from real elapsed time. The caller passes the
 * elapsed milliseconds (from requestAnimationFrame), so this stays pure.
 */
import { SIM } from './config';

export type Speed = (typeof SIM.speeds)[number];

export interface ClockState {
  speed: Speed;
  paused: boolean;
  /** Unspent milliseconds carried to the next advance. */
  acc: number;
}

export function createClock(speed: Speed = 1): ClockState {
  return { speed, paused: false, acc: 0 };
}

export function stepIntervalMs(speed: Speed, samplesPerSecond: number = SIM.liveSamplesPerSecond): number {
  return 1000 / (samplesPerSecond * speed);
}

export function advance(
  clock: ClockState,
  elapsedMs: number,
  samplesPerSecond: number = SIM.liveSamplesPerSecond,
  maxSteps: number = SIM.maxStepsPerAdvance,
): { clock: ClockState; steps: number } {
  if (clock.paused || !Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    return { clock: clock.paused ? { ...clock, acc: 0 } : clock, steps: 0 };
  }
  const interval = stepIntervalMs(clock.speed, samplesPerSecond);
  const acc = clock.acc + elapsedMs;
  // Tiny epsilon so 1000 ms at 30x is 30 steps, not 29.999... -> 29.
  const due = Math.floor(acc / interval + 1e-9);
  if (due > maxSteps) return { clock: { ...clock, acc: 0 }, steps: maxSteps };
  return { clock: { ...clock, acc: Math.max(0, acc - due * interval) }, steps: due };
}

export function setSpeed(clock: ClockState, speed: Speed): ClockState {
  return { ...clock, speed };
}

export function setPaused(clock: ClockState, paused: boolean): ClockState {
  return { ...clock, paused, acc: 0 };
}
