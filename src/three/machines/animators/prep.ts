import { Color } from 'three';
import { productWarmth } from '../../process/prepEmitter';
import { windSpeed } from '../../process/motion';
import { CLAY, PROCESS } from '../../palette';
import type { AnimContext } from './index';

/** Agitator: keeps turning while the mixer is powered (running, or idling starved or blocked with a full tank). */
export function animateMixer({ keyed, v, dt, reduced, mem }: AnimContext): void {
  const powered = v.runState === 'running' || v.runState === 'blocked' || v.runState === 'starved';
  mem.speed = windSpeed(mem.speed ?? 0, powered ? 1 : 0, dt, reduced);
  mem.phase = (mem.phase ?? 0) + mem.speed * dt * 2.4;
  if (keyed.agitator) keyed.agitator.rotation.y = mem.phase;
}

const FROST = new Color(PROCESS.frost);
const THAWED = new Color(CLAY.metal);
const tmp = new Color();

/** Condenser fan spins with the chiller's damped motion; the exchanger frost fades as it fails and the product warms. */
export function animateChiller({ keyed, spin, own, plant, v }: AnimContext): void {
  if (keyed.fan) keyed.fan.rotation.y = spin.phase * 7;
  const running = v.runState === 'running' ? 1 : 0;
  const frost = running * Math.min(1, spin.speed / 0.6) * (1 - productWarmth(plant.productTemp));
  own.frost.color.copy(tmp.copy(THAWED).lerp(FROST, frost));
}
