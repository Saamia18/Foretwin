/**
 * Transfer pump: an end-suction centrifugal pump. A spiral volute casing (the tinted body) with
 * the suction facing the mixer (-x) and the discharge pointing up, a coupling guard, and a finned
 * motor on a skid. Built with the motor on -x, then turned half a revolution about y.
 */
import { Matrix4, Vector3, type BufferGeometry } from 'three';
import { place } from '../geometry/merge';
import { nozzleCenter, voluteGeometry, type VoluteSpec } from '../geometry/volute';
import type { Vec3 } from '../types';
import { cyl, flange, motor, rbox, skid } from './parts';
import { Buckets, type Shell } from './types';

const AXIS_Y = 0.5;
const VOLUTE_X = 0.5;
const VOLUTE: VoluteSpec = { r0: 0.2, r1: 0.3, nozzleTop: 0.4, depth: 0.24, bevel: 0.03 };
const TURN = new Matrix4().makeRotationY(Math.PI);

function turned(p: Vec3): Vec3 {
  const v = new Vector3(...p).applyMatrix4(TURN);
  return [v.x, v.y, v.z];
}

const NOZZLE = nozzleCenter(VOLUTE);

/** Pipe ends in the local frame (after the turn), for routes. */
export const PUMP_PORTS = {
  suction: turned([0.86, AXIS_Y, 0]),
  discharge: turned([VOLUTE_X, AXIS_Y + NOZZLE[1] + 0.06, -NOZZLE[0]]),
};

export function buildPump(): Shell {
  const b = new Buckets();
  // Volute: spiral in the yz plane, extruded along x.
  b.add('body', place(voluteGeometry(VOLUTE), { position: [VOLUTE_X, AXIS_Y, 0], rotation: [0, Math.PI / 2, 0] }));
  const m = motor({ r: 0.2, len: 0.5, at: [-0.26, AXIS_Y, 0] });
  b.add('ivory', ...m.body);
  b.add('metal', ...m.trim);
  b.add('dark', ...m.dark);
  // Skid, bearing pedestal under the volute.
  b.add('sandDeep', skid(1.66, 1.0, 0.07), rbox(0.3, AXIS_Y - 0.25, 0.4, [VOLUTE_X - 0.12, (AXIS_Y - 0.25) / 2 + 0.07, 0], 0.04));
  // Coupling guard between motor and casing.
  b.add('accent', cyl(0.12, 0.3, [0.17, AXIS_Y, 0], 'x', 22));
  // Suction and discharge nozzles with flanges.
  const [, ny] = NOZZLE;
  b.add(
    'metal',
    cyl(0.08, 0.22, [0.75, AXIS_Y, 0], 'x', 18),
    flange(0.08, [0.84, AXIS_Y, 0], 'x'),
    flange(0.07, [VOLUTE_X, AXIS_Y + ny + 0.03, -NOZZLE[0]]),
  );
  const parts = b.build();
  for (const g of Object.values(parts) as BufferGeometry[]) g.applyMatrix4(TURN);
  // Terminal box top of the motor, after the turn.
  return { parts, keyed: {}, puck: turned([-0.25, AXIS_Y + 0.2 * 1.4, 0]) };
}
