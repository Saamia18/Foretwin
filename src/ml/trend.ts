/**
 * Illustrative time-to-threshold: a straight-line fit to a health index, extrapolated to the
 * fixed limit. Always shown as "illustrative estimate, not remaining useful life".
 *
 * Health index = how far the worst channel has moved from its healthy nominal towards its fixed
 * baseline limit: 0 at nominal, 1 at the limit (pressure counts downwards).
 */
import { CHANNEL_SPECS, CHANNELS } from '../sim/config';
import type { MachineId, Reading } from '../sim/types';

export function healthIndex(machine: MachineId, r: Pick<Reading, 'temp' | 'vib' | 'press' | 'energy'>): number {
  let worst = NaN;
  for (const c of CHANNELS) {
    const s = CHANNEL_SPECS[machine][c];
    const v = r[c];
    if (!Number.isFinite(v)) continue;
    const span = s.limit - s.nominal;
    const h = span !== 0 ? (v - s.nominal) / span : 0;
    worst = Number.isFinite(worst) ? Math.max(worst, h) : h;
  }
  return worst;
}

export interface LineFit {
  slope: number;
  intercept: number;
  r2: number;
}

/** Least-squares line through (i, y[i]), skipping NaN; null with fewer than 3 points. */
export function fitLine(y: readonly number[]): LineFit | null {
  const pts = y.map((v, i) => [i, v] as const).filter(([, v]) => Number.isFinite(v));
  const n = pts.length;
  if (n < 3) return null;
  const mx = pts.reduce((s, [x]) => s + x, 0) / n;
  const my = pts.reduce((s, [, v]) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const [x, v] of pts) {
    sxy += (x - mx) * (v - my);
    sxx += (x - mx) ** 2;
    syy += (v - my) ** 2;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const r2 = syy > 0 ? (sxy * sxy) / (sxx * syy) : 0;
  return { slope, intercept: my - slope * mx, r2 };
}

export const TREND_RULE = { samples: 40, minR2: 0.6, maxSamples: 600 } as const;

/**
 * Samples until the fitted health-index trend reaches 1, or null when there is no clear rising
 * trend (slope <= 0, poor fit, already past the limit, or further out than maxSamples).
 */
export function timeToThreshold(hi: readonly number[], rule = TREND_RULE): number | null {
  const fit = fitLine(hi.slice(-rule.samples));
  if (!fit || fit.slope <= 0 || fit.r2 < rule.minR2) return null;
  const n = Math.min(hi.length, rule.samples);
  const now = fit.intercept + fit.slope * (n - 1);
  if (now >= 1) return null;
  const t = (1 - now) / fit.slope;
  return t <= rule.maxSamples ? t : null;
}
