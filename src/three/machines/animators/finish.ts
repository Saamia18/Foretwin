import { PLANT } from '../../../sim/config';
import { GEARS } from '../../shells/conveyorDrive';
import type { AnimContext } from './index';

/**
 * Capper turret turns with the capper; the heads stroke down once per bottle. Below the slow-down
 * pressure the stroke turns jerky (a held, then snapped, motion) as well as slower.
 */
export function animateCapper({ keyed, spin, plant, mem }: AnimContext): void {
  const g = keyed.turret;
  if (!g) return;
  mem.restY ??= g.position.y;
  g.rotation.y = spin.phase * 1.1;
  const cycle = (spin.phase * 2.2) % 1;
  const lowAir = plant.airPressure < PLANT.air.slowBelow;
  const shaped = lowAir ? (cycle < 0.6 ? 0 : (cycle - 0.6) / 0.4) : cycle;
  const stroke = Math.sin(shaped * Math.PI) * Math.min(1, spin.speed * 3);
  g.position.y = mem.restY - 0.05 * stroke;
}

/** Label roll unwinds and the take-up winds at the labeller's speed. */
export function animateLabeller({ keyed, spin }: AnimContext): void {
  if (keyed.roll) keyed.roll.rotation.y = -spin.phase * 2.5;
  if (keyed.takeup) keyed.takeup.rotation.y = spin.phase * 4;
}

/** Flywheel spins with the compressor; the gauge needle reads the receiver pressure (0 to 10 bar). */
export function animateCompressor({ keyed, spin, plant }: AnimContext): void {
  if (keyed.flywheel) keyed.flywheel.rotation.z = -spin.phase * 9;
  const p = Math.min(10, Math.max(0, plant.airPressure));
  if (keyed.needle) keyed.needle.rotation.z = 2.3 - (p / 10) * 4.6;
}

/** Gearbox internals (X-ray) turn with the conveyor drive. */
export function animateConveyorDrive({ keyed, spin }: AnimContext): void {
  if (keyed.pinion) keyed.pinion.rotation.x = spin.phase * 6;
  if (keyed.gear) keyed.gear.rotation.x = -spin.phase * 6 * (GEARS.pinion / GEARS.gear);
}
