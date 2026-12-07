import { describe, expect, it } from 'vitest';
import { MACHINE_IDS } from '../sim/types';
import { MACHINES_LAYOUT, SLAB, boxCorners, fitDistance, presetFor } from './layout';
import type { Vec3, ViewName } from './types';

describe('layout', () => {
  it('keeps machines on the slab, upstream to downstream left to right, without overlap', () => {
    const xs = MACHINE_IDS.map((m) => MACHINES_LAYOUT[m].pos[0]);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    for (let i = 1; i < MACHINE_IDS.length; i++) {
      const a = MACHINES_LAYOUT[MACHINE_IDS[i - 1]!];
      const b = MACHINES_LAYOUT[MACHINE_IDS[i]!];
      expect(b.pos[0] - b.size[0] / 2).toBeGreaterThan(a.pos[0] + a.size[0] / 2 - 0.4);
    }
    for (const m of MACHINE_IDS) {
      const { pos, size } = MACHINES_LAYOUT[m];
      expect(Math.abs(pos[0]) + size[0] / 2).toBeLessThan(SLAB.w / 2);
      expect(Math.abs(pos[1]) + size[2] / 2).toBeLessThan(SLAB.d / 2);
    }
  });

  it('fitDistance grows with content size and shrinks with a wider aspect', () => {
    const t: Vec3 = [0, 0, 0];
    const small = fitDistance(boxCorners(t, [1, 1, 1]), t, [0, 0, 1], 38, 1);
    const big = fitDistance(boxCorners(t, [4, 4, 4]), t, [0, 0, 1], 38, 1);
    expect(big).toBeGreaterThan(small * 3);
    const wide = fitDistance(boxCorners(t, [8, 1, 1]), t, [0, 0, 1], 38, 2);
    const narrow = fitDistance(boxCorners(t, [8, 1, 1]), t, [0, 0, 1], 38, 0.6);
    expect(wide).toBeLessThan(narrow);
  });

  it('every preset sits above the slab and in front of its target', () => {
    const views: ViewName[] = ['overview', 'top', ...MACHINE_IDS];
    for (const aspect of [0.5, 1, 1.6]) {
      for (const v of views) {
        const p = presetFor(v, aspect);
        expect(p.position.every(Number.isFinite)).toBe(true);
        expect(p.position[1]).toBeGreaterThan(p.target[1]);
        const d = Math.hypot(...(p.position.map((x, i) => x - p.target[i]!) as Vec3));
        expect(d).toBeGreaterThan(2);
        expect(d).toBeLessThan(60);
      }
    }
  });

  it('close-ups are nearer than the overview', () => {
    const o = presetFor('overview', 1.2);
    const m = presetFor('M3', 1.2);
    const dist = (p: typeof o) => Math.hypot(...(p.position.map((x, i) => x - p.target[i]!) as Vec3));
    expect(dist(m)).toBeLessThan(dist(o) / 2);
  });
});
