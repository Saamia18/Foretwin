/**
 * Per-type machine animation, called from Machine.tsx each frame. Each animator moves the shell's
 * keyed parts from the machine's damped motion (speed and phase) and simulator state; it never
 * invents numbers of its own.
 */
import type { Group, MeshStandardMaterial } from 'three';
import type { MachineType } from '../../../sim/types';
import type { Spin } from '../../process/motion';
import type { EdgeVisuals, MachineVisual, PlantVisual } from '../../types';
import { animateFiller } from './filler';
import { animateChiller, animateMixer } from './prep';
import { animateCapper, animateCompressor, animateConveyorDrive, animateLabeller } from './finish';

export interface AnimContext {
  keyed: Record<string, Group | null>;
  v: MachineVisual;
  spin: Spin;
  edges: EdgeVisuals;
  plant: PlantVisual;
  own: { product: MeshStandardMaterial; frost: MeshStandardMaterial; carton: MeshStandardMaterial };
  dt: number;
  t: number;
  reduced: boolean;
  /** Per-machine scratch state that persists between frames. */
  mem: Record<string, number>;
}

export type Animator = (ctx: AnimContext) => void;

export const ANIMATORS: Partial<Record<MachineType, Animator>> = {
  filler: animateFiller,
  mixer: animateMixer,
  chiller: animateChiller,
  capper: animateCapper,
  labeller: animateLabeller,
  compressor: animateCompressor,
  conveyor: animateConveyorDrive,
};
