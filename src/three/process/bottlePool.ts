/**
 * Shared instanced bottle pools: glass, product inside (fill scales its height), cap and label.
 * Every bottle in the scene (on the belt, in the filler, capper, labeller and packer) goes through
 * one pool, so all bottles cost four draw calls. Emitters call add() between begin() and end().
 */
import { CylinderGeometry, LatheGeometry, Matrix4, Quaternion, Vector2, Vector3, type InstancedMesh } from 'three';
import { BOTTLE_R } from '../queueLayout';
import { BOTTLE_H } from '../shells/capper';

export const LIQUID_H = BOTTLE_H * 0.6;
const LIQUID_Y = 0.012;

export interface BottleLook {
  /** Product fill, 0 (empty) to 1 (full). */
  fill: number;
  cap: boolean;
  /** Label, 0 (none) to 1 (fully wrapped). */
  label: number;
  /** Spin about the bottle axis, radians. */
  spin?: number;
}

export function bottleGeometries() {
  const r = BOTTLE_R;
  const h = BOTTLE_H;
  const profile = [
    [0, 0], [r * 0.85, 0], [r, 0.02], [r, h * 0.58], [r * 0.9, h * 0.66], [r * 0.48, h * 0.8], [r * 0.4, h * 0.94], [r * 0.46, h * 0.96], [r * 0.42, h],
  ].map(([x, y]) => new Vector2(x, y));
  return {
    glass: new LatheGeometry(profile, 16),
    // Base at y = 0 so a y-scale is the fill level.
    liquid: new CylinderGeometry(r * 0.86, r * 0.86, LIQUID_H, 12).translate(0, LIQUID_H / 2, 0),
    cap: new CylinderGeometry(r * 0.5, r * 0.5, 0.045, 12).translate(0, h + 0.012, 0),
    label: new CylinderGeometry(r + 0.003, r + 0.003, h * 0.3, 16, 1, true).translate(0, h * 0.36, 0),
  };
}

export type PoolMeshes = Record<'glass' | 'liquid' | 'cap' | 'label', InstancedMesh | null>;

export class BottlePool {
  private n = { glass: 0, liquid: 0, cap: 0, label: 0 };
  private m = new Matrix4();
  private q = new Quaternion();
  private p = new Vector3();
  private s = new Vector3();
  private axis = new Vector3(0, 1, 0);
  constructor(private meshes: PoolMeshes, readonly max: number) {}

  begin() {
    this.n = { glass: 0, liquid: 0, cap: 0, label: 0 };
  }

  get count() {
    return this.n.glass;
  }

  private put(k: keyof PoolMeshes, y: number, x: number, z: number, sy = 1, sxz = 1) {
    const mesh = this.meshes[k];
    if (!mesh || this.n[k] >= this.max) return;
    this.p.set(x, y, z);
    this.s.set(sxz, sy, sxz);
    this.m.compose(this.p, this.q, this.s);
    mesh.setMatrixAt(this.n[k]++, this.m);
  }

  add(x: number, y: number, z: number, look: BottleLook) {
    if (this.n.glass >= this.max) return;
    this.q.setFromAxisAngle(this.axis, look.spin ?? 0);
    this.put('glass', y, x, z);
    const fill = Math.min(1, Math.max(0, look.fill));
    if (fill > 0.01) this.put('liquid', y + LIQUID_Y, x, z, fill);
    if (look.cap) this.put('cap', y, x, z);
    if (look.label > 0.01) this.put('label', y + BOTTLE_H * 0.36 * (1 - Math.min(1, look.label)), x, z, Math.min(1, look.label));
  }

  end() {
    for (const k of Object.keys(this.meshes) as Array<keyof PoolMeshes>) {
      const mesh = this.meshes[k];
      if (!mesh) continue;
      mesh.count = this.n[k];
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
