/**
 * Pure sound-mixing rules: pitch, gain curves, pan, which machines are audible, rate limits
 * and alarm timing. No Web Audio here, so all of it is unit-tested.
 */
import type { AlertLevel } from '../ml/alerts';
import type { MachineId, MachineType, RunState } from '../sim/types';

/** Hard ceiling for any single voice before the master bus. Keeps the sum well below clipping. */
export const MAX_VOICE_GAIN = 0.25;
/** Ceiling for the master gain at full volume. */
export const MAX_MASTER_GAIN = 0.8;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
export const clampGain = (g: number, max = MAX_VOICE_GAIN) => clamp(g, 0, max);

/** Volume slider (0 to 1) to master gain: a squared curve, which sounds even to the ear. */
export function volumeToGain(volume: number): number {
  const v = clamp(volume, 0, 1);
  return v * v * MAX_MASTER_GAIN;
}

/** Low, warm base pitches per machine type (Hz). Nothing above a soft cello range. */
export const HUM_BASE: Record<MachineType, number> = {
  mixer: 72, pump: 92, chiller: 61, filler: 82, capper: 104, labeller: 112, packer: 87, conveyor: 66, compressor: 77,
};

/** Hum pitch follows throughput: 60 % of the base pitch when idle, the full base pitch at rated speed. */
export function humPitch(type: MachineType, throughput: number): number {
  return HUM_BASE[type] * (0.6 + 0.4 * clamp(throughput, 0, 1));
}

/** Powered machines idle quietly; failed or tripped machines are silent. */
export function humLevel(runState: RunState, throughput: number): number {
  if (runState === 'failed' || runState === 'tripped') return 0;
  return 0.25 + 0.75 * clamp(throughput, 0, 1);
}

/** Roughness 0 to 1 from the scene's vibration value (0 = calm, 1 = strong). */
export function roughness(vibration: number): number {
  return clamp(vibration, 0, 1) ** 1.5;
}

/** Distance falloff: 1 at the camera target, about 0.5 at `ref` units, never below 0.05. */
export function distanceGain(distance: number, ref = 6): number {
  const d = Math.max(0, distance) / ref;
  return clamp(1 / (1 + d * d), 0.05, 1);
}

export interface Listener {
  x: number;
  z: number;
  /** View heading on the slab, radians (0 = looking towards -z), as in CameraMarker. */
  yaw: number;
}

/** Stereo pan -1 (left) to 1 (right) from the machine's offset along the camera's right vector. */
export function panFor(pos: readonly [number, number], l: Listener, spread = 8): number {
  const rx = Math.cos(l.yaw);
  const rz = Math.sin(l.yaw);
  const side = (pos[0] - l.x) * rx + (pos[1] - l.z) * rz;
  return clamp(side / spread, -1, 1) * 0.8;
}

export const distanceTo = (pos: readonly [number, number], l: Listener) => Math.hypot(pos[0] - l.x, pos[1] - l.z);

/** The focused machine plus the `n` others nearest the listener: the only hums that play. */
export function audibleMachines(
  focused: MachineId | null,
  positions: Readonly<Record<MachineId, readonly [number, number]>>,
  l: Listener,
  n = 3,
): MachineId[] {
  const others = (Object.keys(positions) as MachineId[])
    .filter((id) => id !== focused)
    .sort((a, b) => distanceTo(positions[a], l) - distanceTo(positions[b], l) || a.localeCompare(b))
    .slice(0, n);
  return focused ? [focused, ...others] : others;
}

/** Allows at most one event per `minMs`. */
export class RateLimiter {
  private last = -Infinity;
  constructor(private readonly minMs: number) {}
  allow(now: number): boolean {
    if (now - this.last < this.minMs) return false;
    this.last = now;
    return true;
  }
  reset() {
    this.last = -Infinity;
  }
}

/**
 * Milliseconds between process sounds (clinks, puffs) at a throughput, or null when the
 * machine is effectively stopped. Faster line, more frequent sounds, never faster than `floorMs`.
 */
export function processInterval(throughput: number, atRatedMs: number, floorMs = 150): number | null {
  const t = clamp(throughput, 0, 1);
  if (t < 0.05) return null;
  return Math.max(floorMs, atRatedMs / t);
}

const RANK: Record<AlertLevel, number> = { normal: 0, watch: 1, warning: 2, critical: 3 };

export function topLevel(levels: Iterable<AlertLevel>): AlertLevel {
  let top: AlertLevel = 'normal';
  for (const l of levels) if (RANK[l] > RANK[top]) top = l;
  return top;
}

/** Seconds between alarm chimes: Watch and Normal are silent. */
export function alarmPeriod(level: AlertLevel): number | null {
  if (level === 'warning') return 6;
  if (level === 'critical') return 2.5;
  return null;
}

/** True when a machine has just tripped or stopped (failed): the relay-click moment. */
export function justStopped(prev: RunState | undefined, next: RunState): boolean {
  const down = (s: RunState | undefined) => s === 'tripped' || s === 'failed';
  return prev !== undefined && !down(prev) && down(next);
}

/** True when the plant has just entered Critical (for the phone vibration). */
export function enteredCritical(prev: AlertLevel, next: AlertLevel): boolean {
  return next === 'critical' && prev !== 'critical';
}
