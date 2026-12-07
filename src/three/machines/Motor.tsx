/**
 * M3 Induction motor (0.5 HP class): finned cylindrical body (instanced fins), domed
 * end caps, fan cowl, terminal box, and a rotating shaft with a jaw coupling.
 * Local frame: shaft along +x, slab top at y = 0.
 */
import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeParts, place } from '../geometry/merge';
import { MACHINES_LAYOUT } from '../layout';
import { sharedMaterials } from '../materials';
import type { MachineVisuals } from '../types';
import { GlowRing, SensorPuck } from './SensorPuck';
import { useMachineFx } from './useMachineFx';

export const MOTOR = { R: 0.36, len: 0.95, axisY: 0.52, shaftEnd: 1.06 } as const;
const { R, len, axisY } = MOTOR;
const ALONG_X: [number, number, number] = [0, 0, -Math.PI / 2];
const SPIN_SPEED = 7; // rad per second of sim-visual time

function buildStatic() {
  const sand = mergeParts([
    // Domed drive-end cap and its collar.
    place(new CylinderGeometry(R + 0.03, R + 0.03, 0.09, 40), { position: [len / 2 + 0.03, axisY, 0], rotation: ALONG_X }),
    place(new SphereGeometry(R * 0.92, 32, 16), { position: [len / 2 + 0.07, axisY, 0], scale: [0.28, 1, 1] }),
    // Fan cowl and its dome at the non-drive end.
    place(new CylinderGeometry(R + 0.025, R + 0.025, 0.3, 40), { position: [-len / 2 - 0.15, axisY, 0], rotation: ALONG_X }),
    place(new SphereGeometry(R + 0.02, 32, 16), { position: [-len / 2 - 0.3, axisY, 0], scale: [0.3, 1, 1] }),
    // Terminal box.
    place(new RoundedBoxGeometry(0.3, 0.18, 0.28, 3, 0.04), { position: [0.02, axisY + R + 0.08, 0] }),
    // Feet.
    place(new RoundedBoxGeometry(0.16, 0.16, 0.66, 2, 0.03), { position: [-0.28, 0.13, 0] }),
    place(new RoundedBoxGeometry(0.16, 0.16, 0.66, 2, 0.03), { position: [0.28, 0.13, 0] }),
  ]);
  const accent = mergeParts([
    place(new RoundedBoxGeometry(0.33, 0.045, 0.31, 2, 0.02), { position: [0.02, axisY + R + 0.19, 0] }),
  ]);
  const plate = place(new RoundedBoxGeometry(1.45, 0.06, 0.8, 2, 0.025), { position: [0.08, 0.03, 0] });
  const dark = mergeParts([
    // Cowl grille rings and the cable gland.
    ...[0.06, 0.15, 0.24].map((dx) =>
      place(new TorusGeometry(R + 0.028, 0.012, 6, 40), { position: [-len / 2 - dx, axisY, 0], rotation: [0, Math.PI / 2, 0] }),
    ),
    place(new CylinderGeometry(0.03, 0.03, 0.08, 12), { position: [0.02, axisY + R + 0.08, 0.17], rotation: [Math.PI / 2, 0, 0] }),
  ]);
  const shaft = place(new CylinderGeometry(0.045, 0.045, 0.5, 16), { position: [len / 2 + 0.32, 0, 0], rotation: ALONG_X });
  const coupling = mergeParts([
    place(new CylinderGeometry(0.12, 0.12, 0.1, 24), { position: [MOTOR.shaftEnd - 0.05, 0, 0], rotation: ALONG_X }),
    ...[0, 1, 2].map((k) => {
      const a = (k * Math.PI * 2) / 3;
      return place(new BoxGeometry(0.06, 0.07, 0.07), { position: [MOTOR.shaftEnd + 0.02, Math.cos(a) * 0.08, Math.sin(a) * 0.08], rotation: [a, 0, 0] });
    }),
  ]);
  return { sand, accent, dark, plate, shaft, coupling, body: new CylinderGeometry(R, R, len, 40), fin: new BoxGeometry(len - 0.08, 0.085, 0.032) };
}

/** Fin angles around the body, skipping the sector above the feet. */
const FIN_ANGLES = Array.from({ length: 26 }, (_, i) => (i / 26) * Math.PI * 2).filter((a) => Math.cos(a) > -0.72);

export function Motor({ machines, reduced }: { machines: MutableRefObject<MachineVisuals>; reduced: boolean }) {
  const geo = useMemo(buildStatic, []);
  const fx = useMachineFx('M3', machines, reduced);
  const rotor = useRef<Group>(null);
  const fins = useRef<InstancedMesh>(null);
  const m = sharedMaterials();
  const { pos, size } = MACHINES_LAYOUT.M3;

  useLayoutEffect(() => {
    const mesh = fins.current;
    if (!mesh) return;
    const mat = new Matrix4();
    const q = new Quaternion();
    FIN_ANGLES.forEach((a, i) => {
      // Fin sticks out radially: rotate about the x axis so its height points outwards.
      q.setFromAxisAngle(new Vector3(1, 0, 0), a);
      mat.compose(new Vector3(0, axisY + Math.cos(a) * (R + 0.035), Math.sin(a) * (R + 0.035)), q, new Vector3(1, 1, 1));
      mesh.setMatrixAt(i, mat);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

  useFrame(() => {
    if (rotor.current) rotor.current.rotation.x = fx.spin.current * SPIN_SPEED;
  });

  return (
    <group ref={fx.group} position={[pos[0] - 0.12, 0, pos[1]]}>
      <GlowRing size={Math.max(size[0], size[2]) * 1.45} material={fx.ring} />
      <mesh geometry={geo.body} material={fx.body} position={[0, axisY, 0]} rotation={ALONG_X} castShadow receiveShadow />
      <instancedMesh ref={fins} args={[geo.fin, fx.body, FIN_ANGLES.length]} castShadow />
      <mesh geometry={geo.sand} material={m.sand} castShadow receiveShadow />
      <mesh geometry={geo.accent} material={m.accent} castShadow />
      <mesh geometry={geo.dark} material={m.metal} castShadow />
      <mesh geometry={geo.plate} material={m.sandDeep} receiveShadow />
      <group ref={rotor} position={[0, axisY, 0]}>
        <mesh geometry={geo.shaft} material={m.metal} castShadow />
        <mesh geometry={geo.coupling} material={m.accent} castShadow />
      </group>
      <SensorPuck position={[0.36, axisY + R + 0.06, 0]} led={fx.led} />
    </group>
  );
}
