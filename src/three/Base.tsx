import { useMemo } from 'react';
import { LineBasicMaterial } from 'three';
import { gridGeometry, slabGeometry } from './geometry/slab';
import { SLAB } from './plantLayout';
import { clay } from './materials';
import { CLAY } from './palette';

/** The diorama base: a thick rounded slab with a faint grid (2 draw calls, receives shadows only). */
export function Base() {
  const geo = useMemo(
    () => ({
      slab: slabGeometry(SLAB.w, SLAB.d, SLAB.h, SLAB.radius),
      grid: gridGeometry(SLAB.w - 1.4, SLAB.d - 1.4, 0.5, 0.003),
    }),
    [],
  );
  const mats = useMemo(
    () => ({
      top: clay(CLAY.slabTop, 0.95),
      side: clay(CLAY.slabSide, 0.93),
      grid: new LineBasicMaterial({ color: CLAY.grid, transparent: true, opacity: 0.5, depthWrite: false }),
    }),
    [],
  );
  return (
    <group>
      <mesh geometry={geo.slab} material={[mats.top, mats.side]} receiveShadow />
      <lineSegments geometry={geo.grid} material={mats.grid} renderOrder={1} />
    </group>
  );
}
