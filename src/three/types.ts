import type { MachineId } from '../sim/types';
import type { StatusLevel } from '../ui/components/status';

/** Visual status of a machine in the scene; same levels as the UI badges. 'stopped' = powered down. */
export type SceneStatus = StatusLevel;

export interface MachineVisual {
  status: SceneStatus;
  /** 0 = nominal temperature, 1 = hot. Tints the body cream -> amber -> terracotta. */
  heat: number;
  /** 0 = calm, 1 = strong vibration. Adds a small jitter. */
  vibration: number;
}

export type MachineVisuals = Record<MachineId, MachineVisual>;

export type ViewName = 'overview' | 'top' | MachineId;

export type Vec3 = [number, number, number];
