/**
 * Diorama layout in scene units (roughly decimetres). The slab top is y = 0.
 * Machines stand in a row, upstream (M1) on the left; the conveyor runs in front.
 */
import type { MachineId } from '../sim/types';
import type { Vec3, ViewName } from './types';

export const SLAB = { w: 13, d: 6.8, h: 0.6, radius: 0.7 } as const;

/** Footprint centre on the slab (x, z) and bounding size (w, h, d) of each machine. */
export const MACHINES_LAYOUT: Record<MachineId, { pos: [number, number]; size: Vec3; short: string }> = {
  M1: { pos: [-4.55, -0.45], size: [2.2, 1.6, 1.2], short: 'Compressor' },
  M2: { pos: [-1.55, -0.45], size: [2.0, 1.4, 1.3], short: 'Slurry pump' },
  M3: { pos: [1.6, -0.45], size: [1.9, 1.3, 1.0], short: 'Motor' },
  M4: { pos: [3.8, -0.75], size: [1.3, 1.1, 1.3], short: 'Gearbox' },
};

export const CONVEYOR = { z: 1.9, x0: -6.0, x1: 6.0, width: 0.8, height: 0.42 } as const;
export const CABLE_TRAY = { z: -2.85, x0: -6.0, x1: 6.0 } as const;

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

const MACHINE_HEIGHT = 1.6;

function poseFrom(target: Vec3, dir: Vec3, dist: number): CameraPose {
  const d = norm(dir);
  return { target, position: [target[0] + d[0] * dist, target[1] + d[1] * dist, target[2] + d[2] * dist] };
}

/** Camera pose for a named view at the current canvas aspect ratio. */
export function presetFor(view: ViewName, aspect: number, fov = 38): CameraPose {
  if (view === 'overview' || view === 'top') {
    const pts = [
      ...boxCorners([0, MACHINE_HEIGHT / 2, -0.4], [SLAB.w - 0.6, MACHINE_HEIGHT, 3]),
      ...boxCorners([0, -SLAB.h / 2, 0], [SLAB.w, SLAB.h, SLAB.d]),
    ];
    if (view === 'top') {
      const target: Vec3 = [0, 0, 0];
      const corners = boxCorners([0, 0, 0], [SLAB.w, 0.1, SLAB.d]);
      return poseFrom(target, [0, 1, 0.0001], fitDistance(corners, target, [0, 1, 0.0001], fov, aspect, 1.04));
    }
    // Landscape: frontal three-quarter. Portrait: look along the line so it recedes in depth.
    if (aspect >= 1) {
      const dir: Vec3 = [0.1, 0.78, 1];
      const target: Vec3 = [0, 0.2, 0.15];
      return poseFrom(target, dir, fitDistance(pts, target, dir, fov, aspect, 1.03));
    }
    // Portrait: look along the line and frame the machines and conveyor; the slab may crop.
    const core = [
      ...boxCorners([0, MACHINE_HEIGHT / 2, -0.45], [SLAB.w - 2, MACHINE_HEIGHT, 1.4]),
      ...boxCorners([0, 0.25, CONVEYOR.z], [SLAB.w - 1, 0.5, CONVEYOR.width]),
    ];
    const dir: Vec3 = [0.8, 0.95, 1];
    const target: Vec3 = [0.2, 0.35, 0.5];
    return poseFrom(target, dir, fitDistance(core, target, dir, fov, aspect, 1.0));
  }
  const m = MACHINES_LAYOUT[view];
  const target: Vec3 = [m.pos[0], m.size[1] * 0.45, m.pos[1]];
  const dir: Vec3 = [0.55, 0.42, 1];
  const pts = boxCorners([m.pos[0], m.size[1] / 2, m.pos[1]], m.size);
  return poseFrom(target, dir, fitDistance(pts, target, dir, fov, aspect, 1.45));
}
