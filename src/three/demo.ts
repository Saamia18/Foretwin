/** Placeholder visuals until the simulator is wired in. Pure data, no three.js import. */
import type { MachineVisuals } from './types';

const CALM: MachineVisuals = {
  M1: { status: 'normal', heat: 0.18, vibration: 0.1 },
  M2: { status: 'normal', heat: 0.12, vibration: 0.1 },
  M3: { status: 'normal', heat: 0.2, vibration: 0.1 },
  M4: { status: 'normal', heat: 0.16, vibration: 0.1 },
};

/** "#/?demo=states" shows one machine in each non-normal status, for visual review. */
const STATES: MachineVisuals = {
  M1: { status: 'watch', heat: 0.4, vibration: 0.35 },
  M2: { status: 'stopped', heat: 0.05, vibration: 0 },
  M3: { status: 'warning', heat: 0.65, vibration: 0.6 },
  M4: { status: 'critical', heat: 0.95, vibration: 0.9 },
};

export function demoVisuals(mode: string | null): MachineVisuals {
  return mode === 'states' ? STATES : CALM;
}
