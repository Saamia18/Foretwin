/**
 * Live history the charts draw from: the last 60 samples per machine and series, in ring buffers.
 * Mutated in place by the live loop and never put in React state; charts redraw when the store's
 * `version` changes. A data-link outage writes NaN so the charts show a gap.
 */
import type { FactoryStep } from '../../sim/factory';
import { MACHINE_IDS, type MachineId } from '../../sim/types';
import { Ring } from './ring';

export const HISTORY_SAMPLES = 60;
export const SERIES = ['temp', 'vib', 'press', 'energy', 'throughput'] as const;
export type Series = (typeof SERIES)[number];

export type History = Record<MachineId, Record<Series, Ring>>;

export function createHistory(size = HISTORY_SAMPLES): History {
  const h = {} as History;
  for (const id of MACHINE_IDS) {
    h[id] = Object.fromEntries(SERIES.map((s) => [s, new Ring(size)])) as Record<Series, Ring>;
  }
  return h;
}

export function pushStep(h: History, step: FactoryStep): void {
  for (const s of step.samples) {
    const r = h[s.machine];
    r.temp.push(s.temp);
    r.vib.push(s.vib);
    r.press.push(s.press);
    r.energy.push(s.energy);
    r.throughput.push(s.throughput);
  }
}

/** One missing sample on every series (data link cut). */
export function pushGap(h: History): void {
  for (const id of MACHINE_IDS) for (const s of SERIES) h[id][s].push(NaN);
}

export function clearHistory(h: History): void {
  for (const id of MACHINE_IDS) for (const s of SERIES) h[id][s].clear();
}
