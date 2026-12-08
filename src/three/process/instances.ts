/** Writes instances into one InstancedMesh per frame: begin(), add(...), end(). */
import { Color, Euler, Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';

export class InstanceWriter {
  private n = 0;
  private m = new Matrix4();
  private q = new Quaternion();
  private e = new Euler();
  private p = new Vector3();
  private s = new Vector3();
  private c = new Color();
  constructor(private mesh: InstancedMesh | null, readonly max: number) {}

  begin() {
    this.n = 0;
  }

  get count() {
    return this.n;
  }

  /** Position, scale and an optional Euler rotation or quaternion; optional per-instance colour. */
  add(x: number, y: number, z: number, scale: number | [number, number, number] = 1, rot?: [number, number, number] | Quaternion, color?: string | Color) {
    const mesh = this.mesh;
    if (!mesh || this.n >= this.max) return;
    this.p.set(x, y, z);
    if (typeof scale === 'number') this.s.setScalar(scale);
    else this.s.set(scale[0], scale[1], scale[2]);
    if (rot instanceof Quaternion) this.q.copy(rot);
    else if (rot) this.q.setFromEuler(this.e.set(rot[0], rot[1], rot[2]));
    else this.q.identity();
    this.m.compose(this.p, this.q, this.s);
    mesh.setMatrixAt(this.n, this.m);
    if (color !== undefined) mesh.setColorAt(this.n, typeof color === 'string' ? this.c.set(color) : color);
    this.n++;
  }

  end() {
    const mesh = this.mesh;
    if (!mesh) return;
    mesh.count = this.n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
