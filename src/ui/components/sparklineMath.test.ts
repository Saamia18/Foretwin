import { describe, expect, it } from 'vitest';
import { sparkGeometry } from './sparklineMath';

describe('sparkGeometry', () => {
  it('spans the full width and maps min to bottom, max to top', () => {
    const g = sparkGeometry([0, 5, 10], 100, 20, 0);
    expect(g.points).toEqual([
      { x: 0, y: 20 },
      { x: 50, y: 10 },
      { x: 100, y: 0 },
    ]);
    expect([g.min, g.max]).toEqual([0, 10]);
  });

  it('respects vertical padding', () => {
    const g = sparkGeometry([1, 2], 10, 20, 4);
    expect(g.points[0]?.y).toBe(16);
    expect(g.points[1]?.y).toBe(4);
  });

  it('puts a flat series at mid-height', () => {
    const g = sparkGeometry([3, 3, 3], 10, 10, 0);
    expect(g.points.every((p) => p.y === 5)).toBe(true);
  });

  it('skips non-finite values but keeps their x slot', () => {
    const g = sparkGeometry([0, NaN, 10], 100, 10, 0);
    expect(g.points.map((p) => p.x)).toEqual([0, 100]);
  });

  it('uses a fixed domain when given', () => {
    const g = sparkGeometry([5], 10, 10, 0, [0, 10]);
    expect(g.points[0]).toEqual({ x: 5, y: 5 });
  });

  it('returns no points for empty input or zero size', () => {
    expect(sparkGeometry([], 10, 10).points).toEqual([]);
    expect(sparkGeometry([1, 2], 0, 10).points).toEqual([]);
  });
});
