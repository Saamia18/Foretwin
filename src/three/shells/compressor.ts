/**
 * Air compressor: a horizontal receiver tank on saddles (tinted body), a motor and compressor
 * head on a top plate joined by a belt to a flywheel (keyed, turns about z), and a round pressure
 * gauge whose needle is keyed. Built at unit scale and scaled by S to its footprint.
 */
import { CapsuleGeometry, CatmullRomCurve3, CircleGeometry, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { place } from '../geometry/merge';
import type { Vec3 } from '../types';
import { box, cyl, gaugeTicks, rbox, ring } from './parts';
import { Buckets, type Shell } from './types';

const S = 1.15;
const TANK_Y = 0.74;
const TOP = 1.32;
const FRONT = 0.2;
const GAUGE: Vec3 = [0.66, 1.4, 0.18];
const FLY: Vec3 = [0.26, TOP, FRONT + 0.03];

const scaled = (p: Vec3): Vec3 => [p[0] * S, p[1] * S, p[2] * S];

/** Air outlets on top of the tank (one towards each side), for routes. */
export const COMPRESSOR_PORTS = {
  left: scaled([-0.75, TANK_Y + 0.3, -0.1]),
  right: scaled([0.75, TANK_Y + 0.3, -0.1]),
};

function beltLoop(): BufferGeometry {
  const pts = [[-0.32, TOP + 0.08], [0.0, TOP + 0.19], [0.26, TOP + 0.23], [0.5, TOP], [0.26, TOP - 0.23], [0.0, TOP - 0.19], [-0.32, TOP - 0.08], [-0.41, TOP]];
  const curve = new CatmullRomCurve3(pts.map(([x, y]) => new Vector3(x, y, FRONT + 0.02)), true, 'catmullrom', 0.3);
  return place(new TubeGeometry(curve, 48, 0.016, 6, true));
}

function flywheel(): BufferGeometry[] {
  return [
    ring(0.2, 0.035, [0, 0, 0], 'z', 36),
    cyl(0.045, 0.07, [0, 0, 0], 'z', 16),
    ...[0, 1, 2].map((k) => box(0.36, 0.035, 0.03, [0, 0, 0], [0, 0, (k * Math.PI) / 3])),
  ];
}

export function buildCompressor(): Shell {
  const b = new Buckets();
  b.add('body', place(new CapsuleGeometry(0.4, 1.15, 10, 32), { position: [0, TANK_Y, 0], rotation: [0, 0, -Math.PI / 2] }));
  b.add(
    'sand',
    rbox(1.9, 0.06, 0.95, [0, 0.03, 0], 0.025),
    ...[-0.5, 0.5].map((x) => rbox(0.18, 0.32, 0.72, [x, 0.2, 0], 0.04)),
    rbox(0.95, 0.07, 0.42, [-0.02, TANK_Y + 0.41, -0.06], 0.03),
    // Motor (axis along z) with a domed back, compressor head, gauge case and stem.
    cyl(0.17, 0.42, [-0.32, TOP, -0.04], 'z', 28),
    cyl(0.13, 0.3, [0.26, TOP - 0.02, -0.06], 'y', 24, 0.15),
    cyl(0.135, 0.06, GAUGE, 'z', 32),
    cyl(0.025, 0.3, [GAUGE[0], 1.2, GAUGE[2] - 0.02], 'y', 10),
  );
  b.add(
    'metal',
    ring(0.405, 0.016, [-0.36, TANK_Y, 0], 'x', 40),
    ring(0.405, 0.016, [0.36, TANK_Y, 0], 'x', 40),
    ...[0.04, 0.1, 0.16].map((dy) => ring(0.15, 0.018, [0.26, TOP + dy - 0.06, -0.06], 'y', 24)),
    cyl(0.075, 0.05, [-0.32, TOP, FRONT + 0.02], 'z', 20), // motor pulley
    ...[COMPRESSOR_PORTS.left, COMPRESSOR_PORTS.right].map((p) => cyl(0.035, 0.1, [p[0] / S, p[1] / S - 0.03, p[2] / S], 'y', 12)),
  );
  b.add('dark', beltLoop(), ring(0.135, 0.014, [GAUGE[0], GAUGE[1], GAUGE[2] + 0.032], 'z', 32), ...gaugeTicks(0.112, [GAUGE[0], GAUGE[1], GAUGE[2] + 0.034]));
  b.add('ivory', place(new CircleGeometry(0.112, 32), { position: [GAUGE[0], GAUGE[1], GAUGE[2] + 0.031] }));
  const parts = b.build();
  for (const g of Object.values(parts) as BufferGeometry[]) g.scale(S, S, S);
  const needle = box(0.095, 0.012, 0.006, [0.035, 0, 0]).scale(S, S, S);
  const fly = new Buckets().add('accent', ...flywheel()).build().accent!.scale(S, S, S);
  return {
    parts,
    keyed: {
      flywheel: { geo: fly, mat: 'accent', pivot: scaled(FLY), castShadow: true },
      needle: { geo: needle, mat: 'dark', pivot: scaled([GAUGE[0], GAUGE[1], GAUGE[2] + 0.036]) },
    },
    puck: scaled([-0.02, TANK_Y + 0.445, 0.08]),
  };
}
