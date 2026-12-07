/** Frame-rate independent damping for camera flies. Pure. */
import type { Vec3 } from './types';

/** Fraction of the remaining distance to cover this frame: 1 - e^(-k dt). */
export function dampFactor(k: number, dt: number): number {
  return 1 - Math.exp(-k * Math.max(0, dt));
}

export function dampVec3(cur: Vec3, target: Vec3, k: number, dt: number): Vec3 {
  const f = dampFactor(k, dt);
  return [cur[0] + (target[0] - cur[0]) * f, cur[1] + (target[1] - cur[1]) * f, cur[2] + (target[2] - cur[2]) * f];
}

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function arrived(cur: Vec3, target: Vec3, eps = 0.005): boolean {
  return distance(cur, target) < eps;
}
