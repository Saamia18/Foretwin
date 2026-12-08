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

/**
 * Machines the current (legacy 4-machine) diorama draws. Temporary: the scene is rebuilt
 * for the nine-machine bottling plant in the next step, then this becomes MACHINE_IDS.
 */
export const SCENE_IDS = ['M1', 'M2', 'M3', 'M4'] as const satisfies readonly MachineId[];
export type SceneId = (typeof SCENE_IDS)[number];

export type MachineVisuals = Record<SceneId, MachineVisual>;

export type ViewName = 'overview' | 'top' | SceneId;

export type Vec3 = [number, number, number];
