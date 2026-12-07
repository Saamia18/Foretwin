import { useEffect, useRef } from 'react';
import { cx } from '../cx';
import { sparkGeometry } from './sparklineMath';

export type TraceColor = 'trace-temp' | 'trace-vib' | 'trace-pres' | 'trace-energy' | 'muted';

interface SparklineProps {
  values: readonly number[];
  color?: TraceColor;
  height?: number;
  /** Accessible summary, e.g. "Temperature, last 60 samples, rising". */
  label: string;
  domain?: readonly [number, number];
  /** Soft area fill under the line. */
  fill?: boolean;
  className?: string;
}

function tokenColor(el: Element, name: string, alpha = 1): string {
  const v = getComputedStyle(el).getPropertyValue(`--${name}`).trim() || '111 103 87';
  return `rgb(${v} / ${alpha})`;
}

/** Hand-written canvas sparkline. Redraws on data change and on resize. */
export function Sparkline({ values, color = 'trace-temp', height = 36, label, domain, fill = true, className }: SparklineProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const w = canvas.clientWidth;
      const h = height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const { points } = sparkGeometry(values, w, h, 3, domain);
      if (points.length === 0) return;
      const first = points[0]!;
      const last = points[points.length - 1]!;
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (const p of points.slice(1)) ctx.lineTo(p.x, p.y);
      if (fill) {
        ctx.save();
        ctx.lineTo(last.x, h);
        ctx.lineTo(first.x, h);
        ctx.closePath();
        ctx.fillStyle = tokenColor(canvas, color, 0.12);
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.moveTo(first.x, first.y);
        for (const p of points.slice(1)) ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = tokenColor(canvas, color);
      ctx.lineWidth = 1.75;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(last.x - 0.5, last.y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = tokenColor(canvas, color);
      ctx.fill();
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [values, color, height, domain, fill]);

  return (
    <canvas ref={ref} role="img" aria-label={label} className={cx('block w-full', className)} style={{ height }} />
  );
}
