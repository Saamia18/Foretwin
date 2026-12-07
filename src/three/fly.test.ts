import { describe, expect, it } from 'vitest';
import { arrived, dampFactor, dampVec3 } from './fly';
import type { Vec3 } from './types';

describe('fly damping', () => {
  it('is frame-rate independent', () => {
    let a: Vec3 = [0, 0, 0];
    for (let i = 0; i < 60; i++) a = dampVec3(a, [10, 0, 0], 4, 1 / 60);
    const b = dampVec3([0, 0, 0], [10, 0, 0], 4, 1);
    expect(a[0]).toBeCloseTo(b[0], 6);
  });

  it('approaches but never overshoots', () => {
    let a: Vec3 = [0, 0, 0];
    for (let i = 0; i < 400; i++) {
      a = dampVec3(a, [1, 2, 3], 5, 1 / 30);
      expect(a[0]).toBeLessThanOrEqual(1);
    }
    expect(arrived(a, [1, 2, 3])).toBe(true);
  });

  it('dampFactor is 0 for no time and tends to 1', () => {
    expect(dampFactor(4, 0)).toBe(0);
    expect(dampFactor(4, -1)).toBe(0);
    expect(dampFactor(4, 10)).toBeGreaterThan(0.9999);
  });
});
