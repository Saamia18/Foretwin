/** Polylines with arc-length lookup, for beads and pulses travelling along pipes. Pure. */
import type { Vec3 } from '../types';

export interface Polyline {
  points: Vec3[];
  /** Cumulative length at each point. */
  cum: number[];
  length: number;
}

export function polyline(points: Vec3[]): Polyline {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    cum.push(cum[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  return { points, cum, length: cum[cum.length - 1]! };
}

/** Point at distance s along the line (clamped to its ends). */
export function pointAt(p: Polyline, s: number, out: Vec3 = [0, 0, 0]): Vec3 {
  const d = Math.min(p.length, Math.max(0, s));
  let i = 1;
  while (i < p.cum.length - 1 && p.cum[i]! < d) i++;
  const a = p.points[i - 1]!;
  const b = p.points[i]!;
  const seg = p.cum[i]! - p.cum[i - 1]!;
  const u = seg > 0 ? (d - p.cum[i - 1]!) / seg : 0;
  out[0] = a[0] + (b[0] - a[0]) * u;
  out[1] = a[1] + (b[1] - a[1]) * u;
  out[2] = a[2] + (b[2] - a[2]) * u;
  return out;
}

/** Distances of beads spaced `spacing` apart along a line of `length`, shifted by `travel`. */
export function beadDistances(length: number, spacing: number, travel: number): number[] {
  const out: number[] = [];
  const start = ((travel % spacing) + spacing) % spacing;
  for (let s = start; s < length; s += spacing) out.push(s);
  return out;
}
