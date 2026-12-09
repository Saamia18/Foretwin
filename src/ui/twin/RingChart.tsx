/**
 * Canvas strip chart drawn straight from a live ring buffer. It redraws when the store's
 * version changes (at most 10 times a second), without a React render. NaN samples
 * (data link cut, sensor dropout) leave a gap. Newest sample on the right.
 */
import { useEffect, useRef } from 'react';
import type { MachineId } from '../../sim/types';
import type { TraceColor } from '../components/Sparkline';
import { cssRgb, drawRefLine, drawRuns, fitCanvas } from '../charts/canvas';
import { cx } from '../cx';
import { HISTORY_SAMPLES, type Series } from '../live/history';
import { liveHistory, useLiveSim } from '../liveSim';

interface RingChartProps {
  machine: MachineId;
  series: Series;
  color: TraceColor;
  height: number;
  /** Accessible description. */
  label: string;
  /** Fixed range; otherwise fitted to the data (and the threshold). */
  domain?: readonly [number, number];
  /** Dashed reference line, e.g. the fixed alarm limit. */
  threshold?: { value: number; label: string };
  /** Draw the soft area under the line. */
  fill?: boolean;
  className?: string;
}

const rgb = cssRgb;

export function RingChart({ machine, series, color, height, label, domain, threshold, fill = false, className }: RingChartProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const ring = liveHistory[machine][series];
    const colors = { line: rgb(canvas, color), area: rgb(canvas, color, 0.12), stale: rgb(canvas, 'faint'), ref: rgb(canvas, 'crit-ink', 0.7), text: rgb(canvas, 'muted') };
    const draw = () => {
      const w = fitCanvas(canvas, ctx, height);
      const n = ring.length;
      let lo = domain?.[0] ?? Infinity;
      let hi = domain?.[1] ?? -Infinity;
      if (!domain) {
        for (let i = 0; i < n; i++) {
          const v = ring.at(i);
          if (Number.isFinite(v)) {
            lo = Math.min(lo, v);
            hi = Math.max(hi, v);
          }
        }
        if (threshold) {
          lo = Math.min(lo, threshold.value);
          hi = Math.max(hi, threshold.value);
        }
        if (!Number.isFinite(lo)) return;
        const pad = Math.max((hi - lo) * 0.12, Math.abs(hi) * 0.02, 1e-3);
        lo -= pad;
        hi += pad;
      }
      const pt = 4;
      const y = (v: number) => pt + (1 - (v - lo) / (hi - lo || 1)) * (height - 2 * pt);
      const dx = w / (HISTORY_SAMPLES - 1);
      const x = (i: number) => w - (n - 1 - i) * dx;
      const linkUp = useLiveSim.getState().linkUp;

      if (threshold) drawRefLine(ctx, w, y(threshold.value), threshold.label, colors.ref, colors.text);

      const stroke = linkUp ? colors.line : colors.stale;
      drawRuns(ctx, n, (i) => ring.at(i), x, y, { stroke, area: fill && linkUp ? colors.area : undefined, bottom: height });
      const lastV = n ? ring.at(n - 1) : NaN;
      if (Number.isFinite(lastV)) {
        ctx.beginPath();
        ctx.arc(x(n - 1) - 2, y(lastV), 2.5, 0, Math.PI * 2);
        ctx.fillStyle = linkUp ? colors.line : colors.stale;
        ctx.fill();
      }
    };
    draw();
    const unsub = useLiveSim.subscribe((s, p) => {
      if (s.version !== p.version || s.linkUp !== p.linkUp) draw();
    });
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => {
      unsub();
      ro.disconnect();
    };
  }, [machine, series, color, height, domain, threshold?.value, threshold?.label, fill]);

  return <canvas ref={ref} role="img" aria-label={label} className={cx('block w-full', className)} style={{ height }} />;
}
