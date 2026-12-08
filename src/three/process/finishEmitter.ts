/**
 * Line finishing, all from simulator state (run state, throughput, edge fill, air pressure):
 * bottles travelling through the capper (a cap appears as each passes under the turret), the
 * labeller (bottles spin and the label appears), and into the packer's pick table; caps sliding
 * down the capper chute; cartons sliding from the packing table to the pallet; air pulses along the
 * air lines at the compressor's speed; leak puffs where an air leak is the machine's own fault.
 */
import { MACHINES, PLANT } from '../../sim/config';
import { ROLES, inboundMaterial } from '../../sim/graph';
import { MACHINE_IDS, type MachineId, type MachineType } from '../../sim/types';
import { BELT_SPEED } from '../Conveyor';
import { BELT, MACHINES_LAYOUT, beltInfeed, beltOutfeed } from '../plantLayout';
import { BOTTLE_PITCH } from '../queueLayout';
import { ROUTES, world } from '../routes';
import { CAPPER } from '../shells/capper';
import { PACKER, PACKER_PORTS } from '../shells/packer';
import { PROCESS } from '../palette';
import type { Vec3 } from '../types';
import { BELT_Y, producing, type EmitContext, type Emitter } from './emitters';
import { beadDistances, pointAt, polyline } from './paths';

const byType = (t: MachineType): MachineId => MACHINE_IDS.find((id) => MACHINES[id].type === t)!;
const CAPPER_ID = byType('capper');
const LABELLER_ID = byType('labeller');
const PACKER_ID = byType('packer');
const AIR_ID = ROLES.airSource;
const mod = (a: number, b: number) => ((a % b) + b) % b;

/** Bottles inside a machine on the belt line, moving at the machine's own (damped) speed. */
function zone(ctx: EmitContext, id: MachineId, x1 = beltOutfeed(id)): number[] {
  const v = ctx.machines[id];
  const inE = inboundMaterial(id);
  const waiting = (inE ? ctx.edges[inE.id]?.fill ?? 0 : 0) > 0;
  // Starved: nothing to work on, so the machine stands empty (the gap in the stream).
  if (!producing(ctx.machines, id) && (!waiting || v.runState === 'starved')) return [];
  const x0 = beltInfeed(id);
  const out: number[] = [];
  for (let x = x0 + mod(ctx.motion[id].phase * BELT_SPEED, BOTTLE_PITCH); x < x1; x += BOTTLE_PITCH) out.push(x);
  return out;
}

const CHUTE = polyline(
  ([[-0.2, CAPPER.column.h + 0.12, CAPPER.column.z + 0.1], [-0.42, CAPPER.column.h - 0.2, CAPPER.column.z + 0.3], [-0.46, CAPPER.turretY - 0.02, -0.12]] as Vec3[]).map(
    (p) => world(CAPPER_ID, p),
  ),
);

export function finishEmitter(): Emitter {
  const air = ROUTES.filter((r) => r.kind === 'air').flatMap((r) => r.paths.map(polyline));
  const capX = MACHINES_LAYOUT[CAPPER_ID].pos[0];
  const lab0 = beltInfeed(LABELLER_ID);
  const lab1 = beltOutfeed(LABELLER_ID);
  const [px, pz] = MACHINES_LAYOUT[PACKER_ID].pos;
  const p: Vec3 = [0, 0, 0];
  let airTravel = 0;

  return (ctx) => {
    const { pool, fx, motion, machines, plant } = ctx;
    const z = BELT.z;

    // Capper: a cap appears once a bottle has passed under the turret centre.
    for (const x of zone(ctx, CAPPER_ID)) pool.add(x, BELT_Y, z, { fill: 1, cap: x > capX, label: 0 });
    // Caps sliding down the chute while the capper works.
    const capPhase = motion[CAPPER_ID].phase * 0.6;
    for (const s of beadDistances(CHUTE.length, 0.09, capPhase)) {
      pointAt(CHUTE, s, p);
      fx.beads.add(p[0], p[1], p[2], [1.7, 0.7, 1.7], undefined, PROCESS.cap);
    }

    // Labeller: bottles spin against the pad and the label appears from infeed to outfeed.
    const spin = motion[LABELLER_ID].phase * 9;
    for (const x of zone(ctx, LABELLER_ID)) {
      const u = Math.min(1, Math.max(0, (x - lab0) / (lab1 - lab0)));
      pool.add(x, BELT_Y, z, { fill: 1, cap: true, label: u, spin: spin + x * 3 });
    }

    // Packer: bottles run up to the pick table; a group of six (2 x 3) waits there while there is product.
    for (const x of zone(ctx, PACKER_ID, px + PACKER.pickX - 0.2)) pool.add(x, BELT_Y, z, { fill: 1, cap: true, label: 1 });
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
