/**
 * Failure visuals from run states: a small mustard idle marker above each starved machine, and a
 * soft pulse travelling along every affected edge: into a starved machine, out of a blocked one,
 * and along a supply line into a machine it has tripped. Camera-facing glow sprites (one draw call).
 * Under reduced motion the pulse holds still at the middle of the edge; the markers still show.
 */
import { Color } from 'three';
import { EDGES, type EdgeId } from '../../sim/graph';
import { MACHINE_IDS } from '../../sim/types';
import { BOTTLE_SEGMENTS, CONVEYOR, MACHINES_LAYOUT } from '../plantLayout';
import { statusHex } from '../palette';
import { ROUTES } from '../routes';
import type { MachineVisuals, Vec3 } from '../types';
import { BELT_Y, type Emitter } from './emitters';
import { pointAt, polyline, type Polyline } from './paths';

/** The edges whose pulse should show for the current run states. */
export function affectedEdges(machines: MachineVisuals): EdgeId[] {
  const out: EdgeId[] = [];
  for (const e of EDGES) {
    const to = machines[e.to].runState;
    const from = machines[e.from].runState;
    if (e.kind === 'material' && (to === 'starved' || from === 'blocked')) out.push(e.id);
    else if (e.kind === 'utility' && to === 'tripped' && from !== 'running') out.push(e.id);
  }
  return out;
}

export function failureEmitter(): Emitter {
  const lines = new Map<EdgeId, Polyline>();
  for (const s of BOTTLE_SEGMENTS) lines.set(s.edge, polyline([[s.x0, BELT_Y + 0.55, CONVEYOR.z], [s.x1, BELT_Y + 0.55, CONVEYOR.z]]));
  for (const r of ROUTES) if (!lines.has(r.edge)) lines.set(r.edge, polyline(r.paths.flat()));
  const warn = new Color(statusHex('warning'));
  const p: Vec3 = [0, 0, 0];

  return (ctx) => {
    const { fx, machines, camera, t, reduced } = ctx;
    const q = camera.quaternion;
    for (const id of affectedEdges(machines)) {
      const line = lines.get(id);
      if (!line) continue;
      const u = reduced ? 0.5 : (t * 0.45) % 1;
      pointAt(line, u * line.length, p);
      const fade = reduced ? 0.8 : Math.sin(u * Math.PI);
      fx.markers.add(p[0], p[1], p[2], 0.4 + 0.3 * fade, q, warn);
    }
    for (const id of MACHINE_IDS) {
      if (machines[id].runState !== 'starved') continue;
      const s = MACHINES_LAYOUT[id];
      const breathe = reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 2.4);
      fx.markers.add(s.pos[0], s.size[1] * 0.75, s.pos[1] + s.size[2] * 0.25, 0.62 * breathe, q, warn);
    }
  };
}
