import { carouselAngle } from '../../process/fillerEmitter';
import { starAngle } from '../../process/fillerLayout';
import type { AnimContext } from './index';

/** Carousel and both star-wheels turn together from the filler's damped motion. */
export function animateFiller({ keyed, spin }: AnimContext): void {
  const theta = carouselAngle(spin.phase);
  if (keyed.carousel) keyed.carousel.rotation.y = theta;
  const a = starAngle(theta);
  // Both star-wheels mesh with the carousel, so both turn against it.
  if (keyed.starIn) keyed.starIn.rotation.y = a;
  if (keyed.starOut) keyed.starOut.rotation.y = a;
}
