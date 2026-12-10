import type { Channel } from '../sim/config';
import type { EdgeId } from '../sim/graph';
import type { MachineId, RunState, Zone } from '../sim/types';
import type { StatusLevel } from '../ui/components/status';

/** Visual status of a machine in the scene; same levels as the UI badges. 'stopped' = powered down. */
export type SceneStatus = StatusLevel;

/** Everything the scene needs about one machine. Read from a ref every frame; never rebuilds geometry. */
export interface MachineVisual {
  /** Alert status (badge, LED, glow ring). */
  status: SceneStatus;
  /** Simulator run state: running, starved, blocked, tripped or failed. */
  runState: RunState;
  /** Simulator throughput, 0 to 1 (drives machine speeds). */
  throughput: number;
  /** 0 = nominal temperature, 1 = hot. Tints the body cream -> amber -> terracotta. */
  heat: number;
  /** 0 = calm, 1 = strong vibration. Adds a small jitter. */
  vibration: number;
  /** The machine's own active fault type from the simulator ('' if none); drives fault-specific visuals such as cavitation bubbles or leak puffs. */
  ownFault?: string;
  /** Each channel's reading divided by its nominal value (1 = nominal; NaN while a sensor drops out). Drives X-ray levels. */
  ratio?: Partial<Record<Channel, number>>;
}

export type MachineVisuals = Record<MachineId, MachineVisual>;

export interface EdgeVisual {
  /** Simulator edge fill, 0 to 1 (buffer level, supply level or belt speed). */
  fill: number;
}

export type EdgeVisuals = Record<EdgeId, EdgeVisual>;

/** Plant-wide simulator values the process visuals read. */
export interface PlantVisual {
  t: number;
  /** Product temperature at the filler, C. */
  productTemp: number;
  /** Compressed-air receiver pressure, bar. */
  airPressure: number;
  lineSpeed: number;
}

/** Camera presets: whole plant, top-down, one zone, or one machine. */
export type ZoneView = 'prep' | 'line' | 'utilities';
export type ViewName = 'overview' | 'top' | ZoneView | MachineId;

export const ZONE_VIEWS: Record<ZoneView, { zone: Zone; label: string }> = {
  prep: { zone: 'preparation', label: 'Preparation' },
  line: { zone: 'line', label: 'Line' },
  utilities: { zone: 'utilities', label: 'Utilities' },
};

export type Vec3 = [number, number, number];
