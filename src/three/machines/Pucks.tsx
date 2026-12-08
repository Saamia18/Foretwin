/**
 * Sensor pucks with status LEDs for all nine machines: two instanced meshes (2 draw calls).
 * LED colour follows each machine's status; warning and critical pulse unless reduced motion.
 */
import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, CylinderGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry } from 'three';
import { MACHINES } from '../../sim/config';
import { MACHINE_IDS } from '../../sim/types';
import { sharedMaterials } from '../materials';
import { statusHex } from '../palette';
import { MACHINES_LAYOUT } from '../plantLayout';
import { shellFor } from '../shells';
import type { MachineVisuals, Vec3 } from '../types';
import { isStoppedLook, statusPulse } from './useMachineFx';

const puckGeo = new CylinderGeometry(0.085, 0.095, 0.05, 20);
const ledGeo = new SphereGeometry(0.034, 14, 10);

/** World position of a machine's sensor puck (base of the puck). */
export function puckPosition(id: (typeof MACHINE_IDS)[number]): Vec3 {
  const s = MACHINES_LAYOUT[id];
  const p = shellFor(MACHINES[id].type).puck;
  return [s.pos[0] + p[0], p[1], s.pos[1] + p[2]];
}

export function Pucks({ machines, reduced }: { machines: MutableRefObject<MachineVisuals>; reduced: boolean }) {
  const pucks = useRef<InstancedMesh>(null);
  const leds = useRef<InstancedMesh>(null);
  const ledMat = useMemo(() => new MeshBasicMaterial({ toneMapped: false }), []);
  const tmp = useMemo(() => ({ c: new Color(), dim: new Color('#3a352e') }), []);

  useLayoutEffect(() => {
    const m = new Matrix4();
    MACHINE_IDS.forEach((id, i) => {
      const [x, y, z] = puckPosition(id);
      pucks.current?.setMatrixAt(i, m.makeTranslation(x, y + 0.025, z));
      leds.current?.setMatrixAt(i, m.makeTranslation(x, y + 0.058, z));
    });
    for (const mesh of [pucks.current, leds.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, []);

  useFrame((state) => {
    const mesh = leds.current;
    if (!mesh) return;
    const t = state.clock.elapsedTime;
    MACHINE_IDS.forEach((id, i) => {
      const v = machines.current[id];
      tmp.c.set(statusHex(v.status));
      if (isStoppedLook(v)) tmp.c.lerp(tmp.dim, 0.75);
      else tmp.c.multiplyScalar(1.15 + 0.35 * statusPulse(v, t, reduced));
      mesh.setColorAt(i, tmp.c);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={pucks} args={[puckGeo, sharedMaterials().dark, MACHINE_IDS.length]} castShadow />
      <instancedMesh ref={leds} args={[ledGeo, ledMat, MACHINE_IDS.length]} />
    </>
  );
}
