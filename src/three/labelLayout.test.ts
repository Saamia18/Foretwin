import { describe, expect, it } from 'vitest';
import { boxAt, clampShift, hiddenByOverlap, layoutLabels, overlaps, type LabelBox } from './labelLayout';

const box = (id: string, x: number, y = 100, w = 100, h = 30): LabelBox => ({ id, x, y, w, h });

describe('layoutLabels', () => {
  it('keeps well-separated labels on level 0', () => {
    expect(layoutLabels([box('a', 0), box('b', 200), box('c', 400)])).toEqual({ a: 0, b: 0, c: 0 });
  });

  it('stacks overlapping labels so none overlap', () => {
    const boxes = [box('a', 0), box('b', 40), box('c', 80), box('d', 120)];
    const levels = layoutLabels(boxes);
    const placed = boxes.map((b) => boxAt(b, levels[b.id]!, 6));
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) expect(overlaps(placed[i]!, placed[j]!)).toBe(false);
    }
    expect(Math.max(...Object.values(levels))).toBeGreaterThan(0);
  });

  it('reuses a free lower level when possible', () => {
    const levels = layoutLabels([box('a', 0), box('b', 50), box('c', 200)]);
    expect(levels).toEqual({ a: 0, b: 1, c: 0 });
  });

  it('is deterministic and independent of input order', () => {
    const a = layoutLabels([box('a', 0), box('b', 50), box('c', 90)]);
    const b = layoutLabels([box('c', 90), box('a', 0), box('b', 50)]);
    expect(a).toEqual(b);
  });

  it('never lifts a label above minTop', () => {
    const levels = layoutLabels([box('a', 0, 80), box('b', 10, 80), box('c', 20, 80)], 6, 4, 0);
    // y = 80, h = 30, gap 6: level 1 top = 80 - 36 - 30 = 14 >= 0; level 2 would be negative.
    expect(Math.max(...Object.values(levels))).toBeLessThanOrEqual(1);
  });

  it('caps the level', () => {
    const boxes = Array.from({ length: 10 }, (_, i) => box(String(i), i));
    expect(Math.max(...Object.values(layoutLabels(boxes, 6, 3)))).toBe(3);
  });
});

describe('hiddenByOverlap', () => {
  it('hides nothing when the stacked labels are clear', () => {
    const boxes = [box('a', 0), box('b', 40), box('c', 300)];
    const levels = layoutLabels(boxes, 6);
    expect(hiddenByOverlap(boxes, levels, 6, () => 0).size).toBe(0);
  });

  it('keeps the higher-priority label when the roof forces a clash, and the rest never overlap', () => {
    const boxes = [box('calm', 0, 40), box('urgent', 20, 40), box('far', 400, 40)];
    const levels = layoutLabels(boxes, 6, 4, 0); // roof at level 0: they cannot stack
    const hidden = hiddenByOverlap(boxes, levels, 6, (id) => (id === 'urgent' ? 2 : 1));
    expect([...hidden]).toEqual(['calm']);
    const shown = boxes.filter((b) => !hidden.has(b.id)).map((b) => boxAt(b, levels[b.id]!, 6));
    for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) expect(overlaps(shown[i]!, shown[j]!)).toBe(false);
  });
});

describe('clampShift', () => {
  it('leaves labels inside the canvas alone and pulls edge labels in', () => {
    expect(clampShift(200, 100, 400)).toBe(0);
    expect(clampShift(10, 100, 400)).toBe(44);
    expect(clampShift(395, 100, 400)).toBe(-49);
  });
});
