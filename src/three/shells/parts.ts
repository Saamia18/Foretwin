/**
 * Parametric parts shared by the machine shells. Each returns geometry already placed in
 * the caller's local frame (via `place`), ready to drop into a material bucket. Pure.
 */
import {
  BoxGeometry, BufferGeometry, CurvePath, CylinderGeometry, ExtrudeGeometry, LineCurve3, Path,
  QuadraticBezierCurve3, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { place, type Placement } from '../geometry/merge';
import type { Vec3 } from '../types';

export type Axis = 'x' | 'y' | 'z';
const ROT: Record<Axis, Vec3> = { x: [0, 0, -Math.PI / 2], y: [0, 0, 0], z: [Math.PI / 2, 0, 0] };

/** Rounded box centred at `pos`. */
export function rbox(w: number, h: number, d: number, pos: Vec3, r = 0.04, rot?: Vec3): BufferGeometry {
  return place(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)), { position: pos, rotation: rot });
}

export function box(w: number, h: number, d: number, pos: Vec3, rot?: Vec3): BufferGeometry {
  return place(new BoxGeometry(w, h, d), { position: pos, rotation: rot });
}

/** Cylinder along an axis, centred at `pos`. */
export function cyl(r: number, len: number, pos: Vec3, axis: Axis = 'y', seg = 24, rTop = r, open = false): BufferGeometry {
  return place(new CylinderGeometry(rTop, r, len, seg, 1, open), { position: pos, rotation: ROT[axis] });
}

/** Torus lying in the plane perpendicular to `axis`. */
export function ring(r: number, tube: number, pos: Vec3, axis: Axis = 'y', seg = 32): BufferGeometry {
  const rot: Vec3 = axis === 'y' ? [Math.PI / 2, 0, 0] : axis === 'x' ? [0, Math.PI / 2, 0] : [0, 0, 0];
  return place(new TorusGeometry(r, tube, 8, seg), { position: pos, rotation: rot });
}

export function ball(r: number, pos: Vec3, scale: Vec3 = [1, 1, 1], seg = 20): BufferGeometry {
  return place(new SphereGeometry(r, seg, Math.max(8, seg / 2)), { position: pos, scale });
}

/** Copy with reversed winding and flipped normals: a surface seen from the inside (tank liners). */
export function inverted(geo: BufferGeometry): BufferGeometry {
  const g = place(geo);
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  for (let i = 0; i < pos.count; i += 3) {
    for (const a of [pos, nor]) {
      const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1);
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, x, y, z);
    }
  }
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
  return g;
}

/** Path through the points with rounded corners (bend radius r): straight runs joined by quadratic bends. */
export function roundedPath(points: readonly Vec3[], bend = 0.12): CurvePath<Vector3> {
  const v = points.map((p) => new Vector3(...p));
  const path = new CurvePath<Vector3>();
  let start = v[0]!.clone();
  for (let i = 1; i < v.length; i++) {
    const p = v[i]!;
    const next = v[i + 1];
    if (!next) {
      path.add(new LineCurve3(start, p));
      break;
    }
    const a = p.clone().sub(v[i - 1]!);
    const b = next.clone().sub(p);
    const r = Math.min(bend, a.length() / 2, b.length() / 2);
    const inPt = p.clone().sub(a.normalize().multiplyScalar(r));
    const outPt = p.clone().add(b.normalize().multiplyScalar(r));
    if (start.distanceTo(inPt) > 1e-6) path.add(new LineCurve3(start, inPt));
    path.add(new QuadraticBezierCurve3(inPt, p, outPt));
    start = outPt;
  }
  return path;
}

/** Pipe along a polyline with rounded bends. */
export function pipe(points: readonly Vec3[], r: number, bend = 0.12, radial = 10): BufferGeometry {
  const path = roundedPath(points, bend);
  const segs = Math.max(8, Math.round(path.getLength() * 14));
  return place(new TubeGeometry(path, segs, r, radial, false));
}

/** Pipe flange: a short fat disc on the given axis. */
export function flange(r: number, pos: Vec3, axis: Axis = 'y'): BufferGeometry {
  return cyl(r * 1.7, r * 0.7, pos, axis, 18);
}

/**
 * Totally enclosed fan-cooled motor along x: finned body, fan cowl with a domed end,
 * terminal box and two feet. Returns body (tinted) and trim parts.
 */
export function motor(o: { r: number; len: number; at: Vec3; feet?: boolean }): { body: BufferGeometry[]; trim: BufferGeometry[]; dark: BufferGeometry[] } {
  const [x, y, z] = o.at;
  const { r, len } = o;
  const fins: BufferGeometry[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    if (Math.cos(a) < -0.7) continue; // no fins over the feet
    fins.push(box(len - 0.06, r * 0.22, r * 0.08, [x, y + Math.cos(a) * (r + r * 0.09), z + Math.sin(a) * (r + r * 0.09)], [a, 0, 0]));
  }
  const body = [cyl(r, len, [x, y, z], 'x', 28), ...fins];
  const trim = [
    cyl(r * 1.06, r * 0.8, [x - len / 2 - r * 0.4, y, z], 'x', 28),
    ball(r * 1.04, [x - len / 2 - r * 0.8, y, z], [0.32, 1, 1]),
    cyl(r * 1.05, r * 0.22, [x + len / 2 + r * 0.06, y, z], 'x', 28),
    rbox(r * 0.8, r * 0.5, r * 0.75, [x + len * 0.05, y + r * 1.15, z], 0.03),
  ];
  if (o.feet !== false) {
    trim.push(rbox(r * 0.42, y - r * 0.4, r * 1.8, [x - len * 0.3, (y - r * 0.4) / 2, z], 0.02));
    trim.push(rbox(r * 0.42, y - r * 0.4, r * 1.8, [x + len * 0.3, (y - r * 0.4) / 2, z], 0.02));
  }
  const dark = [0.15, 0.4, 0.65].map((k) => ring(r * 1.06, r * 0.04, [x - len / 2 - r * 0.8 * k, y, z], 'x', 28));
  return { body, trim, dark };
}

/** A flat skid (base frame) with rounded edges, top at height h. */
export function skid(w: number, d: number, h = 0.07, at: Vec3 = [0, 0, 0]): BufferGeometry {
  return rbox(w, h, d, [at[0], h / 2 + at[1], at[2]], 0.025);
}

/**
 * Star-wheel: a disc with `pockets` semicircular cut-outs round the rim, lying flat
 * (thickness along y), centred at the origin.
 */
export function starWheel(r: number, pockets: number, thick: number, pocketR = r * 0.22): BufferGeometry {
  const s = new Shape();
  const steps = pockets * 8;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const phase = ((a / (Math.PI * 2)) * pockets) % 1;
    // Pocket centred at phase 0.5: dip of depth pocketR following a semicircle.
    const d = Math.abs(phase - 0.5) * 2; // 0 at pocket centre, 1 at the tips
    const dip = d < 0.6 ? pocketR * Math.sqrt(Math.max(0, 1 - (d / 0.6) ** 2)) : 0;
    const rr = r - dip;
    if (i === 0) s.moveTo(rr * Math.cos(a), rr * Math.sin(a));
    else s.lineTo(rr * Math.cos(a), rr * Math.sin(a));
  }
  const hole = new Path();
  hole.absarc(0, 0, r * 0.18, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const g = new ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  return place(g);
}

/** Fan guard: concentric rings and a cross, in the xz plane at height y. */
export function grille(r: number, at: Vec3, rings = 4, tube = 0.012): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (let i = 1; i <= rings; i++) out.push(ring((r * i) / rings, tube, at, 'y', 36));
  out.push(box(r * 2, tube * 1.6, tube * 2, at), box(tube * 2, tube * 1.6, r * 2, at));
  return out;
}

/** Fan rotor: hub and blades in the xz plane, centred at the origin. */
export function fanRotor(r: number, blades = 5): BufferGeometry[] {
  const out = [cyl(r * 0.18, 0.05, [0, 0, 0], 'y', 16)];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    out.push(rbox(r * 0.78, 0.018, r * 0.3, [Math.cos(a) * r * 0.5, 0, Math.sin(a) * r * 0.5], 0.008, [0.25, -a, 0]));
  }
  return out;
}

/** Ticks round a gauge face (in the xy plane, facing +z) from 225 to -45 degrees. */
export function gaugeTicks(r: number, at: Vec3, n = 9): BufferGeometry[] {
  return Array.from({ length: n }, (_, i) => {
    const a = ((225 - (i * 270) / (n - 1)) * Math.PI) / 180;
    return box(r * 0.2, r * 0.055, 0.004, [at[0] + Math.cos(a) * r * 0.78, at[1] + Math.sin(a) * r * 0.78, at[2]], [0, 0, a]);
  });
}

/** Gauge needle angle (radians from +x) for a 0..1 reading; the dial spans 225 to -45 degrees. */
export function gaugeAngle(value: number): number {
  return ((225 - 270 * Math.min(1, Math.max(0, value))) * Math.PI) / 180;
}

export type { Placement };
