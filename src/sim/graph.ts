/**
 * The plant graph: 11 typed edges, defined once here.
 *  material  product or bottles flow from -> to through a buffer (BUFFERS in config.ts)
 *  utility   the source supplies something the target needs (chilled product, compressed air)
 *  carrier   the conveyor drive moves the belts the target sits on
 */
import { BUFFERS, type MaterialEdgeId } from './config';
import { MACHINE_IDS, type MachineId } from './types';

export type EdgeKind = 'material' | 'utility' | 'carrier';

export interface Edge {
  id: string;
  kind: EdgeKind;
  from: MachineId;
  to: MachineId;
  /** What travels along it. */
  what: string;
}

export const EDGES = [
  { id: 'M1-M2', kind: 'material', from: 'M1', to: 'M2', what: 'mixed product (mixer tank)' },
  { id: 'M2-M4', kind: 'material', from: 'M2', to: 'M4', what: 'chilled product to the filler bowl' },
  { id: 'M4-M5', kind: 'material', from: 'M4', to: 'M5', what: 'filled bottles' },
  { id: 'M5-M6', kind: 'material', from: 'M5', to: 'M6', what: 'capped bottles' },
  { id: 'M6-M7', kind: 'material', from: 'M6', to: 'M7', what: 'labelled bottles' },
  { id: 'M3-M4', kind: 'utility', from: 'M3', to: 'M4', what: 'product cooling (product temperature)' },
  { id: 'M9-M5', kind: 'utility', from: 'M9', to: 'M5', what: 'compressed air' },
  { id: 'M9-M7', kind: 'utility', from: 'M9', to: 'M7', what: 'compressed air' },
  { id: 'M8-M5', kind: 'carrier', from: 'M8', to: 'M5', what: 'belt drive' },
  { id: 'M8-M6', kind: 'carrier', from: 'M8', to: 'M6', what: 'belt drive' },
  { id: 'M8-M7', kind: 'carrier', from: 'M8', to: 'M7', what: 'belt drive' },
] as const satisfies readonly Edge[];

export type EdgeId = (typeof EDGES)[number]['id'];

/** Returns a list of problems; empty means the graph is valid. */
export function validateGraph(edges: readonly Edge[], ids: readonly string[] = MACHINE_IDS): string[] {
  const errors: string[] = [];
  const known = new Set(ids);
  const seen = new Set<string>();
  for (const e of edges) {
    if (seen.has(e.id)) errors.push(`duplicate edge id ${e.id}`);
    seen.add(e.id);
    if (!known.has(e.from)) errors.push(`${e.id}: unknown machine ${e.from}`);
    if (!known.has(e.to)) errors.push(`${e.id}: unknown machine ${e.to}`);
    if (e.from === e.to) errors.push(`${e.id}: self loop`);
    if (e.kind === 'material' && !(e.id in BUFFERS)) errors.push(`${e.id}: material edge without a buffer`);
  }
  // Cycle check on material edges (depth-first search with colours).
  const material = edges.filter((e) => e.kind === 'material');
  const colour = new Map<string, 0 | 1 | 2>();
  const visit = (n: string): boolean => {
    colour.set(n, 1);
    for (const e of material) {
      if (e.from !== n) continue;
      const c = colour.get(e.to) ?? 0;
      if (c === 1 || (c === 0 && visit(e.to))) return true;
    }
    colour.set(n, 2);
    return false;
  };
  for (const n of ids) if ((colour.get(n) ?? 0) === 0 && visit(n)) {
    errors.push('material edges contain a cycle');
    break;
  }
  return errors;
}

{
  const errors = validateGraph(EDGES);
  if (errors.length) throw new Error(`Invalid plant graph: ${errors.join('; ')}`);
}

export const MATERIAL_EDGES = EDGES.filter((e) => e.kind === 'material') as ReadonlyArray<Edge & { id: MaterialEdgeId }>;

export function inboundMaterial(id: MachineId): (Edge & { id: MaterialEdgeId }) | undefined {
  return MATERIAL_EDGES.find((e) => e.to === id);
}

export function outboundMaterial(id: MachineId): (Edge & { id: MaterialEdgeId }) | undefined {
  return MATERIAL_EDGES.find((e) => e.from === id);
}

/** Material chain upstream to downstream (the material edges form one path). */
export const MATERIAL_CHAIN: readonly MachineId[] = (() => {
  const head = MATERIAL_EDGES.find((e) => !MATERIAL_EDGES.some((f) => f.to === e.from))!.from;
  const chain: MachineId[] = [head];
  for (let e = outboundMaterial(head); e; e = outboundMaterial(e.to)) chain.push(e.to);
  return chain;
})();

export function sourcesOf(id: MachineId, kind: EdgeKind): MachineId[] {
  return EDGES.filter((e) => e.kind === kind && e.to === id).map((e) => e.from);
}

export function targetsOf(id: MachineId, kind: EdgeKind): MachineId[] {
  return EDGES.filter((e) => e.kind === kind && e.from === id).map((e) => e.to);
}

export interface Roles {
  chiller: MachineId;
  chilled: MachineId;
  airSource: MachineId;
  airUsers: readonly MachineId[];
  carrier: MachineId;
  carried: readonly MachineId[];
  chilledFlow: MachineId;
}

/** Roles derived from the graph so plant.ts never hard-codes machine ids. */
export const ROLES: Roles = {
  chiller: EDGES.find((e) => e.kind === 'utility' && e.what.startsWith('product cooling'))!.from,
  chilled: EDGES.find((e) => e.kind === 'utility' && e.what.startsWith('product cooling'))!.to,
  airSource: EDGES.find((e) => e.kind === 'utility' && e.what === 'compressed air')!.from,
  airUsers: EDGES.filter((e) => e.kind === 'utility' && e.what === 'compressed air').map((e) => e.to),
  carrier: EDGES.find((e) => e.kind === 'carrier')!.from,
  carried: EDGES.filter((e) => e.kind === 'carrier').map((e) => e.to),
  /** Machine whose flow passes the chiller's heat exchanger (feeds the chilled machine). */
  chilledFlow: MATERIAL_EDGES.find((e) => e.to === EDGES.find((x) => x.what.startsWith('product cooling'))!.to)!.from,
};
