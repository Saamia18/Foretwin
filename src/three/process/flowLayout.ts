/**
 * Bottles on one accumulation conveyor segment. Pure.
 *
 * - Queued bottles: queueCount(fill, capacity) of them, packed at the downstream end by queueLayout,
 *   so the visible pile-up is the simulator's buffer level to within one bottle (rounding).
 * - Moving bottles: single file on the belt centre line, one every `pitch`, upstream of the queue.
 *   Their phase is the belt travel (the integral of belt speed over time; belt speed x time when the
 *   speed is constant), so they move at exactly the belt speed and freeze when the belt stops.
 *   They stop one pitch short of the queue tail and skip the gap interval (see stepGap).
 */
import { BOTTLE_PITCH, lanesFor, queueCount, queueLayout, type QueueSpec } from '../queueLayout';

/** Empty stretch of belt in distance from the segment's upstream end: [start, end). */
export interface Gap {
  start: number;
  end: number;
}

export interface SegmentFlowInput {
  spec: QueueSpec;
  /** Simulator edge fill, 0 to 1. */
  fill: number;
  /** Belt travel so far, scene units. */
  travel: number;
  gap?: Gap | null;
  pitch?: number;
}

export interface SegmentFlow {
  /** [x, z] of queued bottles (downstream end first). */
  queued: Array<[number, number]>;
  /** x of moving bottles (upstream to downstream), on the belt centre line spec.z. */
  moving: number[];
  /** x of the upstream edge of the queue (spec.x1 when the queue is empty). */
  tail: number;
}

/** x where the queue's last row ends, measured like queueLayout packs it. */
export function queueTail(fill: number, spec: QueueSpec, pitch = BOTTLE_PITCH): number {
  const n = queueCount(fill, spec.capacity);
  if (n === 0) return spec.x1;
  const lanes = lanesFor(spec, pitch);
  const rowsFull = Math.ceil(spec.capacity / lanes);
  const dx = Math.min(pitch, (spec.x1 - spec.x0) / Math.max(1, rowsFull));
  return spec.x1 - dx * Math.ceil(n / lanes);
}

const mod = (a: number, b: number) => ((a % b) + b) % b;

export function segmentLayout({ spec, fill, travel, gap = null, pitch = BOTTLE_PITCH }: SegmentFlowInput): SegmentFlow {
  const queued = queueLayout(fill, spec, pitch);
  const tail = queueTail(fill, spec, pitch);
  const moving: number[] = [];
  const limit = tail - pitch; // keep a pitch clear in front of the queue
  for (let x = spec.x0 + mod(travel, pitch); x < limit; x += pitch) {
    const s = x - spec.x0;
    if (gap && s >= gap.start && s < gap.end) continue;
    moving.push(x);
  }
  return { queued, moving, tail };
}

/**
 * The empty stretch behind a machine that stopped feeding the segment. While the source is not
 * producing, a gap opens at the upstream end and grows at belt speed. Once it produces again the
 * gap's upstream edge follows, so the gap travels downstream and disappears off the far end.
 */
export function stepGap(gap: Gap | null, distance: number, sourceProducing: boolean, length: number): Gap | null {
  const d = Math.max(0, distance);
  if (!sourceProducing) {
    if (!gap) return { start: 0, end: Math.min(length, d) };
    return { start: 0, end: Math.min(length, gap.end + d) };
  }
  if (!gap) return null;
  const start = gap.start + d;
  if (start >= length) return null;
  return { start, end: Math.min(length, gap.end + d) };
}
