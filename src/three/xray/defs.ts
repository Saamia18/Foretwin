/**
 * X-ray internals for every machine type: simple low-poly parts that show what is inside, each
 * driven by simulator state only.
 *
 * - spin:  rotation = the machine's damped motion phase x rate (the phase integrates throughput,
 *          so parts turn at the machine's speed, wind down when it stops and stand still when idle).
 * - level: height = a buffer level (the edge into or out of the machine) or a channel reading
 *          relative to its nominal value (fill = reading / nominal / full).
 * - static: never moves.
 * A part lights up in the fault colour while the machine's own fault is one of its `faults`.
 * Indicators mark where the line runs dry (starved) or backs up (blocked).
 * Pure data plus three.js geometry; no React, no GPU.
 */
import type { BufferGeometry } from 'three';
import type { Channel } from '../../sim/config';
import type { FaultType, MachineType, RunState } from '../../sim/types';
import { mergeParts } from '../geometry/merge';
import { CAROUSEL_OMEGA } from '../process/fillerLayout';
import { box, cyl, ring } from '../shells/parts';
import type { Vec3 } from '../types';

export type XrayMat = 'metal' | 'accent' | 'dark' | 'ivory' | 'sandDeep' | 'chilled' | 'product' | 'air';

export type XrayDrive =
  | { kind: 'static' }
  | { kind: 'spin'; axis: 'x' | 'y' | 'z'; rate: number }
  /** Unit-height geometry (base at the pivot) scaled to fill x height. */
  | { kind: 'level'; height: number; source: { edge: 'in' | 'out' } | { channel: Channel; full: number } };

export interface XrayPart {
  key: string;
  /** What it is, in plain words (tests, docs and the README). */
  label: string;
  mat: XrayMat;
  /** Position in the machine's local frame; the geometry is built around it. */
  pivot: Vec3;
  build: () => BufferGeometry;
  drive: XrayDrive;
  faults?: readonly FaultType[];
}

export interface XrayIndicator {
  state: Extract<RunState, 'starved' | 'blocked'>;
  at: Vec3;
}

export interface XrayDef {
  parts: readonly XrayPart[];
  indicators: readonly XrayIndicator[];
}

const spin = (axis: 'x' | 'y' | 'z', rate: number): XrayDrive => ({ kind: 'spin', axis, rate });
const STATIC: XrayDrive = { kind: 'static' };
/** Unit-height upright cylinder with its base at the origin, for levels. */
const column = (r: number, seg = 16) => () => cyl(r, 1, [0, 0.5, 0], 'y', seg);

/** A spoked wheel or impeller about an axis: hub plus n blades. */
function bladed(r: number, n: number, thick: number, axis: 'x' | 'y' | 'z'): BufferGeometry {
  const parts = [cyl(r * 0.28, thick * 1.6, [0, 0, 0], axis, 12)];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const c = Math.cos(a) * r * 0.6;
    const s = Math.sin(a) * r * 0.6;
    if (axis === 'x') parts.push(box(thick, r * 0.14, r * 0.8, [0, s, c], [a, 0, 0]));
    else if (axis === 'y') parts.push(box(r * 0.8, thick, r * 0.14, [c, 0, s], [0, -a, 0]));
    else parts.push(box(r * 0.8, r * 0.14, thick, [c, s, 0], [0, 0, a]));
  }
  return mergeParts(parts);
}

/** n small items on a circle about y (valves, chucks), merged. */
function onCircle(n: number, r: number, item: (p: Vec3) => BufferGeometry): BufferGeometry {
  return mergeParts(Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return item([Math.cos(a) * r, 0, Math.sin(a) * r]);
  }));
}

export const XRAY: Record<MachineType, XrayDef> = {
  mixer: {
    parts: [
      { key: 'rotor', label: 'Agitator motor rotor', mat: 'accent', pivot: [0, 2.5, 0], build: () => cyl(0.12, 0.26, [0, 0, 0], 'y', 16), drive: spin('y', 6), faults: ['overload', 'overheating'] },
      { key: 'gears', label: 'Reduction gear stage', mat: 'metal', pivot: [0, 2.22, 0], build: () => bladed(0.26, 10, 0.05, 'y'), drive: spin('y', 2), faults: ['agitator_unbalance'] },
      { key: 'baffles', label: 'Tank baffles', mat: 'metal', pivot: [0, 1.35, 0], build: () => onCircle(4, 0.64, (p) => box(0.05, 1.3, 0.12, p)), drive: STATIC },
    ],
    indicators: [{ state: 'blocked', at: [0, 0.32, 0.78] }],
  },
  pump: {
    parts: [
      { key: 'impeller', label: 'Impeller', mat: 'accent', pivot: [-0.5, 0.5, 0], build: () => bladed(0.24, 6, 0.05, 'x'), drive: spin('x', 14), faults: ['cavitation', 'pressure_drop'] },
      { key: 'rotor', label: 'Motor rotor and shaft', mat: 'metal', pivot: [0.2, 0.5, 0], build: () => mergeParts([cyl(0.12, 0.42, [0, 0, 0], 'x', 16), cyl(0.03, 0.9, [-0.4, 0, 0], 'x', 8)]), drive: spin('x', 14), faults: ['bearing_wear'] },
      { key: 'filter', label: 'Suction strainer', mat: 'dark', pivot: [-0.86, 0.5, 0], build: () => mergeParts([cyl(0.09, 0.22, [0, 0, 0], 'x', 10), ...[-0.07, 0, 0.07].map((x) => ring(0.095, 0.012, [x, 0, 0], 'x', 12))]), drive: STATIC, faults: ['filter_clog'] },
      { key: 'discharge', label: 'Discharge pressure column', mat: 'product', pivot: [-0.5, 0.78, 0.16], build: column(0.035), drive: { kind: 'level', height: 0.32, source: { channel: 'press', full: 1.4 } } },
    ],
    indicators: [{ state: 'starved', at: [-0.86, 0.78, 0] }, { state: 'blocked', at: [-0.5, 1.08, 0] }],
  },
  chiller: {
    parts: [
      { key: 'compressor', label: 'Refrigerant compressor', mat: 'dark', pivot: [0.6, 0.42, -0.6], build: () => mergeParts([cyl(0.22, 0.5, [0, 0, 0], 'y', 16), box(0.36, 0.04, 0.04, [0, 0.27, 0])]), drive: spin('y', 5), faults: ['overheating'] },
      { key: 'coil', label: 'Refrigerant loop', mat: 'chilled', pivot: [-0.2, 0.3, -0.95], build: () => mergeParts([...[0, 0.16, 0.32, 0.48, 0.64].map((y) => cyl(0.028, 1.5, [0, y, 0], 'x', 8)), cyl(0.028, 0.66, [0.75, 0.32, 0], 'y', 8), cyl(0.028, 0.66, [-0.75, 0.32, 0], 'y', 8)]), drive: STATIC, faults: ['refrigerant_leak'] },
      { key: 'charge', label: 'Refrigerant receiver (discharge pressure)', mat: 'chilled', pivot: [-0.75, 0.2, -0.3], build: column(0.12), drive: { kind: 'level', height: 0.85, source: { channel: 'press', full: 1.3 } }, faults: ['refrigerant_leak'] },
      { key: 'fanMotor', label: 'Condenser fan motor', mat: 'accent', pivot: [-0.5, 1.12, -0.6], build: () => cyl(0.1, 0.2, [0, 0, 0], 'y', 12), drive: spin('y', 8), faults: ['fan_unbalance'] },
    ],
    indicators: [],
  },
  filler: {
    parts: [
      { key: 'valves', label: 'Filling valves', mat: 'metal', pivot: [0, 1.12, 0], build: () => onCircle(16, 0.86, (p) => cyl(0.03, 0.22, p, 'y', 8)), drive: spin('y', CAROUSEL_OMEGA), faults: ['valve_sticking'] },
      { key: 'bearing', label: 'Carousel main bearing', mat: 'accent', pivot: [0, 0.4, 0], build: () => mergeParts([ring(0.42, 0.05, [0, 0, 0], 'y', 28), ...[0, 1, 2, 3, 4, 5].map((i) => box(0.06, 0.06, 0.06, [Math.cos(i) * 0.42, 0, Math.sin(i) * 0.42]))]), drive: spin('y', CAROUSEL_OMEGA), faults: ['bearing_wear', 'bearing_seizure'] },
      { key: 'drive', label: 'Carousel drive pinion', mat: 'dark', pivot: [0.62, 0.4, 0], build: () => bladed(0.12, 8, 0.06, 'y'), drive: spin('y', -CAROUSEL_OMEGA * 3.5), faults: ['bearing_seizure'] },
      { key: 'feed', label: 'Product feed column (bowl and pipe buffer)', mat: 'product', pivot: [0, 0.48, 0], build: column(0.07), drive: { kind: 'level', height: 0.78, source: { edge: 'in' } } },
    ],
    indicators: [{ state: 'starved', at: [0, 1.78, 0] }, { state: 'blocked', at: [1.24, 0.85, 0] }],
  },
  capper: {
    parts: [
      { key: 'chucks', label: 'Capping chucks', mat: 'accent', pivot: [0, 1.28, 0], build: () => onCircle(6, 0.3, (p) => cyl(0.045, 0.12, p, 'y', 10)), drive: spin('y', 1.1), faults: ['chuck_wear'] },
      { key: 'cam', label: 'Head lift cam track', mat: 'dark', pivot: [0, 1.58, 0], build: () => ring(0.3, 0.025, [0, 0, 0], 'y', 28), drive: STATIC, faults: ['capper_jam'] },
      { key: 'motor', label: 'Turret drive motor', mat: 'metal', pivot: [0, 1.5, -0.56], build: () => cyl(0.11, 0.26, [0, 0, 0], 'y', 14), drive: spin('y', 4), faults: ['capper_jam'] },
      { key: 'air', label: 'Air cylinder (supply pressure)', mat: 'air', pivot: [0.25, 0.3, -0.56], build: column(0.06), drive: { kind: 'level', height: 0.9, source: { channel: 'press', full: 1.25 } } },
    ],
    indicators: [{ state: 'starved', at: [-0.72, 0.88, 0] }, { state: 'blocked', at: [0.72, 0.88, 0] }],
  },
  labeller: {
    parts: [
      { key: 'motor', label: 'Drum drive motor', mat: 'accent', pivot: [-0.38, 0.5, -0.56], build: () => cyl(0.12, 0.3, [0, 0, 0], 'z', 14), drive: spin('z', 6), faults: ['bearing_wear'] },
      { key: 'gear', label: 'Drive gear', mat: 'metal', pivot: [0.05, 0.84, -0.56], build: () => bladed(0.15, 12, 0.06, 'y'), drive: spin('y', 2.5), faults: ['bearing_wear'] },
      { key: 'drum', label: 'Vacuum drum', mat: 'dark', pivot: [0.38, 0.5, -0.56], build: () => mergeParts([cyl(0.15, 0.5, [0, 0, 0], 'y', 16), ring(0.15, 0.015, [0, 0.12, 0], 'y', 16)]), drive: spin('y', -2.5) },
      { key: 'glue', label: 'Glue reservoir (glue line pressure)', mat: 'ivory', pivot: [0, 0.1, -0.56], build: column(0.08), drive: { kind: 'level', height: 0.45, source: { channel: 'press', full: 1.3 } } },
    ],
    indicators: [{ state: 'starved', at: [-0.78, 0.88, 0] }, { state: 'blocked', at: [0.78, 0.88, 0] }],
  },
  packer: {
    parts: [
      { key: 'gantry', label: 'Gantry drive motor', mat: 'accent', pivot: [1.15, 1.98, 0], build: () => cyl(0.1, 0.26, [0, 0, 0], 'x', 14), drive: spin('x', 6), faults: ['packer_jam'] },
      { key: 'roller', label: 'Pick-table infeed roller', mat: 'metal', pivot: [-0.72, 0.45, 0], build: () => cyl(0.06, 0.54, [0, 0, 0], 'z', 12), drive: spin('z', -8), faults: ['packer_jam'] },
      { key: 'cylinder', label: 'Pneumatic cylinder (supply pressure)', mat: 'air', pivot: [-1.36, 0.25, -0.95], build: column(0.07), drive: { kind: 'level', height: 1.0, source: { channel: 'press', full: 1.25 } }, faults: ['air_leak'] },
    ],
    indicators: [{ state: 'starved', at: [-1.25, 0.88, 0] }, { state: 'blocked', at: [0.86, 0.62, 0.12] }],
  },
  conveyor: {
    parts: [
      { key: 'rotor', label: 'Drive motor rotor', mat: 'accent', pivot: [-0.3, 0.36, 0], build: () => cyl(0.12, 0.46, [0, 0, 0], 'x', 16), drive: spin('x', 6), faults: ['bearing_wear', 'belt_overload'] },
      { key: 'halo', label: 'Pinion mesh', mat: 'dark', pivot: [0.36, 0.36, 0.13], build: () => ring(0.13, 0.012, [0, 0, 0], 'x', 20), drive: STATIC, faults: ['pinion_pitting'] },
      { key: 'oil', label: 'Gearbox oil (lube-oil pressure)', mat: 'sandDeep', pivot: [0.36, 0.1, 0], build: () => box(0.4, 1, 0.6, [0, 0.5, 0]), drive: { kind: 'level', height: 0.14, source: { channel: 'press', full: 1.3 } } },
    ],
    indicators: [],
  },
  compressor: {
    parts: [
      { key: 'crank', label: 'Crankshaft and piston', mat: 'accent', pivot: [0.3, 1.5, 0.26], build: () => mergeParts([cyl(0.12, 0.06, [0, 0, 0], 'z', 14), box(0.05, 0.24, 0.04, [0, 0.1, 0.05])]), drive: spin('z', -9), faults: ['overheating'] },
      { key: 'motor', label: 'Motor rotor', mat: 'metal', pivot: [-0.35, 1.5, 0.1], build: () => cyl(0.14, 0.4, [0, 0, 0], 'x', 16), drive: spin('x', 9) },
      { key: 'charge', label: 'Air in the receiver (receiver pressure)', mat: 'air', pivot: [0, 0.5, 0], build: column(0.3, 20), drive: { kind: 'level', height: 0.7, source: { channel: 'press', full: 1.2 } }, faults: ['air_leak'] },
    ],
    indicators: [],
  },
};
