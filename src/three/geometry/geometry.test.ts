import { BoxGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { glowAlpha, glowTexture } from './glowTexture';
import { gearShape, helicalGearGeometry, meshPhases, pitchRadius } from './helicalGear';
import { mergeParts, place } from './merge';
import { gridGeometry, slabGeometry } from './slab';
import { nozzleCenter, voluteGeometry, voluteOutline } from './volute';

const finite = (g: { getAttribute: (n: string) => { array: ArrayLike<number> } }) =>
  Array.from(g.getAttribute('position').array).every(Number.isFinite);

describe('slab', () => {
  it('puts the top face at y = 0 with the requested footprint', () => {
    const g = slabGeometry(13, 6.8, 0.6, 0.7);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.max.y).toBeCloseTo(0, 5);
    expect(b.min.y).toBeCloseTo(-0.6, 5);
    expect(b.max.x - b.min.x).toBeCloseTo(13, 1);
    expect(g.groups.length).toBe(2);
  });

  it('grid has one segment per line', () => {
    const g = gridGeometry(4, 2, 1, 0);
    expect(g.getAttribute('position').count).toBe((5 + 3) * 2);
  });
});

describe('helical gear', () => {
  const spec = { teeth: 20, module: 0.018, faceWidth: 0.2, twist: 0.4, bore: 0.04 };

  it('has the right tooth count and radius', () => {
    expect(gearShape(spec).getPoints().length).toBeGreaterThanOrEqual(spec.teeth * 5);
    const g = helicalGearGeometry(spec);
    expect(finite(g)).toBe(true);
    let rMax = 0;
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) rMax = Math.max(rMax, Math.hypot(p.getX(i), p.getY(i)));
    expect(rMax).toBeCloseTo(pitchRadius(spec) + spec.module, 4);
  });

  it('twists the teeth across the face (helix)', () => {
    const g = helicalGearGeometry(spec);
    const p = g.getAttribute('position');
    // Find the vertex closest to the first tooth tip on each face; their angles differ by ~twist.
    const angleAt = (zSign: number) => {
      let best = { d: Infinity, a: 0 };
      const tip = pitchRadius(spec) + spec.module;
      for (let i = 0; i < p.count; i++) {
        if (Math.sign(p.getZ(i)) !== zSign || Math.abs(Math.abs(p.getZ(i)) - spec.faceWidth / 2) > 1e-6) continue;
        const r = Math.hypot(p.getX(i), p.getY(i));
        const a = Math.atan2(p.getY(i), p.getX(i));
        const d = Math.abs(r - tip) + Math.abs(a - zSign * spec.twist / 2) * 0.01;
        if (d < best.d && Math.abs(a) < 0.6) best = { d, a };
      }
      return best.a;
    };
    expect(angleAt(1) - angleAt(-1)).toBeGreaterThan(spec.twist * 0.6);
  });

  it('mesh phase offsets the gear by half a tooth', () => {
    const ph = meshPhases(36);
    expect(ph.gear - Math.PI).toBeCloseTo(Math.PI / 36, 9);
  });
});

describe('volute', () => {
  const spec = { r0: 0.26, r1: 0.38, nozzleTop: 0.55, depth: 0.32, bevel: 0.05 };

  it('spirals outwards and ends in an upward nozzle', () => {
    const pts = voluteOutline(spec);
    const radii = pts.slice(0, 49).map(([x, y]) => Math.hypot(x, y));
    for (let i = 1; i < radii.length; i++) expect(radii[i]!).toBeGreaterThanOrEqual(radii[i - 1]! - 1e-9);
    expect(nozzleCenter(spec)[1]).toBe(spec.nozzleTop);
  });

  it('extrudes to finite geometry centred on z', () => {
    const g = voluteGeometry(spec);
    expect(finite(g)).toBe(true);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.z).toBeCloseTo(spec.depth / 2, 5);
    expect(g.boundingBox!.min.z).toBeCloseTo(-spec.depth / 2, 5);
  });
});

describe('merge and glow', () => {
  it('merges placed parts into one geometry with transforms applied', () => {
    const g = mergeParts([place(new BoxGeometry(1, 1, 1), { position: [5, 0, 0] }), place(new BoxGeometry(1, 1, 1))]);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.x).toBeCloseTo(5.5, 6);
    expect(g.getAttribute('position').count).toBe(72);
    expect(g.boundingBox!.getCenter(new Vector3()).x).toBeCloseTo(2.5, 6);
  });

  it('ring glow peaks mid-radius and is zero at the centre and edge', () => {
    expect(glowAlpha('ring', 0)).toBe(0);
    expect(glowAlpha('ring', 1)).toBe(0);
    expect(glowAlpha('ring', 0.8)).toBeCloseTo(1, 6);
    expect(glowAlpha('dot', 0)).toBe(1);
    expect(glowTexture('ring', 16).image.data!.length).toBe(16 * 16 * 4);
  });
});
