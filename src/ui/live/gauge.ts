/**
 * Vibration gauge geometry. Display bands, not alarms: sage up to halfway between the healthy
 * nominal and the fixed baseline limit, mustard up to that limit, terracotta above it.
 * The scale runs to 1.5 x the limit.
 */
import type { ChannelSpec } from '../../sim/config';

export const GAUGE_SWEEP = 240;
const START = -120;

export interface GaugeZones {
  max: number;
  warn: number;
  limit: number;
}

export function gaugeZones(spec: ChannelSpec): GaugeZones {
  return { max: spec.limit * 1.5, warn: (spec.nominal + spec.limit) / 2, limit: spec.limit };
}

/** Needle angle in degrees (0 = straight up), clamped to the sweep; NaN reads as 0. */
export function gaugeAngle(value: number, max: number): number {
  const k = Number.isFinite(value) && max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return START + GAUGE_SWEEP * k;
}

export type Band = 'ok' | 'warn' | 'crit';

export function bandOf(value: number, z: GaugeZones): Band {
  if (!(value >= z.warn)) return 'ok';
  return value >= z.limit ? 'crit' : 'warn';
}

/** SVG arc path on a circle of radius r centred at (cx, cy), between two gauge angles. */
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const pt = (a: number) => {
    const rad = ((a - 90) * Math.PI) / 180;
    return `${(cx + r * Math.cos(rad)).toFixed(2)} ${(cy + r * Math.sin(rad)).toFixed(2)}`;
  };
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M ${pt(a0)} A ${r} ${r} 0 ${large} 1 ${pt(a1)}`;
}
