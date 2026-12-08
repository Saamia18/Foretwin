/** What a machine shell builder returns. Pure data plus three.js geometry; no React, no GPU. */
import type { BufferGeometry } from 'three';
import { mergeParts } from '../geometry/merge';
import type { Vec3 } from '../types';

/**
 * Material keys. `body` is the machine's own status/heat-tinted material. `product`,
 * `frost` and `carton` get a material instance per machine so they can be tinted later.
 */
export type MatKey =
  | 'body' | 'ivory' | 'sand' | 'sandDeep' | 'accent' | 'dark' | 'metal'
  | 'glass' | 'product' | 'chilled' | 'carton' | 'frost' | 'label';

/** A separate mesh (not merged) so the next step can move, scale or tint it without rebuilding. */
export interface KeyedPart {
  geo: BufferGeometry;
  mat: MatKey;
  /** Group position in the machine's local frame; the geometry is built around this pivot. */
  pivot: Vec3;
  castShadow?: boolean;
  /** Only drawn while X-ray is on (gearbox internals). */
  xrayOnly?: boolean;
}

export interface Shell {
  /** Static geometry merged per material: one mesh each. */
  parts: Partial<Record<MatKey, BufferGeometry>>;
  /** Moving or animatable parts, one mesh each. */
  keyed: Record<string, KeyedPart>;
  /** Sensor puck position (local). */
  puck: Vec3;
  /** Liquid that follows a buffer level: keyed part (unit height, base at pivot), full height, and the feeding edge. */
  level?: { key: string; height: number; edge: 'in' | 'out' };
  /** X-ray turns the body into glass (mixer tank, gearbox casing). */
  xrayGlass?: boolean;
  /** Filling stations (filler) or capping heads (capper), for tests and the next step. */
  stations?: number;
}

/** Collects placed geometries per material and merges each bucket into one geometry. */
export class Buckets {
  private b: Partial<Record<MatKey, BufferGeometry[]>> = {};
  add(key: MatKey, ...geos: BufferGeometry[]): this {
    (this.b[key] ??= []).push(...geos);
    return this;
  }
  build(): Partial<Record<MatKey, BufferGeometry>> {
    const out: Partial<Record<MatKey, BufferGeometry>> = {};
    for (const [k, list] of Object.entries(this.b) as Array<[MatKey, BufferGeometry[]]>) if (list.length) out[k] = mergeParts(list);
    return out;
  }
}

/** Meshes the shell draws (static groups plus keyed parts). The cap is 7 per machine. */
export function meshCount(s: Shell): number {
  return Object.keys(s.parts).length + Object.keys(s.keyed).length;
}

export const MAX_MESHES_PER_MACHINE = 7;
