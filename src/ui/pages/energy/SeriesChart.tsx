/** Canvas chart for a whole simulated run (fixed arrays), drawn with the shared strip-chart helpers. */
import { useEffect, useRef } from 'react';
import type { TraceColor } from '../../components/Sparkline';
import { cssRgb, drawRuns, fitCanvas } from '../../charts/canvas';
import { cx } from '../../cx';

export interface ChartSeries { values: readonly number[]; color: TraceColor | 'crit-ink'; dash?: number[]; width?: number; area?: boolean }

export function SeriesChart({ series, bands = [], marker, height, label, className }: {
  series: readonly ChartSeries[];
  /** Index ranges to shade (e.g. flagged intervals). */
  bands?: readonly { start: number; end: number }[];
  /** Index of a vertical marker (the time shown in the scene). */
  marker?: number;
  height: number;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const draw = () => {
      const w = fitCanvas(canvas, ctx, height);
      const n = Math.max(...series.map((s) => s.values.length), 2);
      let lo = Infinity, hi = -Infinity;
      for (const s of series) for (const v of s.values) if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      if (!Number.isFinite(lo)) return;
      lo = Math.min(lo, 0);
      hi += Math.max((hi - lo) * 0.08, 1e-3);
      const pt = 4;
      const x = (i: number) => (i / (n - 1)) * w;
      const y = (v: number) => pt + (1 - (v - lo) / (hi - lo || 1)) * (height - 2 * pt);
      ctx.fillStyle = cssRgb(canvas, 'warn', 0.16);
      for (const b of bands) ctx.fillRect(x(b.start), 0, Math.max(2, x(b.end) - x(b.start)), height);
      for (const s of series) {
        drawRuns(ctx, s.values.length, (i) => s.values[i]!, x, y, {
          stroke: cssRgb(canvas, s.color), width: s.width, dash: s.dash, area: s.area ? cssRgb(canvas, s.color, 0.12) : undefined, bottom: height,
        });
      }
      if (marker !== undefined) {
        ctx.strokeStyle = cssRgb(canvas, 'ink', 0.5);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x(marker), 0);
        ctx.lineTo(x(marker), height);
        ctx.stroke();
      }
      ctx.font = '10px "JetBrains Mono Variable", monospace';
      ctx.fillStyle = cssRgb(canvas, 'muted');
      ctx.textBaseline = 'top';
      ctx.fillText(`${hi.toFixed(1)} kW`, 3, 2);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [series, bands, marker, height]);
  return <canvas ref={ref} role="img" aria-label={label} className={cx('block w-full', className)} style={{ height }} />;
}
