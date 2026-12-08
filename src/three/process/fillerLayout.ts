/**
 * Rotary filler kinematics. Pure.
 *
 * The carousel turns by `theta` (group rotation about y). A station built at local angle a sits at
 * world angle a - theta (x = cos, z = sin). Bottles enter from the infeed star-wheel at angle PI
 * (upstream, -x), ride round the front (+z, towards the viewer) and leave at the outfeed at angle 0.
 * Fill progress follows the angle, so a stopped carousel leaves bottles part-filled exactly as they
 * were. Stations on the back arc carry no bottle.
 */
import { FILLER } from '../shells/filler';

export const STATIONS = FILLER.stations;
/** Carousel angular speed at full throughput, rad/s. */
export const CAROUSEL_OMEGA = 0.55;
/** The product valve opens over this share of the arc (after centring the bottle) and closes before the outfeed. */
export const FILL_FROM = 0.12;
export const FILL_TO = 0.82;

export interface StationState {
  /** World angle on the carousel, radians in [0, 2PI). */
  angle: number;
  /** Local position relative to the carousel centre. */
  x: number;
  z: number;
  /** A bottle is on this station (front arc, between infeed and outfeed). */
  bottle: boolean;
  /** Progress from infeed (0) to outfeed (1); 0 when there is no bottle. */
  progress: number;
  /** Product fill of the bottle, 0 to 1. */
  fill: number;
  /** The valve is open over this bottle (stream visible while the carousel turns). */
  filling: boolean;
}

const TAU = Math.PI * 2;
const wrap = (a: number) => ((a % TAU) + TAU) % TAU;

export function fillFor(progress: number): number {
  const u = (progress - FILL_FROM) / (FILL_TO - FILL_FROM);
  const c = Math.min(1, Math.max(0, u));
  return c * c * (3 - 2 * c); // smoothstep: slow start, slow finish
}

export function stationStates(theta: number, radius: number = FILLER.bottleR): StationState[] {
  const out: StationState[] = [];
  for (let i = 0; i < STATIONS; i++) {
    const angle = wrap((i / STATIONS) * TAU - theta);
    const bottle = angle > 1e-9 && angle < Math.PI - 1e-9;
    const progress = bottle ? (Math.PI - angle) / Math.PI : 0;
    const fill = bottle ? fillFor(progress) : 0;
    out.push({
      angle,
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      bottle,
      progress,
      fill,
      filling: bottle && progress > FILL_FROM && progress < FILL_TO,
    });
  }
  return out;
}

/** Star-wheel rotation that matches the carousel's surface speed (opposite sense). */
export function starAngle(theta: number, carouselR: number = FILLER.bottleR, starR: number = FILLER.star.r): number {
  return -theta * (carouselR / starR);
}
