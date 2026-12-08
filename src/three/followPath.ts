/**
 * "Follow the bottle": a camera path over the plant layout, from the mixer through the pump, the
 * heat exchanger, the filler and the line to the pallet. Pure points; the curve is built in FollowCamera.
 */
import { MATERIAL_CHAIN } from '../sim/graph';
import { HX, MACHINES_LAYOUT } from './plantLayout';
import { PACKER } from './shells/packer';
import type { Vec3 } from './types';

export const FOLLOW_SECONDS = 24;
/** Camera offset from the point it looks at: above and in front of the line. */
export const FOLLOW_OFFSET: Vec3 = [-0.6, 2.6, 4.2];

export function followTargets(): Vec3[] {
  const at = (id: (typeof MATERIAL_CHAIN)[number], y: number): Vec3 => [MACHINES_LAYOUT[id].pos[0], y, MACHINES_LAYOUT[id].pos[1]];
  const [mixer, pump, filler, ...rest] = MATERIAL_CHAIN;
  const packer = MATERIAL_CHAIN[MATERIAL_CHAIN.length - 1]!;
  return [
    at(mixer!, 1.4),
    at(pump!, 0.7),
    [HX[0], 0.9, HX[2]],
    at(filler!, 1.0),
    ...rest.map((id) => at(id, 0.9)),
    [MACHINES_LAYOUT[packer].pos[0] + PACKER.pallet.x, 0.5, MACHINES_LAYOUT[packer].pos[1] + PACKER.pallet.z],
  ];
}
