import { describe, expect, it } from 'vitest';
import { BOTTLE_SEGMENTS, CONVEYOR } from './plantLayout';
import { BOTTLE_PITCH, BOTTLE_R, lanesFor, queueCount, queueLayout, type QueueSpec } from './queueLayout';

const spec: QueueSpec = { x0: 0, x1: 1.8, capacity: 24, z: 1, width: 0.5 };

describe('queueLayout', () => {
  it('shows round(fill x capacity) bottles, within one bottle of the buffer level', () => {
    for (let f = 0; f <= 1.0001; f += 0.01) {
      const n = queueLayout(f, spec).length;
      expect(n).toBe(queueCount(f, spec.capacity));
      expect(Math.abs(n - f * spec.capacity)).toBeLessThanOrEqual(0.5 + 1e-9);
    }
  });

  it('handles the ends and bad input', () => {
    expect(queueLayout(0, spec)).toHaveLength(0);
    expect(queueLayout(1, spec)).toHaveLength(24);
    expect(queueLayout(1.7, spec)).toHaveLength(24);
    expect(queueLayout(-1, spec)).toHaveLength(0);
    expect(queueLayout(Number.NaN, spec)).toHaveLength(0);
  });

  it('packs from the downstream end and stays on the segment and the belt', () => {
    const pts = queueLayout(0.25, spec);
    const xs = pts.map((p) => p[0]);
    expect(Math.max(...xs)).toBeGreaterThan(spec.x1 - BOTTLE_PITCH);
    for (const [x, z] of queueLayout(1, spec)) {
      expect(x).toBeGreaterThanOrEqual(spec.x0);
      expect(x).toBeLessThanOrEqual(spec.x1);
      expect(Math.abs(z - spec.z)).toBeLessThanOrEqual(spec.width / 2);
    }
  });

  it('grows the queue upstream as the fill rises (no bottle jumps downstream)', () => {
    const a = queueLayout(0.3, spec);
    const b = queueLayout(0.6, spec);
    a.forEach((p, i) => expect(b[i]).toEqual(p));
  });

  it('fits every real conveyor segment when full, without overlapping bottles', () => {
    for (const s of BOTTLE_SEGMENTS) {
      const q: QueueSpec = { x0: s.x0, x1: s.x1, capacity: s.bottles, z: CONVEYOR.z, width: CONVEYOR.width - 0.06 };
      const pts = queueLayout(1, q);
      expect(pts).toHaveLength(s.bottles);
      expect(lanesFor(q)).toBeGreaterThanOrEqual(1);
      for (let i = 0; i < pts.length; i++)
        for (let j = i + 1; j < pts.length; j++) {
          const d = Math.hypot(pts[i]![0] - pts[j]![0], pts[i]![1] - pts[j]![1]);
          expect(d).toBeGreaterThanOrEqual(2 * BOTTLE_R);
        }
    }
  });
});
