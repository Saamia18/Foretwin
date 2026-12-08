import { describe, expect, it } from 'vitest';
import { beadDistances, pointAt, polyline } from './paths';

describe('polyline', () => {
  const p = polyline([[0, 0, 0], [1, 0, 0], [1, 2, 0]]);
  it('measures length and interpolates by arc length', () => {
    expect(p.length).toBe(3);
    expect(pointAt(p, 0.5)).toEqual([0.5, 0, 0]);
    expect(pointAt(p, 2)).toEqual([1, 1, 0]);
    expect(pointAt(p, 9)).toEqual([1, 2, 0]);
  });
  it('beads advance with travel and stay on the line', () => {
    const a = beadDistances(3, 0.5, 0.1);
    const b = beadDistances(3, 0.5, 0.2);
    expect(b[0]! - a[0]!).toBeCloseTo(0.1, 12);
    expect(a.every((s) => s >= 0 && s < 3)).toBe(true);
  });
});
