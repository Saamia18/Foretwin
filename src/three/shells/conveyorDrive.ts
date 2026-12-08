/**
 * Conveyor drive: a finned motor and a helical gearbox on a skid in front of the belt, with the
 * output shaft heading back (-z) towards the belt. X-ray turns the gearbox casing to glass and
 * shows the pinion and the gear (keyed, turn about x).
 */
import { helicalGearGeometry, pitchRadius } from '../geometry/helicalGear';
import { place } from '../geometry/merge';
import type { Vec3 } from '../types';
import { cyl, motor, rbox, ring, skid } from './parts';
import { Buckets, type Shell } from './types';

const AXIS_Y = 0.36;
const BOX = { x: 0.36, w: 0.5, h: 0.6, d: 0.72 } as const;
const MODULE = 0.018;
export const GEARS = { pinion: 10, gear: 20, module: MODULE } as const;
const rp = pitchRadius({ teeth: GEARS.pinion, module: MODULE });
const rg = pitchRadius({ teeth: GEARS.gear, module: MODULE });
const PINION_Z = 0.13;
const GEAR_Z = PINION_Z - rp - rg;

/** Output shaft end (towards the belt), for routes. */
export const DRIVE_PORTS = { shaft: [BOX.x, AXIS_Y, -0.5] as Vec3 };

export function buildConveyorDrive(): Shell {
  const b = new Buckets();
  b.add('body', rbox(BOX.w, BOX.h, BOX.d, [BOX.x, BOX.h / 2 + 0.07, 0], 0.07));
  const m = motor({ r: 0.16, len: 0.36, at: [-0.3, AXIS_Y, PINION_Z] });
  b.add('ivory', ...m.body);
  b.add('sand', skid(1.56, 0.9, 0.07), ...m.trim);
  b.add('dark', ...m.dark, ring(0.07, 0.02, [BOX.x, AXIS_Y, -BOX.d / 2 - 0.04], 'z', 18));
  b.add('metal', cyl(0.045, 0.18, [BOX.x, AXIS_Y, -BOX.d / 2 - 0.07], 'z', 14), cyl(0.06, 0.06, [0.04, AXIS_Y, PINION_Z], 'x', 16));
  // Gears with their axes along x: extruded along z, turned a quarter about y.
  const gear = (teeth: number, twist: number) =>
    place(helicalGearGeometry({ teeth, module: MODULE, faceWidth: 0.12, twist, bore: 0.02 }), { rotation: [0, Math.PI / 2, 0] });
  return {
    parts: b.build(),
    keyed: {
      pinion: { geo: gear(GEARS.pinion, 0.5), mat: 'accent', pivot: [BOX.x, AXIS_Y, PINION_Z], xrayOnly: true },
      gear: { geo: gear(GEARS.gear, -0.25), mat: 'metal', pivot: [BOX.x, AXIS_Y, GEAR_Z], xrayOnly: true },
    },
    puck: [BOX.x, BOX.h + 0.07, 0.18],
    xrayGlass: true,
  };
}
