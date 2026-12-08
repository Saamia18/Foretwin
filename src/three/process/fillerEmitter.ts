/**
 * Bottles on the rotary filler: one per front-arc station, filling as they ride round, a thin product
 * stream under each open valve while the carousel turns, and bottles in the star-wheel pockets
 * (empty at the infeed, full at the outfeed). The carousel angle comes from the filler's damped
 * motion, the same one the carousel animator uses.
 */
import { ROLES } from '../../sim/graph';
import { MACHINES_LAYOUT } from '../plantLayout';
import { BOTTLE_H } from '../shells/capper';
import { FILLER } from '../shells/filler';
import { LIQUID_H } from './bottlePool';
import type { Emitter } from './emitters';
import { CAROUSEL_OMEGA, starAngle, stationStates } from './fillerLayout';

const FILLER_ID = ROLES.chilled;
const [CX, CZ] = MACHINES_LAYOUT[FILLER_ID].pos;
const TABLE_Y = FILLER.tableY + 0.03;
const NOZZLE_Y = FILLER.crownY - 0.23;
const POCKET_R = FILLER.star.r * 0.8;

export function carouselAngle(phase: number): number {
  return phase * CAROUSEL_OMEGA;
}

export function fillerEmitter(): Emitter {
  return (ctx) => {
    const spin = ctx.motion[FILLER_ID];
    const theta = carouselAngle(spin.phase);
    const turning = spin.speed > 0.05;
    for (const s of stationStates(theta)) {
      if (!s.bottle) continue;
      const x = CX + s.x;
      const z = CZ + s.z;
      ctx.pool.add(x, TABLE_Y, z, { fill: s.fill, cap: false, label: 0 });
      if (s.filling && turning) {
        const surface = TABLE_Y + 0.012 + LIQUID_H * s.fill;
        const len = Math.max(0.05, NOZZLE_Y - Math.max(surface, TABLE_Y + 0.05));
        ctx.fx.streams.add(x, NOZZLE_Y, z, [1, len, 1]);
      }
    }
    // Star-wheel pockets on the front half: empty bottles going in, full ones coming out.
    const alpha = starAngle(theta);
    for (const side of [-1, 1] as const) {
      const sx = CX + side * FILLER.star.x;
      for (let k = 0; k < FILLER.star.pockets; k++) {
        const a = (k / FILLER.star.pockets) * Math.PI * 2 - alpha;
        const pz = Math.sin(a);
        if (pz <= 0.15) continue;
        ctx.pool.add(sx + Math.cos(a) * POCKET_R, TABLE_Y, CZ + pz * POCKET_R, { fill: side > 0 ? 1 : 0, cap: false, label: 0 });
      }
    }
  };
}

export const FILLER_TOP = TABLE_Y + BOTTLE_H;
