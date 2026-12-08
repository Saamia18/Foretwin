/**
 * Capper: a column behind the belt carrying a cap hopper and a chute, and an arm that holds a
 * rotary capping turret over the belt (keyed, turns about y). Six capping heads hang from the
 * turret just above the bottle tops. The belt (local z = 0) is left clear.
 */
import { BELT } from '../plantLayout';
import { box, cyl, pipe, rbox, ring } from './parts';
import { Buckets, type Shell } from './types';

/** Bottle height used to place the heads; must match the bottle visuals. */
export const BOTTLE_H = 0.44;

export const CAPPER = {
  heads: 6,
  headR: 0.3,
  turretY: 1.42,
  column: { w: 0.8, d: 0.42, z: -0.56, h: 1.72 },
} as const;

/** Compressed-air connection on the back of the column, for routes. */
export const CAPPER_PORTS = { air: [0.2, 1.45, CAPPER.column.z - CAPPER.column.d / 2 - 0.01] as [number, number, number] };

function turret(): ReturnType<typeof cyl>[] {
  const { heads, headR } = CAPPER;
  const top = BELT.height + BOTTLE_H;
  const out = [cyl(0.44, 0.07, [0, 0, 0], 'y', 40), cyl(0.17, 0.22, [0, 0.13, 0], 'y', 24), ring(0.44, 0.02, [0, -0.035, 0], 'y', 40)];
  for (let i = 0; i < heads; i++) {
    const a = (i / heads) * Math.PI * 2;
    const x = Math.cos(a) * headR;
    const z = Math.sin(a) * headR;
    const len = CAPPER.turretY - top - 0.12;
    out.push(cyl(0.035, len, [x, -len / 2, z], 'y', 10), cyl(0.065, 0.08, [x, -len - 0.02, z], 'y', 14));
  }
  return out;
}

export function buildCapper(): Shell {
  const { column: c, turretY } = CAPPER;
  const b = new Buckets();
  b.add(
    'body',
    rbox(c.w, c.h, c.d, [0, c.h / 2 + 0.06, c.z], 0.08),
    // Arm from the column to the turret hub.
    rbox(0.28, 0.18, 0.5, [0, turretY + 0.24, c.z / 2 + 0.06], 0.05),
    // Cap hopper on top of the column.
    rbox(0.62, 0.26, 0.4, [0, c.h + 0.24, c.z], 0.06),
  );
  // Base frame either side of the belt, column plinth.
  b.add(
    'sand',
    rbox(1.36, 0.06, 1.5, [0, 0.03, 0], 0.02),
    ...[-0.55, 0.55].map((x) => rbox(0.08, BELT.height - 0.12, 0.08, [x, (BELT.height - 0.12) / 2 + 0.06, 0.4], 0.02)),
    rbox(0.95, 0.14, 0.5, [0, 0.13, c.z], 0.03),
  );
  // Cap chute from the hopper down to the turret infeed, and a hopper rim.
  b.add(
    'dark',
    pipe([[-0.2, c.h + 0.12, c.z + 0.1], [-0.42, c.h - 0.2, c.z + 0.3], [-0.46, turretY - 0.02, -0.12]], 0.045, 0.14),
    box(0.6, 0.02, 0.38, [0, c.h + 0.38, c.z]),
  );
  return {
    parts: b.build(),
    keyed: { turret: { geo: new Buckets().add('ivory', ...turret()).build().ivory!, mat: 'ivory', pivot: [0, turretY, 0], castShadow: true } },
    puck: [0, turretY + 0.33, -0.14],
    stations: CAPPER.heads,
  };
}
