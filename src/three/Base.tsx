import { useMemo } from 'react';
import { BoxGeometry, CatmullRomCurve3, LineBasicMaterial, TubeGeometry, Vector3 } from 'three';
import { MACHINE_IDS } from '../sim/types';
import { gridGeometry, slabGeometry } from './geometry/slab';
import { mergeParts, place } from './geometry/merge';
import { CABLE_TRAY, MACHINES_LAYOUT, SLAB } from './layout';
import { clay, sharedMaterials } from './materials';
import { CLAY } from './palette';

const TRAY_Y = 0.02;

function trayGeometry() {
  const len = CABLE_TRAY.x1 - CABLE_TRAY.x0;
  const cx = (CABLE_TRAY.x0 + CABLE_TRAY.x1) / 2;
  const z = CABLE_TRAY.z;
  return mergeParts([
    place(new BoxGeometry(len, 0.03, 0.44), { position: [cx, TRAY_Y + 0.015, z] }),
    place(new BoxGeometry(len, 0.17, 0.03), { position: [cx, TRAY_Y + 0.085, z - 0.205] }),
    place(new BoxGeometry(len, 0.17, 0.03), { position: [cx, TRAY_Y + 0.085, z + 0.205] }),
  ]);
}

/** Cables run along the tray and drop to the back of each machine. */
function cableGeometry(offset: number, radius: number) {
  const parts = [];
  const z = CABLE_TRAY.z + offset;
  parts.push(
    place(new TubeGeometry(new CatmullRomCurve3([new Vector3(CABLE_TRAY.x0 + 0.2, 0.09, z), new Vector3(CABLE_TRAY.x1 - 0.2, 0.09, z)]), 8, radius, 8)),
  );
  for (const id of MACHINE_IDS) {
    const m = MACHINES_LAYOUT[id];
    const x = m.pos[0] + offset * 0.6;
    const back = m.pos[1] - m.size[2] / 2 - 0.05;
    const curve = new CatmullRomCurve3([
      new Vector3(x, 0.09, z),
      new Vector3(x, 0.24, CABLE_TRAY.z + 0.32),
      new Vector3(x, 0.05, CABLE_TRAY.z + 0.75),
      new Vector3(x, radius, back - 0.2),
      new Vector3(x, radius, back),
    ]);
    parts.push(place(new TubeGeometry(curve, 24, radius, 8)));
  }
  return mergeParts(parts);
}

export function Base() {
  const geo = useMemo(
    () => ({
      slab: slabGeometry(SLAB.w, SLAB.d, SLAB.h, SLAB.radius),
      grid: gridGeometry(SLAB.w - 1.2, SLAB.d - 1.2, 0.5, 0.003),
      tray: trayGeometry(),
      cableA: cableGeometry(-0.07, 0.032),
      cableB: cableGeometry(0.07, 0.028),
    }),
    [],
  );
  const mats = useMemo(() => {
    const s = sharedMaterials();
    return {
      top: clay(CLAY.slabTop, 0.95),
      side: clay(CLAY.slabSide, 0.93),
      grid: new LineBasicMaterial({ color: CLAY.grid, transparent: true, opacity: 0.55, depthWrite: false }),
      tray: s.sandDeep,
      cableA: s.dark,
      cableB: s.accent,
    };
  }, []);

  return (
    <group>
      <mesh geometry={geo.slab} material={[mats.top, mats.side]} receiveShadow />
      <lineSegments geometry={geo.grid} material={mats.grid} renderOrder={1} />
      <mesh geometry={geo.tray} material={mats.tray} castShadow receiveShadow />
      <mesh geometry={geo.cableA} material={mats.cableA} castShadow />
      <mesh geometry={geo.cableB} material={mats.cableB} castShadow />
    </group>
  );
}
