/**
 * Stacks labels so none overlap. Each label sits above its anchor; if it would collide
 * with a label already placed, it moves up a level (its leader line gets longer). Pure.
 */

export interface LabelBox {
  id: string;
  /** Anchor in screen pixels: horizontal centre, and the y the label's bottom sits at on level 0. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Placed {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function boxAt(b: LabelBox, level: number, gap: number): Placed {
  const bottom = b.y - level * (b.h + gap);
  return { left: b.x - b.w / 2, right: b.x + b.w / 2, top: bottom - b.h, bottom };
}

export function overlaps(a: Placed, b: Placed, pad = 0): boolean {
  return a.left < b.right + pad && b.left < a.right + pad && a.top < b.bottom + pad && b.top < a.bottom + pad;
}

/**
 * Returns a level per id. Labels are placed left to right; ties keep input order.
 * A label never rises above minTop (the top of the canvas), even if that means a collision.
 */
export function layoutLabels(boxes: readonly LabelBox[], gap = 6, maxLevel = 4, minTop = -Infinity): Record<string, number> {
  const order = boxes.map((b, i) => ({ b, i })).sort((p, q) => p.b.x - q.b.x || p.i - q.i);
  const placed: Placed[] = [];
  const levels: Record<string, number> = {};
  for (const { b } of order) {
    const roof = Math.max(0, Math.min(maxLevel, Math.floor((b.y - b.h - minTop) / (b.h + gap))));
    let level = 0;
    while (level < roof && placed.some((p) => overlaps(p, boxAt(b, level, gap), gap / 2))) level++;
    placed.push(boxAt(b, level, gap));
    levels[b.id] = level;
  }
  return levels;
}

/**
 * Labels that still overlap after stacking (because they hit the roof). Keeps the higher-priority
 * label of each clash and returns the ids to hide, so the visible labels never overlap.
 */
export function hiddenByOverlap(
  boxes: readonly LabelBox[],
  levels: Readonly<Record<string, number>>,
  gap: number,
  priority: (id: string) => number,
): Set<string> {
  const order = [...boxes].sort((a, b) => priority(b.id) - priority(a.id));
  const kept: Placed[] = [];
  const hidden = new Set<string>();
  for (const b of order) {
    const p = boxAt(b, levels[b.id] ?? 0, gap);
    if (kept.some((k) => overlaps(k, p))) hidden.add(b.id);
    else kept.push(p);
  }
  return hidden;
}

/** Horizontal shift that keeps a label of width w, centred at x, inside [pad, width - pad]. */
export function clampShift(x: number, w: number, width: number, pad = 4): number {
  const lo = pad + w / 2;
  const hi = width - pad - w / 2;
  return hi < lo ? width / 2 - x : Math.min(hi, Math.max(lo, x)) - x;
}
