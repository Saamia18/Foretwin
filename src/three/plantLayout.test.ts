import { describe, expect, it } from 'vitest';
import { BUFFERS, MACHINES } from '../sim/config';
import { MATERIAL_CHAIN, ROLES } from '../sim/graph';
import { MACHINE_IDS } from '../sim/types';
import { boxCorners, fitDistance, presetFor } from './layout';
import { BOTTLE_SEGMENTS, CONVEYOR, MACHINES_LAYOUT, SLAB } from './plantLayout';
import type { Vec3, ViewName } from './types';

const x = (id: (typeof MACHINE_IDS)[number]) => MACHINES_LAYOUT[id].pos[0];
const z = (id: (typeof MACHINE_IDS)[number]) => MACHINES_LAYOUT[id].pos[1];

describe('plant layout', () => {
  it('keeps every machine on the slab', () => {
    for (const id of MACHINE_IDS) {
      const { pos, size } = MACHINES_LAYOUT[id];
      expect(Math.abs(pos[0]) + size[0] / 2).toBeLessThan(SLAB.w / 2);
      expect(Math.abs(pos[1]) + size[2] / 2).toBeLessThan(SLAB.d / 2);
    }
  });

  it('has no overlapping footprints', () => {
    for (let i = 0; i < MACHINE_IDS.length; i++)
      for (let j = i + 1; j < MACHINE_IDS.length; j++) {
        const a = MACHINES_LAYOUT[MACHINE_IDS[i]!];
        const b = MACHINES_LAYOUT[MACHINE_IDS[j]!];
        const ox = Math.abs(a.pos[0] - b.pos[0]) < (a.size[0] + b.size[0]) / 2;
        const oz = Math.abs(a.pos[1] - b.pos[1]) < (a.size[2] + b.size[2]) / 2;
        expect(ox && oz, `${MACHINE_IDS[i]} overlaps ${MACHINE_IDS[j]}`).toBe(false);
      }
  });

  it('puts the material chain on the front row, left to right', () => {
    const xs = MATERIAL_CHAIN.map(x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    for (const id of MATERIAL_CHAIN) expect(z(id)).toBe(z(MATERIAL_CHAIN[0]!));
  });

  it('places the chiller behind, between the pump and the filler', () => {
    expect(z(ROLES.chiller)).toBeLessThan(z(ROLES.chilled));
    expect(x(ROLES.chiller)).toBeGreaterThan(x(ROLES.chilledFlow));
    expect(x(ROLES.chiller)).toBeLessThan(x(ROLES.chilled));
  });

  it('places the compressor behind, between its air users', () => {
    const users = ROLES.airUsers.map(x);
    expect(z(ROLES.airSource)).toBeLessThan(z(ROLES.airUsers[0]!));
    expect(x(ROLES.airSource)).toBeGreaterThanOrEqual(Math.min(...users));
    expect(x(ROLES.airSource)).toBeLessThanOrEqual(Math.max(...users));
  });

  it('places the conveyor drive in front, within the carried span', () => {
    const carried = ROLES.carried.map(x);
    expect(z(ROLES.carrier)).toBeGreaterThan(z(ROLES.carried[0]!));
    expect(x(ROLES.carrier)).toBeGreaterThan(Math.min(...carried));
    expect(x(ROLES.carrier)).toBeLessThan(Math.max(...carried));
  });

  it('splits the conveyor into contiguous bottle segments with capacities from config', () => {
    expect(BOTTLE_SEGMENTS.length).toBeGreaterThan(0);
    expect(BOTTLE_SEGMENTS[0]!.from).toBe(ROLES.chilled);
    for (const s of BOTTLE_SEGMENTS) {
      expect(s.x1).toBeGreaterThan(s.x0);
      expect(s.x0).toBeGreaterThanOrEqual(CONVEYOR.x0 - 1e-9);
      expect(s.x1).toBeLessThanOrEqual(CONVEYOR.x1 + 1e-9);
      expect(s.bottles).toBe(BUFFERS[s.edge].bottles);
      expect(MACHINES[s.to].zone).toBe('line');
    }
  });
});

describe('camera presets', () => {
  it('fitDistance grows with content size and shrinks with a wider aspect', () => {
    const t: Vec3 = [0, 0, 0];
    const small = fitDistance(boxCorners(t, [1, 1, 1]), t, [0, 0, 1], 38, 1);
    const big = fitDistance(boxCorners(t, [4, 4, 4]), t, [0, 0, 1], 38, 1);
    expect(big).toBeGreaterThan(small * 3);
    const wide = fitDistance(boxCorners(t, [8, 1, 1]), t, [0, 0, 1], 38, 2);
    const narrow = fitDistance(boxCorners(t, [8, 1, 1]), t, [0, 0, 1], 38, 0.6);
    expect(wide).toBeLessThan(narrow);
  });

  it('every preset sits above its target at a sensible distance', () => {
    const views: ViewName[] = ['overview', 'top', 'prep', 'line', 'utilities', ...MACHINE_IDS];
    for (const aspect of [0.5, 1, 1.6]) {
      for (const v of views) {
        const p = presetFor(v, aspect);
        expect(p.position.every(Number.isFinite)).toBe(true);
        expect(p.position[1]).toBeGreaterThan(p.target[1]);
        const d = Math.hypot(...(p.position.map((c, i) => c - p.target[i]!) as Vec3));
        expect(d).toBeGreaterThan(2);
        expect(d).toBeLessThan(90);
      }
    }
  });

  it('close-ups are nearer than zones, and zones nearer than the overview', () => {
    const dist = (v: ViewName) => {
      const p = presetFor(v, 1.6);
      return Math.hypot(...(p.position.map((c, i) => c - p.target[i]!) as Vec3));
    };
    expect(dist('M4')).toBeLessThan(dist('line'));
    expect(dist('prep')).toBeLessThan(dist('overview'));
  });
});
