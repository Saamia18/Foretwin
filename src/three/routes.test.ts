import { describe, expect, it } from 'vitest';
import { EDGES, ROLES } from '../sim/graph';
import { BOTTLE_SEGMENTS, MACHINES_LAYOUT, SLAB } from './plantLayout';
import { ROUTES } from './routes';
import type { Vec3 } from './types';

const inside = (id: keyof typeof MACHINES_LAYOUT, p: Vec3, slack = 0.15) => {
  const { pos, size } = MACHINES_LAYOUT[id];
  return Math.abs(p[0] - pos[0]) <= size[0] / 2 + slack && Math.abs(p[2] - pos[1]) <= size[2] / 2 + slack;
};

describe('routes', () => {
  it('draws every edge exactly once, as a pipe or a conveyor segment', () => {
    const piped = new Set(ROUTES.map((r) => r.edge));
    const belt = new Set<string>(BOTTLE_SEGMENTS.map((s) => s.edge));
    for (const e of EDGES) {
      if (e.kind === 'carrier') {
        // Carrier edges drive the belt under the machines they carry.
        expect(e.from).toBe(ROLES.carrier);
        continue;
      }
      expect(piped.has(e.id) !== belt.has(e.id), e.id).toBe(true);
    }
  });

  it('starts at the source machine and ends at the target machine', () => {
    for (const r of ROUTES) {
      const e = EDGES.find((x) => x.id === r.edge)!;
      const first = r.paths[0]![0]!;
      const last = r.paths[r.paths.length - 1]!.at(-1)!;
      if (r.kind === 'chilled') {
        // The chilled-water loop stays within the chiller (cabinet and its exchanger).
        for (const p of r.paths.flat()) expect(inside(e.from, p)).toBe(true);
      } else {
        expect(inside(e.from, first), `${r.edge} start`).toBe(true);
        expect(inside(e.to, last), `${r.edge} end`).toBe(true);
      }
    }
  });

  it('stays above the slab and within its edges, with finite points', () => {
    for (const p of ROUTES.flatMap((r) => r.paths.flat())) {
      expect(p.every(Number.isFinite)).toBe(true);
      expect(p[1]).toBeGreaterThan(0);
      expect(Math.abs(p[0])).toBeLessThan(SLAB.w / 2);
      expect(Math.abs(p[2])).toBeLessThan(SLAB.d / 2);
    }
  });

  it('runs product through the heat exchanger on the way to the chilled machine', () => {
    const r = ROUTES.find((x) => x.kind === 'product' && x.edge === `${ROLES.chilledFlow}-${ROLES.chilled}`);
    expect(r?.paths.length).toBe(2);
  });
});
