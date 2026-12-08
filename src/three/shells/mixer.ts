/**
 * Syrup mixer: a tank on legs with a clear window on the front, a top-mounted agitator motor,
 * water and syrup inlets on the lid, and a bottom outlet towards the pump. The product liquid
 * is a keyed unit-height cylinder whose base sits on the tank floor; its height follows the
 * tank buffer (the mixer's outbound edge). Local frame: footprint centre, slab top y = 0.
 */
import { CylinderGeometry, type BufferGeometry } from 'three';
import { place } from '../geometry/merge';
import type { Vec3 } from '../types';
import { ball, cyl, flange, inverted, pipe, rbox, ring, skid } from './parts';
import { Buckets, type Shell } from './types';

export const MIXER = {
  r: 0.74,
  /** Tank floor (inside), window band, top of the wall. */
  floorY: 0.55,
  window: { y0: 0.78, y1: 2.0, half: 0.42 },
  topY: 2.12,
  plateY: 2.34,
} as const;

/** Pipe ends in the local frame, for routes. */
export const MIXER_PORTS = {
  out: [0.92, 0.3, 0] as Vec3,
  water: [-0.3, 2.62, -0.12] as Vec3,
  syrup: [0.3, 2.62, -0.12] as Vec3,
};

/** Tank wall between y0 and y1; with a gap of +-half radians facing +z when `gap` is set. */
function wall(r: number, y0: number, y1: number, gap = 0): BufferGeometry {
  const g = new CylinderGeometry(r, r, y1 - y0, 48, 1, true, gap, Math.PI * 2 - gap * 2);
  return place(g, { position: [0, (y0 + y1) / 2, 0] });
}

function agitator(): BufferGeometry[] {
  const { floorY, plateY } = MIXER;
  const out = [cyl(0.035, plateY - floorY - 0.1, [0, (plateY + floorY + 0.1) / 2, 0], 'y', 12)];
  // Two paddle stages, turned 90 degrees to each other.
  for (const [y, rot] of [[floorY + 0.25, 0], [floorY + 0.8, Math.PI / 2]] as const) {
    out.push(cyl(0.07, 0.09, [0, y, 0], 'y', 14));
    for (const s of [-1, 1]) out.push(rbox(0.42, 0.16, 0.035, [Math.cos(rot) * s * 0.27, y, Math.sin(rot) * s * 0.27], 0.012, [0, -rot, 0]));
  }
  return out;
}

export function buildMixer(): Shell {
  const { r, floorY, window: w, topY, plateY } = MIXER;
  const b = new Buckets();
  // Tank: lower band, windowed wall, upper band, domed lid and a cone floor.
  b.add(
    'body',
    wall(r, floorY - 0.12, w.y0),
    wall(r, w.y0, w.y1, w.half),
    wall(r, w.y1, topY),
    ball(r, [0, topY, 0], [1, 0.3, 1], 40),
    cyl(r, 0.22, [0, floorY - 0.23, 0], 'y', 48, 0.12),
  );
  // Inside of the tank, seen through the window.
  b.add('ivory', inverted(wall(r - 0.01, floorY - 0.05, w.y1 + 0.1)), cyl(r - 0.02, 0.02, [0, floorY - 0.01, 0], 'y', 40));
  b.add('glass', place(new CylinderGeometry(r + 0.004, r + 0.004, w.y1 - w.y0, 16, 1, true, -w.half, w.half * 2), { position: [0, (w.y0 + w.y1) / 2, 0] }));
  // Legs, skid, motor plate and agitator drive.
  b.add('sand', skid(1.9, 1.9, 0.07));
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI * 2;
    b.add('sand', rbox(0.12, floorY - 0.05, 0.12, [Math.cos(a) * (r - 0.06), (floorY - 0.05) / 2 + 0.05, Math.sin(a) * (r - 0.06)], 0.03));
  }
  b.add(
    'sand',
    cyl(0.38, 0.06, [0, plateY + 0.03, 0], 'y', 32),
    cyl(0.16, 0.2, [0, plateY + 0.16, 0], 'y', 24),
    cyl(0.13, 0.22, [0, plateY + 0.37, 0], 'y', 24),
    ball(0.13, [0, plateY + 0.48, 0], [1, 0.4, 1]),
  );
  // Rings on the tank, lid inlets with flanges, and the bottom outlet.
  b.add(
    'metal',
    ring(r + 0.012, 0.02, [0, w.y0 - 0.01, 0], 'y', 48),
    ring(r + 0.012, 0.02, [0, w.y1 + 0.01, 0], 'y', 48),
    ring(r + 0.012, 0.02, [0, floorY - 0.12, 0], 'y', 48),
    ...[MIXER_PORTS.water, MIXER_PORTS.syrup].flatMap((p) => [
      pipe([[p[0], topY + 0.1, p[2]], [p[0], p[1], p[2]]], 0.045),
      flange(0.045, [p[0], p[1] - 0.02, p[2]]),
    ]),
    pipe([[0, floorY - 0.32, 0], [0, MIXER_PORTS.out[1], 0], MIXER_PORTS.out], 0.05, 0.1),
    flange(0.05, [MIXER_PORTS.out[0] - 0.03, MIXER_PORTS.out[1], 0], 'x'),
  );
  return {
    parts: b.build(),
    keyed: {
      agitator: { geo: new Buckets().add('metal', ...agitator()).build().metal!, mat: 'metal', pivot: [0, 0, 0] },
      liquid: { geo: place(new CylinderGeometry(r - 0.03, r - 0.03, 1, 40).translate(0, 0.5, 0)), mat: 'product', pivot: [0, floorY, 0] },
    },
    puck: [0.26, plateY + 0.06, 0.2],
    level: { key: 'liquid', height: w.y1 - floorY - 0.05, edge: 'out' },
    xrayGlass: true,
  };
}
