/**
 * Centrifugal pump volute: a spiral casing whose radius grows from r0 to r1 around
 * the impeller, ending in a tangential discharge nozzle that points up (+y).
 */
import { ExtrudeGeometry, Shape } from 'three';

export interface VoluteSpec {
  r0: number;
  r1: number;
  /** Height of the nozzle top above the axis. */
  nozzleTop: number;
  depth: number;
  bevel: number;
}

/** Outline points: spiral from just past the cutwater, round to angle 2*pi, then up the nozzle and back. */
export function voluteOutline({ r0, r1, nozzleTop }: Pick<VoluteSpec, 'r0' | 'r1' | 'nozzleTop'>, steps = 48): Array<[number, number]> {
  const start = 0.35;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = start + (Math.PI * 2 - start) * t;
    const r = r0 + (r1 - r0) * t;
    pts.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  const throat = r1 - r0 * Math.cos(start);
  pts.push([r1, nozzleTop]);
  pts.push([r1 - throat, nozzleTop]);
  return pts;
}

/** Nozzle mouth centre in the outline's 2D frame. */
export function nozzleCenter(spec: Pick<VoluteSpec, 'r0' | 'r1' | 'nozzleTop'>): [number, number] {
  const throat = spec.r1 - spec.r0 * Math.cos(0.35);
  return [spec.r1 - throat / 2, spec.nozzleTop];
}

/** Extruded along z and centred on z = 0. */
export function voluteGeometry(spec: VoluteSpec): ExtrudeGeometry {
  const pts = voluteOutline(spec);
  const s = new Shape();
  s.moveTo(pts[0]![0], pts[0]![1]);
  for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
  s.closePath();
  const g = new ExtrudeGeometry(s, {
    depth: spec.depth - spec.bevel * 2,
    bevelEnabled: true,
    bevelThickness: spec.bevel,
    bevelSize: spec.bevel,
    bevelSegments: 4,
    curveSegments: 8,
  });
  g.translate(0, 0, -(spec.depth - spec.bevel * 2) / 2);
  g.computeVertexNormals();
  return g;
}
