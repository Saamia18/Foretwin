/** How X-ray parts follow simulator state. Pure, so it is unit-tested without a GPU. */
import { inboundMaterial, outboundMaterial } from '../../sim/graph';
import type { MachineId } from '../../sim/types';
import type { EdgeVisuals, MachineVisual } from '../types';
import type { XrayDrive, XrayIndicator, XrayPart } from './defs';

/** Resting shell opacity while X-ray is on, and where the fade starts when a machine is x-rayed. */
export const XRAY_OPACITY = 0.22;
export const XRAY_FADE_FROM = 0.9;
/** Fade rate for dampFactor: most of the way in about 0.3 s. */
export const XRAY_FADE_RATE = 10;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Level 0..1 for a level drive: the buffer into or out of the machine, or a channel reading over its
 * nominal (divided by `full`). A missing reading (sensor dropout) keeps the previous level.
 */
export function levelFill(drive: Extract<XrayDrive, { kind: 'level' }>, id: MachineId, v: MachineVisual, edges: EdgeVisuals, prev: number): number {
  const src = drive.source;
  if ('edge' in src) {
    const e = src.edge === 'in' ? inboundMaterial(id) : outboundMaterial(id);
    const f = e ? edges[e.id]?.fill : undefined;
    return f === undefined || !Number.isFinite(f) ? prev : clamp01(f);
  }
  const r = v.ratio?.[src.channel];
  return r === undefined || !Number.isFinite(r) ? prev : clamp01(r / src.full);
}

/** Rotation for a spin drive from the machine's damped motion phase. */
export function spinAngle(drive: Extract<XrayDrive, { kind: 'spin' }>, phase: number): number {
  return phase * drive.rate;
}

/** The part shows the fault colour while the machine's own fault is one it is marked for. */
export function faulted(part: XrayPart, v: MachineVisual): boolean {
  return !!v.ownFault && !!part.faults?.includes(v.ownFault as never);
}

export function indicatorOn(ind: XrayIndicator, v: MachineVisual): boolean {
  return v.runState === ind.state;
}
