/**
 * Labeller: a drive cabinet behind the belt with a label supply roll and a take-up spool on top
 * (both keyed, turn about y), an applicator nose at bottle height, and a wrap pad on the far side
 * of the belt that rolls the bottles against the label. The belt (local z = 0) is left clear.
 */
import { BELT } from '../plantLayout';
import { cyl, rbox } from './parts';
import { BOTTLE_H } from './capper';
import { Buckets, type Shell } from './types';

const CAB = { w: 1.3, h: 1.02, d: 0.48, z: -0.56 } as const;
const ROLL_Y = CAB.h + 0.06;
const midY = BELT.height + BOTTLE_H * 0.5;

function spool(r: number) {
  return [cyl(r, 0.22, [0, 0.11, 0], 'y', 32), cyl(0.05, 0.24, [0, 0.12, 0], 'y', 12)];
}

export function buildLabeller(): Shell {
  const b = new Buckets();
  b.add('body', rbox(CAB.w, CAB.h, CAB.d, [0, CAB.h / 2 + 0.04, CAB.z], 0.08));
  // Base, wrap-pad frame on the front side of the belt.
  b.add(
    'sand',
    rbox(1.5, 0.05, 1.5, [0, 0.025, 0], 0.02),
    ...[-0.45, 0.45].map((x) => rbox(0.08, midY - 0.05, 0.08, [x, (midY - 0.05) / 2 + 0.05, 0.5], 0.02)),
    rbox(1.0, 0.08, 0.1, [0, midY + 0.02, 0.5], 0.03),
  );
  // Wrap pad and the applicator nose meeting the bottles from either side.
  b.add('metal', rbox(0.9, 0.2, 0.06, [0, midY, 0.36], 0.025), cyl(0.06, 0.24, [-0.5, midY, 0.36], 'y', 14), cyl(0.06, 0.24, [0.5, midY, 0.36], 'y', 14));
  b.add('accent', rbox(0.24, 0.22, 0.32, [-0.05, midY, -0.38], 0.04), rbox(0.5, 0.06, 0.32, [0.42, CAB.h + 0.07, CAB.z], 0.02));
  return {
    parts: b.build(),
    keyed: {
      roll: { geo: new Buckets().add('label', ...spool(0.22)).build().label!, mat: 'label', pivot: [-0.32, ROLL_Y, CAB.z], castShadow: true },
      takeup: { geo: new Buckets().add('label', ...spool(0.12)).build().label!, mat: 'label', pivot: [0.1, ROLL_Y, CAB.z], castShadow: true },
    },
    puck: [0.42, CAB.h + 0.1, CAB.z],
  };
}
