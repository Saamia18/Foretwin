/**
 * Shared canvas strip-chart drawing (the live RingChart and the Energy view): theme colours from
 * CSS variables, HiDPI sizing, gap-aware lines (NaN leaves a gap) and dashed reference lines.
 */

/** A theme colour from a CSS variable holding "r g b". */
export const cssRgb = (el: Element, name: string, a = 1) => `rgb(${getComputedStyle(el).getPropertyValue(`--${name}`).trim() || '111 103 87'} / ${a})`;

/** Sizes the canvas for its CSS width and the device pixel ratio; returns the CSS width. */
export function fitCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, height: number): number {
  const w = canvas.clientWidth;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(height * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, height);
  return w;
}

/** Draws runs of finite values as separate paths so gaps stay gaps; optional soft area underneath. */
export function drawRuns(
  ctx: CanvasRenderingContext2D, n: number, at: (i: number) => number, x: (i: number) => number, y: (v: number) => number,
  style: { stroke: string; width?: number; dash?: number[]; area?: string; bottom?: number },
): void {
  ctx.save();
  ctx.lineWidth = style.width ?? 1.75;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash(style.dash ?? []);
  let i = 0;
  while (i < n) {
    while (i < n && !Number.isFinite(at(i))) i++;
    const s = i;
    while (i < n && Number.isFinite(at(i))) i++;
    if (i - s < 1) continue;
    ctx.beginPath();
    ctx.moveTo(x(s), y(at(s)));
    for (let k = s + 1; k < i; k++) ctx.lineTo(x(k), y(at(k)));
    if (i - s === 1) ctx.lineTo(x(s) + 0.5, y(at(s)));
    ctx.strokeStyle = style.stroke;
    ctx.stroke();
    if (style.area && style.bottom !== undefined) {
      ctx.lineTo(x(i - 1), style.bottom);
      ctx.lineTo(x(s), style.bottom);
      ctx.closePath();
      ctx.fillStyle = style.area;
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Dashed horizontal reference line with a small label. */
export function drawRefLine(ctx: CanvasRenderingContext2D, w: number, yv: number, label: string, stroke: string, text: string): void {
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, yv);
  ctx.lineTo(w, yv);
  ctx.stroke();
  ctx.restore();
  ctx.font = '10px "JetBrains Mono Variable", monospace';
  ctx.fillStyle = text;
  ctx.textAlign = 'left';
  ctx.textBaseline = yv < 14 ? 'top' : 'bottom';
  ctx.fillText(label, 3, yv < 14 ? yv + 2 : yv - 2);
}
