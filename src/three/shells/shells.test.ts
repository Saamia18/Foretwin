import { Box3, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { MACHINE_TYPES } from '../../sim/types';
import { FOOTPRINTS } from '../plantLayout';
import { SHELL_BUILDERS } from './index';
import { MAX_MESHES_PER_MACHINE, meshCount, type Shell } from './types';

/** Slack for flanges and bevels that poke a little past the nominal footprint. */
const TOL = 0.06;

function allGeometry(s: Shell): Array<[string, BufferGeometry, [number, number, number]]> {
  return [
    ...Object.entries(s.parts).map(([k, g]) => [k, g!, [0, 0, 0]] as [string, BufferGeometry, [number, number, number]]),
    ...Object.entries(s.keyed).map(([k, p]) => {
      // Level liquids are unit height and scaled to the level at runtime: measure them full.
      const geo = s.level?.key === k ? p.geo.clone().scale(1, s.level.height, 1) : p.geo;
      return [k, geo, p.pivot] as [string, BufferGeometry, [number, number, number]];
    }),
  ];
}

describe.each(MACHINE_TYPES)('%s shell', (type) => {
  const shell = SHELL_BUILDERS[type]();
  const f = FOOTPRINTS[type];

  it(`draws at most ${MAX_MESHES_PER_MACHINE} meshes`, () => {
    expect(meshCount(shell)).toBeLessThanOrEqual(MAX_MESHES_PER_MACHINE);
    expect(meshCount(shell)).toBeGreaterThan(1);
  });

  it('has finite geometry that fits its footprint', () => {
    const all = new Box3();
    for (const [name, geo, pivot] of allGeometry(shell)) {
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) expect(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i)), name).toBe(true);
      geo.computeBoundingBox();
      all.union(geo.boundingBox!.clone().translate(new Vector3(...pivot)));
    }
    expect(all.min.x).toBeGreaterThanOrEqual(-f.w / 2 - TOL);
    expect(all.max.x).toBeLessThanOrEqual(f.w / 2 + TOL);
    expect(all.min.z).toBeGreaterThanOrEqual(-f.d / 2 - TOL);
    expect(all.max.z).toBeLessThanOrEqual(f.d / 2 + TOL);
    expect(all.min.y).toBeGreaterThanOrEqual(-1e-6);
    expect(all.max.y).toBeLessThanOrEqual(f.h + TOL);
  });

  it('puts the sensor puck inside the footprint', () => {
    expect(Math.abs(shell.puck[0])).toBeLessThan(f.w / 2);
    expect(Math.abs(shell.puck[2])).toBeLessThan(f.d / 2);
    expect(shell.puck[1]).toBeGreaterThan(0);
    expect(shell.puck[1]).toBeLessThanOrEqual(f.h);
  });

  it('keeps level liquids as keyed parts', () => {
    if (shell.level) expect(shell.keyed[shell.level.key]).toBeDefined();
  });
});

describe('animatable parts requested for the next step', () => {
  it('are separate keyed meshes', () => {
    expect(SHELL_BUILDERS.mixer().keyed.liquid?.mat).toBe('product');
    expect(SHELL_BUILDERS.filler().keyed.liquid?.mat).toBe('product');
    expect(SHELL_BUILDERS.packer().keyed.stack?.mat).toBe('carton');
    expect(SHELL_BUILDERS.chiller().keyed.hx?.mat).toBe('frost');
  });

  it('gives the filler 16 stations and the capper its heads', () => {
    expect(SHELL_BUILDERS.filler().stations).toBe(16);
    expect(SHELL_BUILDERS.capper().stations).toBeGreaterThan(0);
  });
});
