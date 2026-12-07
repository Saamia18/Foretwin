/**
 * Helical spur gear: trapezoidal tooth profile extruded along z, then each vertex
 * twisted about z in proportion to its depth, which turns straight teeth into a helix.
 */
import { ExtrudeGeometry, Path, Shape } from 'three';

export interface GearSpec {
  teeth: number;
  /** Module: pitch radius = module * teeth / 2. */
  module: number;
  faceWidth: number;
  /** Total twist across the face, radians. Opposite signs mesh. */
  twist: number;
  bore?: number;
}

export function pitchRadius(spec: Pick<GearSpec, 'teeth' | 'module'>): number {
  return (spec.module * spec.teeth) / 2;
}

/** Tooth k is centred on angle 2*pi*k/teeth. */
export function gearShape({ teeth, module, bore = 0 }: Pick<GearSpec, 'teeth' | 'module' | 'bore'>): Shape {
  const rp = pitchRadius({ teeth, module });
  const rTip = rp + module;
  const rRoot = rp - 1.25 * module;
  const pa = (Math.PI * 2) / teeth;
  const pts: Array<[number, number]> = [];
  for (let k = 0; k < teeth; k++) {
    const c = k * pa;
    for (const [r, da] of [[rRoot, -0.5], [rRoot, -0.27], [rTip, -0.12], [rTip, 0.12], [rRoot, 0.27]] as const) {
      pts.push([r * Math.cos(c + da * pa), r * Math.sin(c + da * pa)]);
    }
  }
  const s = new Shape();
  s.moveTo(pts[0]![0], pts[0]![1]);
  for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
  s.closePath();
  if (bore > 0) {
    const hole = new Path();
    hole.absarc(0, 0, bore, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  return s;
}

/** Gear centred on z = 0, face from -faceWidth/2 to +faceWidth/2. */
export function helicalGearGeometry(spec: GearSpec): ExtrudeGeometry {
  const g = new ExtrudeGeometry(gearShape(spec), { depth: spec.faceWidth, steps: 6, bevelEnabled: false, curveSegments: 12 });
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = spec.twist * (z / spec.faceWidth - 0.5);
    pos.setXYZ(i, x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z - spec.faceWidth / 2);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/**
 * Rotation offsets so a pinion at the origin meshes with a gear placed along +x:
 * a pinion tooth points along +x while a gear gap faces back towards the pinion.
 */
export function meshPhases(gearTeeth: number): { pinion: number; gear: number } {
  return { pinion: 0, gear: Math.PI + Math.PI / gearTeeth };
}
