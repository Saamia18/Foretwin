/**
 * Camera framing for the diorama: named presets (overview, top, zones, one per machine)
 * fitted to the canvas aspect ratio. Positions come from plantLayout.ts. Pure.
 */
import { MACHINES } from '../sim/config';
import { MACHINE_IDS, type MachineId } from '../sim/types';
import { CONVEYOR, MACHINES_LAYOUT, SLAB } from './plantLayout';
import { ZONE_VIEWS, type Vec3, type ViewName, type ZoneView } from './types';

export { BELT, BOTTLE_SEGMENTS, CONVEYOR, FOOTPRINTS, HX, MACHINES_LAYOUT, SLAB } from './plantLayout';

export interface CameraPose {
  position: Vec3;
  target: Vec3;
}

const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Corners of an axis-aligned box. */
export function boxCorners(center: Vec3, size: Vec3): Vec3[] {
  const out: Vec3[] = [];
  for (const sx of [-0.5, 0.5]) for (const sy of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) {
    out.push([center[0] + sx * size[0], center[1] + sy * size[1], center[2] + sz * size[2]]);
  }
  return out;
}

/**
 * Smallest camera distance along `dir` (target -> camera) at which every point fits
 * in a perspective view with vertical fov `fovDeg` and the given aspect.
 */
export function fitDistance(points: readonly Vec3[], target: Vec3, dir: Vec3, fovDeg: number, aspect: number, margin = 1.08): number {
  const d = norm(dir);
  const worldUp: Vec3 = Math.abs(d[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0];
  const right = norm(cross(worldUp, d));
  const up = cross(d, right);
  const tanV = Math.tan(((fovDeg / 2) * Math.PI) / 180) / margin;
  const tanH = tanV * aspect;
  let best = 0;
  for (const p of points) {
    const rel: Vec3 = [p[0] - target[0], p[1] - target[1], p[2] - target[2]];
    const z = dot(rel, d); // towards the camera
    best = Math.max(best, z + Math.abs(dot(rel, right)) / tanH, z + Math.abs(dot(rel, up)) / tanV);
  }
  return best;
}

function poseFrom(target: Vec3, dir: Vec3, dist: number): CameraPose {
  const d = norm(dir);
  return { target, position: [target[0] + d[0] * dist, target[1] + d[1] * dist, target[2] + d[2] * dist] };
}

function machineBox(id: MachineId): Vec3[] {
  const m = MACHINES_LAYOUT[id];
  return boxCorners([m.pos[0], m.size[1] / 2, m.pos[1]], m.size);
}

export function zoneMachines(view: ZoneView): MachineId[] {
  return MACHINE_IDS.filter((id) => MACHINES[id].zone === ZONE_VIEWS[view].zone);
}

/** Centre of a set of points (bounding-box centre). */
function centreOf(pts: readonly Vec3[]): Vec3 {
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let i = 0; i < 3; i++) {
    lo[i] = Math.min(lo[i]!, p[i]!);
    hi[i] = Math.max(hi[i]!, p[i]!);
  }
  return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
}

function isZone(v: ViewName): v is ZoneView {
  return v in ZONE_VIEWS;
}

/** Camera pose for a named view at the current canvas aspect ratio. */
export function presetFor(view: ViewName, aspect: number, fov = 38): CameraPose {
  if (view === 'top') {
    const target: Vec3 = [0, 0, 0];
    const dir: Vec3 = [0, 1, 0.0001];
    return poseFrom(target, dir, fitDistance(boxCorners([0, 0, 0], [SLAB.w, 0.1, SLAB.d]), target, dir, fov, aspect, 1.04));
  }
  if (view === 'overview') {
    const machines = MACHINE_IDS.flatMap(machineBox);
    if (aspect >= 1) {
      const pts = [...machines, ...boxCorners([0, -SLAB.h / 2, 0], [SLAB.w, SLAB.h, SLAB.d])];
      const dir: Vec3 = [0.06, 1.2, 1];
      const target: Vec3 = [0, 0.3, 0.2];
      return poseFrom(target, dir, fitDistance(pts, target, dir, fov, aspect, 1.02));
    }
    // Portrait: look along the line from the downstream front corner so it recedes in depth.
    const dir: Vec3 = [0.95, 0.9, 0.75];
    const c = centreOf(machines);
    // Aim a little above the centre so the plant sits lower, clear of the controls and labels at the top.
    const target: Vec3 = [c[0], c[1] + 1.4, c[2]];
    return poseFrom(target, dir, fitDistance(machines, target, dir, fov, aspect, 0.98));
  }
  if (isZone(view)) {
    const pts = zoneMachines(view).flatMap(machineBox);
    if (view === 'line') pts.push(...boxCorners([(CONVEYOR.x0 + CONVEYOR.x1) / 2, 0.3, CONVEYOR.z], [CONVEYOR.x1 - CONVEYOR.x0, 0.6, 0.6]));
    const target = centreOf(pts);
    const dir: Vec3 = aspect >= 1 ? [0.2, 0.75, 1] : [0.55, 0.85, 1];
    return poseFrom(target, dir, fitDistance(pts, target, dir, fov, aspect, 1.12));
  }
  const m = MACHINES_LAYOUT[view];
  const target: Vec3 = [m.pos[0], m.size[1] * 0.42, m.pos[1]];
  // High enough to look over the front row (back-row machines, the drive in front of the belt).
  const dir: Vec3 = [0.4, 0.95, 1];
  return poseFrom(target, dir, fitDistance(machineBox(view), target, dir, fov, aspect, 1.35));
}
