/**
 * Bottle queue on an accumulation conveyor segment. The number of bottles comes from the
 * simulator edge fill (round(fill x capacity)); they pack together at the downstream end in
 * up to `lanes` lanes, like a mass accumulation table. Pure.
 */

export const BOTTLE_PITCH = 0.17;
/** Bottle radius in the scene; queued bottles must stay at least a diameter apart. */
export const BOTTLE_R = 0.062;
export const MAX_LANES = 3;

export interface QueueSpec {
  /** Upstream and downstream ends of the segment, x. */
  x0: number;
  x1: number;
  /** Bottles on the segment when it is full. */
  capacity: number;
  /** Belt centre line z and usable width. */
  z: number;
  width: number;
}

/** Lanes needed so a full segment fits its length at the bottle pitch (at least 1, at most MAX_LANES). */
export function lanesFor(spec: QueueSpec, pitch = BOTTLE_PITCH): number {
  const len = Math.max(1e-6, spec.x1 - spec.x0);
  const byWidth = Math.max(1, Math.min(MAX_LANES, Math.floor(spec.width / pitch)));
  return Math.max(1, Math.min(byWidth, Math.ceil((spec.capacity * pitch) / len)));
}

export function queueCount(fill: number, capacity: number): number {
  const f = Number.isFinite(fill) ? Math.min(1, Math.max(0, fill)) : 0;
  return Math.round(f * capacity);
}

/**
 * Positions [x, z] of the queued bottles, packed from the downstream end. Rows are spaced
 * by the pitch, compressed if a full segment would not otherwise fit.
 */
export function queueLayout(fill: number, spec: QueueSpec, pitch = BOTTLE_PITCH): Array<[number, number]> {
  const n = queueCount(fill, spec.capacity);
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) out.push(queueSlot(spec, i, pitch));
  return out;
}

/**
 * Position [x, z] of queue slot i (0 = downstream end). Slots fill row by row across the lanes;
 * indices past the capacity continue upstream at the same spacing.
 */
export function queueSlot(spec: QueueSpec, i: number, pitch = BOTTLE_PITCH): [number, number] {
  const lanes = lanesFor(spec, pitch);
  const rows = Math.ceil(spec.capacity / lanes);
  const len = spec.x1 - spec.x0;
  const dx = Math.min(pitch, len / Math.max(1, rows));
  const dz = Math.min(pitch, spec.width / lanes);
  const row = Math.floor(i / lanes);
  const lane = i % lanes;
  // Alternate rows shift by half a pitch (nested packing) when there is more than one lane.
  const stagger = lanes > 1 && row % 2 === 1 ? dz / 2 : 0;
  const zOff = (lane - (lanes - 1) / 2) * dz + stagger - (lanes > 1 ? dz / 4 : 0);
  return [spec.x1 - dx * (row + 0.5), spec.z + zOff];
}
