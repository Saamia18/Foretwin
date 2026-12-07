/** Pure geometry for the Sparkline canvas chart. */

export interface Point {
  x: number;
  y: number;
}

export interface SparkGeometry {
  points: Point[];
  min: number;
  max: number;
}

/**
 * Maps values onto a width x height box with `pad` pixels of vertical padding.
 * Non-finite values (sensor dropouts) are skipped. A flat series sits mid-height.
 * Optional fixed `domain` keeps several sparklines on the same scale.
 */
export function sparkGeometry(
  values: readonly number[],
  width: number,
  height: number,
  pad = 2,
  domain?: readonly [number, number],
): SparkGeometry {
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0 || width <= 0 || height <= 0) return { points: [], min: 0, max: 0 };
  const min = domain ? domain[0] : Math.min(...finite);
  const max = domain ? domain[1] : Math.max(...finite);
  const span = max - min;
  const n = values.length;
  const stepX = n > 1 ? width / (n - 1) : 0;
  const innerH = Math.max(0, height - pad * 2);
  const points: Point[] = [];
  values.forEach((v, i) => {
    if (!Number.isFinite(v)) return;
    const t = span > 0 ? (v - min) / span : 0.5;
    points.push({ x: n > 1 ? i * stepX : width / 2, y: pad + (1 - t) * innerH });
  });
  return { points, min, max };
}
