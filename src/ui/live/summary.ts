/** Plant summary numbers for the Twin page, read straight from one simulator step. Pure. */
import { BUFFERS, OUTPUT, type MaterialEdgeId } from '../../sim/config';
import type { FactoryStep } from '../../sim/factory';
import { MATERIAL_CHAIN, MATERIAL_EDGES } from '../../sim/graph';
import { MACHINE_IDS } from '../../sim/types';

/** The machine at the end of the line: its throughput is the plant's output. */
export const LAST_MACHINE = MATERIAL_CHAIN[MATERIAL_CHAIN.length - 1]!;

export interface BufferFill {
  id: MaterialEdgeId;
  label: string;
  fill: number;
  target: number;
  /** Liquid buffer (mixer tank, product pipe) or a bottle conveyor. */
  liquid: boolean;
}

export interface PlantSummary {
  bottlesPerMin: number;
  nominalBottlesPerMin: number;
  cartonsPerMin: number;
  /** Cartons packed since the view started. */
  cartons: number;
  running: number;
  total: number;
  lineSpeed: number;
  buffers: BufferFill[];
}

/** Cartons a step adds (fractional; the summary floors the running total). */
export function cartonsIn(step: FactoryStep): number {
  const s = step.samples.find((x) => x.machine === LAST_MACHINE);
  return ((s?.throughput ?? 0) * OUTPUT.ratedBottlesPerMinute) / OUTPUT.bottlesPerCarton;
}

export function summarize(step: FactoryStep, cartons: number): PlantSummary {
  const last = step.samples.find((x) => x.machine === LAST_MACHINE);
  const bottlesPerMin = (last?.throughput ?? 0) * OUTPUT.ratedBottlesPerMinute;
  return {
    bottlesPerMin,
    nominalBottlesPerMin: OUTPUT.ratedBottlesPerMinute,
    cartonsPerMin: bottlesPerMin / OUTPUT.bottlesPerCarton,
    cartons: Math.floor(cartons),
    running: step.samples.filter((s) => s.runState === 'running').length,
    total: MACHINE_IDS.length,
    lineSpeed: step.plant.lineSpeed,
    buffers: MATERIAL_EDGES.map((e) => ({
      id: e.id,
      label: BUFFERS[e.id].label,
      fill: step.plant.edges[e.id],
      target: BUFFERS[e.id].target,
      liquid: e.id === 'M1-M2' || e.id === 'M2-M4',
    })),
  };
}
