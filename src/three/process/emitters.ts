/**
 * Emitters put bottles into the shared pool each frame. Each keeps its own small state (gaps,
 * phases) and reads only simulator state: run state, throughput and edge fill.
 */
import { MACHINES } from '../../sim/config';
import type { MachineId } from '../../sim/types';
import { BOTTLE_SEGMENTS, CONVEYOR } from '../plantLayout';
import type { QueueSpec } from '../queueLayout';
import type { EdgeVisuals, MachineVisuals, PlantVisual } from '../types';
import type { BottlePool } from './bottlePool';
import { segmentLayout, stepGap, type Gap } from './flowLayout';
import type { Camera } from 'three';
import type { InstanceWriter } from './instances';
import type { MachineMotion } from './MotionDriver';
import type { BeltMotion } from './motion';

export const BELT_Y = CONVEYOR.height + 0.01;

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

/** A machine is producing output this sample. */
export function producing(machines: MachineVisuals, id: MachineId): boolean {
  const v = machines[id];
  return v.runState === 'running' && v.throughput > 0.02;
}

/** What bottles on a segment look like, from the machine they have just left. */
export function lookAfter(id: MachineId) {
  const t = MACHINES[id].type;
  return { cap: t === 'capper' || t === 'labeller', label: t === 'labeller' ? 1 : 0 };
}

/** Bottles on every accumulation conveyor segment: queues from edge fill, moving bottles from belt travel. */
export function conveyorEmitter(): Emitter {
  const segs = BOTTLE_SEGMENTS.map((s) => ({
    seg: s,
    spec: { x0: s.x0, x1: s.x1, capacity: s.bottles, z: CONVEYOR.z, width: CONVEYOR.width - 0.06 } as QueueSpec,
    look: { fill: 1, ...lookAfter(s.from) },
    gap: null as Gap | null,
  }));
  return (ctx) => {
    for (const s of segs) {
      s.gap = stepGap(s.gap, ctx.beltStep, producing(ctx.machines, s.seg.from), s.spec.x1 - s.spec.x0);
      const fill = ctx.edges[s.seg.edge]?.fill ?? 0;
      const flow = segmentLayout({ spec: s.spec, fill, travel: ctx.belt.travel, gap: s.gap });
      for (const [x, z] of flow.queued) ctx.pool.add(x, BELT_Y, z, s.look);
      for (const x of flow.moving) ctx.pool.add(x, BELT_Y, s.spec.z, s.look);
    }
  };
}
