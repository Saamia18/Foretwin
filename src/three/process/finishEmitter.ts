/**
 * Line finishing, all from simulator state (run state, throughput, air pressure): the group of
 * six on the packer's pick table (bottles on the belt itself come from conveyorEmitter); caps sliding
 * down the capper chute; cartons sliding from the packing table to the pallet; air pulses along the
 * air lines at the compressor's speed; leak puffs where an air leak is the machine's own fault.
 */
import { MACHINES, PLANT } from '../../sim/config';
import { ROLES } from '../../sim/graph';
import { MACHINE_IDS, type MachineId, type MachineType } from '../../sim/types';
import { BELT, MACHINES_LAYOUT } from '../plantLayout';
import { ROUTES, world } from '../routes';
import { CAPPER } from '../shells/capper';
import { PACKER, PACKER_PORTS } from '../shells/packer';
import { PROCESS } from '../palette';
import type { Vec3 } from '../types';
import { BELT_Y, type Emitter } from './emitters';
import { beadDistances, pointAt, polyline } from './paths';

const byType = (t: MachineType): MachineId => MACHINE_IDS.find((id) => MACHINES[id].type === t)!;
const CAPPER_ID = byType('capper');
const PACKER_ID = byType('packer');
const AIR_ID = ROLES.airSource;
const mod = (a: number, b: number) => ((a % b) + b) % b;

const CHUTE = polyline(
  ([[-0.2, CAPPER.column.h + 0.12, CAPPER.column.z + 0.1], [-0.42, CAPPER.column.h - 0.2, CAPPER.column.z + 0.3], [-0.46, CAPPER.turretY - 0.02, -0.12]] as Vec3[]).map(
    (p) => world(CAPPER_ID, p),
  ),
);

export function finishEmitter(): Emitter {
  const air = ROUTES.filter((r) => r.kind === 'air').flatMap((r) => r.paths.map(polyline));
  const [px, pz] = MACHINES_LAYOUT[PACKER_ID].pos;
  const p: Vec3 = [0, 0, 0];
  let airTravel = 0;

  return (ctx) => {
    const { pool, fx, motion, machines, plant } = ctx;
    // Caps sliding down the chute while the capper works.
    const capPhase = motion[CAPPER_ID].phase * 0.6;
    for (const s of beadDistances(CHUTE.length, 0.09, capPhase)) {
      pointAt(CHUTE, s, p);
      fx.beads.add(p[0], p[1], p[2], [1.7, 0.7, 1.7], undefined, PROCESS.cap);
    }

    // Packer: a group of six (2 x 3) waits on the pick table while there is product (belt bottles: conveyorEmitter).
    const v = machines[PACKER_ID];
    if (v.runState !== 'starved') {
      for (let i = 0; i < 6; i++) {
        const gx = px + PACKER.pickX + (Math.floor(i / 2) - 1) * 0.13;
        pool.add(gx, BELT_Y, pz + (i % 2 ? 0.07 : -0.07), { fill: 1, cap: true, label: 1 });
      }
    }
    // Cartons slide from the packing table to the pallet, one at a time, at the packer's speed.
    const u = mod(motion[PACKER_ID].phase * 0.22, 1);
    const c = PACKER.carton;
    const cx = px + PACKER.dropX + (PACKER.pallet.x - 0.32 - PACKER.dropX) * u;
    fx.cartons.add(cx, BELT.height + c.h / 2 + 0.01, pz, [c.w, c.h, c.d]);

    // Air pulses at the compressor's speed; fewer and fainter as the receiver pressure falls.
    airTravel += motion[AIR_ID].speed * 0.8 * ctx.dt;
    const pressureOk = Math.min(1, Math.max(0, (plant.airPressure - PLANT.air.tripBelow) / (PLANT.air.slowBelow - PLANT.air.tripBelow)));
    const spacing = 0.45 / Math.max(0.25, pressureOk);
    for (const line of air) {
      for (const s of beadDistances(line.length, spacing, airTravel)) {
        pointAt(line, s, p);
        fx.beads.add(p[0], p[1], p[2], 1.05, undefined, '#E2E9D2');
      }
    }

    // Leak puffs at the leak point: the compressor's receiver, or the packer's own air inlet.
    const puff = (o: Vec3, seed: number) => {
      for (let i = 0; i < 4; i++) {
        const k = mod(ctx.t * 0.6 + i / 4 + seed, 1);
        fx.puffs.add(o[0] + k * 0.3, o[1] + k * 0.22, o[2] + k * 0.16, 0.05 + k * 0.13);
      }
    };
    if (machines[AIR_ID].ownFault === 'air_leak' && !ctx.reduced) puff(world(AIR_ID, [-0.5, 0.55, 0.42]), 0);
    if (v.ownFault === 'air_leak' && !ctx.reduced) puff(world(PACKER_ID, PACKER_PORTS.air), 0.5);
  };
}
