/**
 * Pipe routes for the edges that are not bottle conveyor segments, in world coordinates, built
 * from the graph and each shell's port constants. Product pipes (teal) follow the material edges
 * before the filler, passing through the heat exchanger; the chilled-water loop (pale blue) is
 * the chiller's supply to the filler; air lines (sage) run from the compressor to each air user.
 * Carrier edges are drawn by the conveyor. Pure.
 */
import { MACHINES } from '../sim/config';
import { EDGES, ROLES, type EdgeId } from '../sim/graph';
import type { MachineId } from '../sim/types';
import { MACHINES_LAYOUT, isBottleEdge } from './plantLayout';
import { CAPPER_PORTS } from './shells/capper';
import { CHILLER_PORTS } from './shells/chiller';
import { COMPRESSOR_PORTS } from './shells/compressor';
import { FILLER_PORTS } from './shells/filler';
import { MIXER_PORTS } from './shells/mixer';
import { PACKER_PORTS } from './shells/packer';
import { PUMP_PORTS } from './shells/pump';
import type { Vec3 } from './types';

export type RouteKind = 'product' | 'chilled' | 'air';

export interface Route {
  edge: EdgeId;
  kind: RouteKind;
  /** Polylines in flow order (a product route is split by the heat exchanger). */
  paths: Vec3[][];
}

/** Height the overhead lines run at. */
const OVERHEAD = { product: 2.3, air: 1.55 } as const;

export function world(id: MachineId, p: Vec3): Vec3 {
  const { pos } = MACHINES_LAYOUT[id];
  return [pos[0] + p[0], p[1], pos[1] + p[2]];
}

function outlet(id: MachineId): Vec3 {
  switch (MACHINES[id].type) {
    case 'mixer':
      return world(id, MIXER_PORTS.out);
    case 'pump':
      return world(id, PUMP_PORTS.discharge);
    default:
      throw new Error(`routes: no product outlet on ${id}`);
  }
}

function inlet(id: MachineId): Vec3 {
  switch (MACHINES[id].type) {
    case 'pump':
      return world(id, PUMP_PORTS.suction);
    case 'filler':
      return world(id, FILLER_PORTS.in);
    default:
      throw new Error(`routes: no product inlet on ${id}`);
  }
}

function airInlet(id: MachineId): Vec3 {
  switch (MACHINES[id].type) {
    case 'capper':
      return world(id, CAPPER_PORTS.air);
    case 'packer':
      return world(id, PACKER_PORTS.air);
    default:
      throw new Error(`routes: no air inlet on ${id}`);
  }
}

/** Low run between two horizontal nozzles facing each other along x: across, step, across. */
function lowRun(a: Vec3, b: Vec3): Vec3[] {
  const mx = (a[0] + b[0]) / 2;
  return [a, [mx, a[1], a[2]], [mx, b[1], b[2]], b];
}

function productPaths(from: MachineId, to: MachineId): Vec3[][] {
  const a = outlet(from);
  const b = inlet(to);
  if (from !== ROLES.chilledFlow || to !== ROLES.chilled) return [lowRun(a, b)];
  // Through the heat exchanger in front of the chiller.
  const hxIn = world(ROLES.chiller, CHILLER_PORTS.productIn);
  const hxOut = world(ROLES.chiller, CHILLER_PORTS.productOut);
  const rise = Math.max(a[1], hxIn[1]) + 0.32;
  const toHx: Vec3[] = [a, [a[0], rise, a[2]], [a[0], rise, hxIn[2]], [hxIn[0] - 0.3, rise, hxIn[2]], [hxIn[0] - 0.3, hxIn[1], hxIn[2]], hxIn];
  const y = OVERHEAD.product;
  const toFiller: Vec3[] = [hxOut, [hxOut[0] + 0.3, hxOut[1], hxOut[2]], [hxOut[0] + 0.3, y, hxOut[2]], [b[0], y, hxOut[2]], [b[0], y, b[2]], b];
  return [toHx, toFiller];
}

/** Chilled-water loop: supply from the cabinet into the exchanger, return back to the cabinet. */
function chilledPaths(): Vec3[][] {
  const c = ROLES.chiller;
  const leg = (from: Vec3, to: Vec3): Vec3[] => {
    const mz = (from[2] + to[2]) / 2;
    return [world(c, from), world(c, [from[0], from[1], mz]), world(c, [to[0], to[1], mz]), world(c, to)];
  };
  return [leg(CHILLER_PORTS.cabinetSupply, CHILLER_PORTS.hxSupply), leg(CHILLER_PORTS.hxReturn, CHILLER_PORTS.cabinetReturn)];
}

function airPath(to: MachineId): Vec3[] {
  const src = ROLES.airSource;
  const toLeft = MACHINES_LAYOUT[to].pos[0] < MACHINES_LAYOUT[src].pos[0];
  const a = world(src, toLeft ? COMPRESSOR_PORTS.left : COMPRESSOR_PORTS.right);
  const b = airInlet(to);
  const y = OVERHEAD.air;
  return [a, [a[0], y, a[2]], [b[0], y, a[2]], [b[0], y, b[2]], b];
}

export function buildRoutes(): Route[] {
  const out: Route[] = [];
  for (const e of EDGES) {
    if (e.kind === 'material' && !isBottleEdge(e.id)) out.push({ edge: e.id, kind: 'product', paths: productPaths(e.from, e.to) });
    else if (e.kind === 'utility' && e.from === ROLES.chiller) out.push({ edge: e.id, kind: 'chilled', paths: chilledPaths() });
    else if (e.kind === 'utility' && e.from === ROLES.airSource) out.push({ edge: e.id, kind: 'air', paths: [airPath(e.to)] });
  }
  return out;
}

export const ROUTES: readonly Route[] = buildRoutes();
