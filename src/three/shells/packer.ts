/**
 * Case packer: an open gantry frame over the end of the belt. Bottles collect on a pick table,
 * a gantry arm (keyed, travels along x) lifts groups of six (2 x 3) into the carton on the centre
 * table, and full cartons stack on a pallet (keyed stack, own carton material). Local frame:
 * footprint centre; the belt enters from -x.
 */
import { BELT } from '../plantLayout';
import { box, cyl, rbox } from './parts';
import { Buckets, type Shell } from './types';

export const PACKER = {
  postX: 1.36,
  postZ: 0.95,
  beamY: 1.98,
  /** Where the arm picks (over the pick table) and where it drops (over the carton). */
  pickX: -0.72,
  dropX: 0.05,
  pallet: { x: 0.86, z: 0.12, top: 0.17 },
  carton: { w: 0.4, h: 0.27, d: 0.3 },
  /** Cartons per layer and layers in the static stack. */
  stack: { perLayer: 4, layers: 2 },
} as const;

/** Compressed-air connection on the back-left post, for routes. */
export const PACKER_PORTS = { air: [-PACKER.postX, 1.5, -PACKER.postZ - 0.06] as [number, number, number] };

function arm() {
  const { beamY } = PACKER;
  const headY = BELT.height + 0.62;
  const out = [
    rbox(0.32, 0.16, 0.36, [0, beamY - 0.02, 0], 0.04), // carriage on the rail
    cyl(0.04, beamY - headY - 0.08, [0, (beamY + headY) / 2, 0], 'y', 12), // lift rod
    rbox(0.5, 0.06, 0.36, [0, headY, 0], 0.02), // gripper head
  ];
  for (let i = 0; i < 3; i++) for (const z of [-0.08, 0.08]) out.push(cyl(0.03, 0.08, [-0.15 + i * 0.15, headY - 0.06, z], 'y', 10));
  return out;
}

function stack() {
  const { carton: c, stack: s } = PACKER;
  const out = [];
  for (let l = 0; l < s.layers; l++)
    for (let i = 0; i < s.perLayer; i++) {
      const x = (i % 2 === 0 ? -1 : 1) * (c.w / 2 + 0.01);
      const z = (i < 2 ? -1 : 1) * (c.d / 2 + 0.01);
      out.push(rbox(c.w, c.h, c.d, [x, c.h / 2 + l * (c.h + 0.01), z], 0.025));
    }
  return out;
}

export function buildPacker(): Shell {
  const { postX, postZ, beamY, pickX, dropX, pallet, carton } = PACKER;
  const b = new Buckets();
  // Carton table and pick table: tinted body.
  b.add('body', rbox(0.7, BELT.height - 0.04, 0.78, [dropX, (BELT.height - 0.04) / 2 + 0.04, 0], 0.08));
  b.add('body', rbox(0.62, BELT.height - 0.04, 0.6, [pickX, (BELT.height - 0.04) / 2 + 0.04, 0], 0.06));
  b.add('body', rbox(0.3, 0.42, 0.18, [postX - 0.05, 1.12, -postZ - 0.06], 0.04)); // control box
  // Frame: posts, side beams, cross members.
  b.add(
    'sand',
    rbox(2.9, 0.04, 2.2, [0, 0.02, 0], 0.02),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => rbox(0.1, beamY, 0.1, [sx * postX, beamY / 2, sz * postZ], 0.03))),
    ...[-1, 1].map((sz) => rbox(postX * 2 + 0.1, 0.1, 0.1, [0, beamY, sz * postZ], 0.03)),
    ...[-1, 1].map((sx) => rbox(0.1, 0.1, postZ * 2, [sx * postX, beamY, 0], 0.03)),
  );
  // Gantry rail along x, guide rails on the pick table.
  b.add(
    'metal',
    box(postX * 2, 0.06, 0.12, [0, beamY + 0.08, 0]),
    ...[-0.16, 0.16].map((z) => box(0.6, 0.04, 0.02, [pickX, BELT.height + 0.12, z])),
  );
  // Pallet: deck boards on three runners.
  b.add(
    'sandDeep',
    ...[-0.36, 0, 0.36].map((z) => box(0.9, 0.08, 0.12, [pallet.x, 0.06, pallet.z + z])),
    ...[-0.36, -0.12, 0.12, 0.36].map((x) => box(0.16, 0.03, 0.88, [pallet.x + x, pallet.top - 0.015, pallet.z])),
  );
  // Open carton on the centre table.
  b.add('carton', rbox(carton.w + 0.02, carton.h, carton.d + 0.14, [dropX, BELT.height + carton.h / 2, 0], 0.02));
  return {
    parts: b.build(),
    keyed: {
      arm: { geo: new Buckets().add('accent', ...arm()).build().accent!, mat: 'accent', pivot: [pickX, 0, 0], castShadow: true },
      stack: { geo: new Buckets().add('carton', ...stack()).build().carton!, mat: 'carton', pivot: [pallet.x, pallet.top, pallet.z], castShadow: true },
    },
    puck: [postX - 0.05, 1.33, -postZ - 0.06],
  };
}
