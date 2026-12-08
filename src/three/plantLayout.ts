/**
 * Where everything stands on the diorama, computed from the simulator's roster and graph
 * (no machine ids hard-coded). Scene units are roughly decimetres; the slab top is y = 0,
 * +x is downstream, +z is towards the viewer. Pure.
 */
import { BUFFERS, MACHINES, type MaterialEdgeId } from '../sim/config';
import { MATERIAL_CHAIN, MATERIAL_EDGES, ROLES, type EdgeId } from '../sim/graph';
import { MACHINE_IDS, type MachineId, type MachineType } from '../sim/types';
import type { Vec3 } from './types';

export const SLAB = { w: 22, d: 10, h: 0.6, radius: 0.9 } as const;

/** Bounding footprint (w along x, d along z) and height of each machine type's shell. */
export const FOOTPRINTS: Record<MachineType, { w: number; d: number; h: number }> = {
  mixer: { w: 2.0, d: 2.0, h: 2.9 },
  pump: { w: 1.7, d: 1.1, h: 1.15 },
  chiller: { w: 2.5, d: 2.8, h: 1.75 },
  filler: { w: 3.1, d: 2.5, h: 1.95 },
  capper: { w: 1.5, d: 1.6, h: 2.1 },
  labeller: { w: 1.6, d: 1.7, h: 1.5 },
  packer: { w: 3.0, d: 2.4, h: 2.1 },
  conveyor: { w: 1.6, d: 1.0, h: 0.95 },
  compressor: { w: 2.3, d: 1.2, h: 1.8 },
};

/** Row positions (z) and gaps between front-row machines. */
export const ROWS = { front: 1.15, back: -2.55, carrier: 2.75 } as const;
const GAP = 1.0;
/** Extra room before the chilled machine for the product pipe and heat exchanger. */
const GAP_BEFORE_CHILLED = 1.7;

/** Bottle conveyor: belt height (top surface), width, and the line it runs along. */
export const BELT = { height: 0.62, width: 0.56, z: ROWS.front } as const;

export interface MachineSlot {
  id: MachineId;
  /** Footprint centre on the slab: [x, z]. */
  pos: [number, number];
  /** Bounding size [w, h, d]. */
  size: Vec3;
}

function slot(id: MachineId, x: number, z: number): MachineSlot {
  const f = FOOTPRINTS[MACHINES[id].type];
  return { id, pos: [x, z], size: [f.w, f.h, f.d] };
}

function buildLayout(): Record<MachineId, MachineSlot> {
  const out = {} as Record<MachineId, MachineSlot>;
  // Front row: the material chain left to right, centred on the slab.
  const widths = MATERIAL_CHAIN.map((id) => FOOTPRINTS[MACHINES[id].type].w);
  const gaps = MATERIAL_CHAIN.slice(1).map((id) => (id === ROLES.chilled ? GAP_BEFORE_CHILLED : GAP));
  const total = widths.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0);
  let x = -total / 2;
  MATERIAL_CHAIN.forEach((id, i) => {
    out[id] = slot(id, x + widths[i]! / 2, ROWS.front);
    x += widths[i]! + (gaps[i] ?? 0);
  });
  const xOf = (id: MachineId) => out[id]!.pos[0];
  // Back row: the chiller between the machine whose flow it cools and the machine it supplies.
  out[ROLES.chiller] = slot(ROLES.chiller, (xOf(ROLES.chilledFlow) + xOf(ROLES.chilled)) / 2, ROWS.back + 0.35);
  // The air compressor between the first and last air users.
  const air = ROLES.airUsers.map(xOf);
  out[ROLES.airSource] = slot(ROLES.airSource, (Math.min(...air) + Math.max(...air)) / 2, ROWS.back);
  // The conveyor drive in front of the belt, in the middle of the machines it carries.
  const carried = ROLES.carried.map(xOf);
  out[ROLES.carrier] = slot(ROLES.carrier, (Math.min(...carried) + Math.max(...carried)) / 2, ROWS.carrier);
  for (const id of MACHINE_IDS) if (!out[id]) throw new Error(`plantLayout: no slot for ${id}`);
  return out;
}

export const MACHINES_LAYOUT: Record<MachineId, MachineSlot> = buildLayout();

/** Plate heat exchanger: on the product pipe, in front of the chiller (part of the chiller's shell). */
export const HX_LOCAL: Vec3 = [0, 0, 0.95];
export const HX: Vec3 = [
  MACHINES_LAYOUT[ROLES.chiller].pos[0] + HX_LOCAL[0],
  0,
  MACHINES_LAYOUT[ROLES.chiller].pos[1] + HX_LOCAL[2],
];

/** Where the bottle conveyor starts (filler outfeed) and ends (packer infeed), in x. */
const firstBottle = MATERIAL_CHAIN[MATERIAL_CHAIN.indexOf(ROLES.chilled)]!;
const lastBottle = MATERIAL_CHAIN[MATERIAL_CHAIN.length - 1]!;
export const CONVEYOR = {
  x0: MACHINES_LAYOUT[firstBottle].pos[0] + FOOTPRINTS[MACHINES[firstBottle].type].w / 2 - 0.35,
  x1: MACHINES_LAYOUT[lastBottle].pos[0] - FOOTPRINTS[MACHINES[lastBottle].type].w / 2 + 0.55,
  z: BELT.z,
  width: BELT.width,
  height: BELT.height,
} as const;

/** Infeed x of a machine on the belt (where its queue ends) and outfeed x (where its output starts). */
export function beltInfeed(id: MachineId): number {
  if (id === lastBottle) return CONVEYOR.x1;
  return MACHINES_LAYOUT[id].pos[0] - 0.42;
}
export function beltOutfeed(id: MachineId): number {
  if (id === firstBottle) return CONVEYOR.x0;
  return MACHINES_LAYOUT[id].pos[0] + 0.42;
}

export interface BottleSegment {
  edge: MaterialEdgeId;
  from: MachineId;
  to: MachineId;
  /** Upstream end (outfeed of `from`) and downstream end (infeed of `to`), x. */
  x0: number;
  x1: number;
  /** Bottles on the segment when it is full. */
  bottles: number;
}

/** Bottle-carrying material edges: from the filler onwards. */
export const BOTTLE_SEGMENTS: readonly BottleSegment[] = MATERIAL_EDGES.filter(
  (e) => MATERIAL_CHAIN.indexOf(e.from) >= MATERIAL_CHAIN.indexOf(ROLES.chilled),
).map((e) => ({ edge: e.id, from: e.from, to: e.to, x0: beltOutfeed(e.from), x1: beltInfeed(e.to), bottles: BUFFERS[e.id].bottles }));

export function isBottleEdge(id: EdgeId): boolean {
  return BOTTLE_SEGMENTS.some((s) => s.edge === id);
}
