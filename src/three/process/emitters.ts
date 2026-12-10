/**
 * Emitters put bottles into the shared pool each frame. Each keeps its own small state (gaps,
 * phases) and reads only simulator state: run state, throughput and edge fill.
 */
import { MACHINES } from '../../sim/config';
import { MACHINE_IDS, type MachineId, type MachineType } from '../../sim/types';
import { BOTTLE_SEGMENTS, CONVEYOR, MACHINES_LAYOUT, beltInfeed, beltOutfeed } from '../plantLayout';
import { PACKER } from '../shells/packer';
import type { EdgeVisuals, MachineVisuals, PlantVisual } from '../types';
import type { BottlePool } from './bottlePool';
import { BottleLine, producing } from './bottleLine';
import type { Camera } from 'three';
import type { InstanceWriter } from './instances';
import type { MachineMotion } from './MotionDriver';
import type { BeltMotion } from './motion';

export const BELT_Y = CONVEYOR.height + 0.01;
export { producing };

/** x where the packer picks bottles off the belt onto its pick table. */
export function packerPickX(): number {
  return MACHINES_LAYOUT[byType('packer')].pos[0] + PACKER.pickX - 0.2;
}

export interface FxPools {
  streams: InstanceWriter;
  beads: InstanceWriter;
  puffs: InstanceWriter;
  cartons: InstanceWriter;
  markers: InstanceWriter;
}

export interface EmitContext {
  pool: BottlePool;
  fx: FxPools;
  motion: MachineMotion;
  camera: Camera;
  machines: MachineVisuals;
  edges: EdgeVisuals;
  plant: PlantVisual;
  belt: BeltMotion;
  /** Belt distance moved this frame. */
  beltStep: number;
  dt: number;
  t: number;
  reduced: boolean;
}

export type Emitter = (ctx: EmitContext) => void;

/** What bottles on a segment look like, from the machine they have just left. */
export function lookAfter(id: MachineId) {
  const t = MACHINES[id].type;
  return { cap: t === 'capper' || t === 'labeller', label: t === 'labeller' ? 1 : 0 };
}

const byType = (t: MachineType): MachineId => MACHINE_IDS.find((id) => MACHINES[id].type === t)!;

/**
 * Every bottle between the filler outfeed and the packer pick table, from the persistent line
 * model (bottleLine.ts). Looks follow position: a cap once past the capper turret, the label
 * wrapping on through the labeller, bottles spinning against the label pad.
 */
export function conveyorEmitter(): Emitter {
  const line = new BottleLine(packerPickX());
  const capper = byType('capper');
  const labeller = byType('labeller');
  const capX = MACHINES_LAYOUT[capper].pos[0];
  const lab0 = beltInfeed(labeller);
  const lab1 = beltOutfeed(labeller);
  const looks = BOTTLE_SEGMENTS.map((s) => ({ x0: s.x0, ...lookAfter(s.from) }));
  return (ctx) => {
    line.step({ machines: ctx.machines, edges: ctx.edges, tick: ctx.plant.t, beltSpeed: ctx.belt.speed, dt: ctx.dt, reduced: ctx.reduced });
    const spin = ctx.motion[labeller].phase * 9;
    for (const b of line.bottles()) {
      if (b.x >= lab0 && b.x < lab1) {
        ctx.pool.add(b.x, BELT_Y, b.z, { fill: 1, cap: true, label: (b.x - lab0) / (lab1 - lab0), spin: spin + b.x * 3 });
        continue;
      }
      let look = looks[0]!;
      for (const l of looks) if (b.x >= l.x0) look = l;
      const cap = look.cap || (b.x > capX && b.x < lab0);
      ctx.pool.add(b.x, BELT_Y, b.z, { fill: 1, cap, label: look.label });
    }
  };
}
