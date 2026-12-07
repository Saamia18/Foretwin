/** Places part geometries and merges those that share a material into one draw call. */
import { BufferGeometry, Euler, Float32BufferAttribute, Matrix4, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../types';

export interface Placement {
  position?: Vec3;
  rotation?: Vec3;
  scale?: Vec3;
}

/** Non-indexed copy with exactly position/normal/uv, transformed by the placement. */
export function place(geom: BufferGeometry, p: Placement = {}): BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  const n = g.getAttribute('position').count;
  if (!g.getAttribute('uv')) g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  g.clearGroups();
  g.applyMatrix4(
    new Matrix4().compose(
      new Vector3(...(p.position ?? [0, 0, 0])),
      new Quaternion().setFromEuler(new Euler(...(p.rotation ?? [0, 0, 0]))),
      new Vector3(...(p.scale ?? [1, 1, 1])),
    ),
  );
  return g;
}

/** Merges already-placed parts into one geometry (one draw call). */
export function mergeParts(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('mergeParts: incompatible geometries');
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}
