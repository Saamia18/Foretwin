/**
 * M2 Centrifugal slurry pump: end-suction pump with a spiral volute casing, close-coupled
 * to its motor through an open lantern, with suction (axial) and discharge (tangential) pipes.
 * Local frame: shaft along +x, the volute faces +x.
 */
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, Group, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeParts, place } from '../geometry/merge';
import { nozzleCenter, voluteGeometry } from '../geometry/volute';
import { MACHINES_LAYOUT } from '../layout';
import { sharedMaterials } from '../materials';
import type { MachineVisuals } from '../types';
import { GlowRing, SensorPuck } from './SensorPuck';
import { useMachineFx } from './useMachineFx';

const AXIS_Y = 0.48;
const VOLUTE = { r0: 0.27, r1: 0.4, nozzleTop: 0.5, depth: 0.34, bevel: 0.06 };
const VOLUTE_X = 0.24;
const ALONG_X: [number, number, number] = [0, 0, -Math.PI / 2];
const PIPE_R = 0.075;

/** The volute is built in its own (u, v) plane; rotating by +90 deg about y maps u -> -z and its depth -> +x. */
const [NU, NV] = nozzleCenter(VOLUTE);
const NOZZLE = new Vector3(VOLUTE_X, AXIS_Y + NV, -NU);

function tube(points: Array<[number, number, number]>, segments = 40) {
  return new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'catmullrom', 0.1), segments, PIPE_R, 12);
}

function buildStatic() {
  const suctionStart = VOLUTE_X + VOLUTE.depth / 2;
  const suction: Array<[number, number, number]> = [
    [suctionStart, AXIS_Y, 0], [0.6, AXIS_Y, 0], [0.76, AXIS_Y - 0.04, 0], [0.84, AXIS_Y - 0.18, 0], [0.86, 0.02, 0],
  ];
  const discharge: Array<[number, number, number]> = [
    [NOZZLE.x, NOZZLE.y, NOZZLE.z], [NOZZLE.x, NOZZLE.y + 0.12, NOZZLE.z], [NOZZLE.x, NOZZLE.y + 0.22, NOZZLE.z - 0.06],
    [NOZZLE.x, NOZZLE.y + 0.24, NOZZLE.z - 0.2], [NOZZLE.x, NOZZLE.y + 0.24, -0.62],
  ];
  const sand = mergeParts([
    // Motor body, fan cowl dome and feet.
    place(new CylinderGeometry(0.27, 0.27, 0.62, 32), { position: [-0.52, AXIS_Y, 0], rotation: ALONG_X }),
    place(new SphereGeometry(0.26, 24, 12), { position: [-0.83, AXIS_Y, 0], scale: [0.35, 1, 1] }),
    place(new RoundedBoxGeometry(0.14, 0.2, 0.5, 2, 0.03), { position: [-0.7, 0.14, 0] }),
    place(new RoundedBoxGeometry(0.14, 0.2, 0.5, 2, 0.03), { position: [-0.34, 0.14, 0] }),
    // Motor flange and pump-side flange of the lantern.
    place(new CylinderGeometry(0.22, 0.22, 0.05, 28), { position: [-0.19, AXIS_Y, 0], rotation: ALONG_X }),
    place(new CylinderGeometry(0.19, 0.19, 0.05, 28), { position: [0.04, AXIS_Y, 0], rotation: ALONG_X }),
    // Pump foot under the volute.
    place(new RoundedBoxGeometry(0.22, 0.12, 0.42, 2, 0.03), { position: [VOLUTE_X, 0.1, 0] }),
  ]);
  const sandDeep = place(new RoundedBoxGeometry(1.9, 0.06, 0.95, 2, 0.025), { position: [-0.05, 0.03, 0] });
  const metal = mergeParts([
    place(tube(suction)),
    place(tube(discharge)),
    // Lantern struts.
    ...[0, 1, 2, 3].map((k) => {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      return place(new BoxGeometry(0.2, 0.035, 0.035), { position: [-0.075, AXIS_Y + Math.cos(a) * 0.16, Math.sin(a) * 0.16] });
    }),
    ...[-0.36, -0.52, -0.68].map((x) => place(new TorusGeometry(0.272, 0.012, 6, 32), { position: [x, AXIS_Y, 0], rotation: [0, Math.PI / 2, 0] })),
  ]);
  const accent = mergeParts([
    place(new TorusGeometry(PIPE_R + 0.02, 0.025, 8, 24), { position: [suctionStart + 0.02, AXIS_Y, 0], rotation: [0, Math.PI / 2, 0] }),
    place(new TorusGeometry(PIPE_R + 0.02, 0.025, 8, 24), { position: [0.86, 0.04, 0], rotation: [Math.PI / 2, 0, 0] }),
    place(new TorusGeometry(PIPE_R + 0.02, 0.025, 8, 24), { position: [NOZZLE.x, NOZZLE.y + 0.02, NOZZLE.z], rotation: [Math.PI / 2, 0, 0] }),
    place(new CylinderGeometry(PIPE_R + 0.035, PIPE_R + 0.035, 0.04, 20), { position: [NOZZLE.x, NOZZLE.y + 0.24, -0.62], rotation: [Math.PI / 2, 0, 0] }),
  ]);
  const volute = place(voluteGeometry(VOLUTE), { position: [VOLUTE_X, AXIS_Y, 0], rotation: [0, Math.PI / 2, 0] });
  const coupling = mergeParts([
    place(new CylinderGeometry(0.035, 0.035, 0.2, 12), { rotation: ALONG_X }),
    place(new CylinderGeometry(0.08, 0.08, 0.06, 18), { rotation: ALONG_X }),
    place(new BoxGeometry(0.05, 0.05, 0.2)),
  ]);
  return { sand, sandDeep, metal, accent, volute, coupling };
}

export function Pump({ machines, reduced }: { machines: MutableRefObject<MachineVisuals>; reduced: boolean }) {
  const geo = useMemo(buildStatic, []);
  const fx = useMachineFx('M2', machines, reduced);
  const rotor = useRef<Group>(null);
  const m = sharedMaterials();
  const { pos, size } = MACHINES_LAYOUT.M2;

  useFrame(() => {
    if (rotor.current) rotor.current.rotation.x = fx.spin.current * 6;
  });

  return (
    <group ref={fx.group} position={[pos[0], 0, pos[1]]}>
      <GlowRing size={Math.max(size[0], size[2]) * 1.35} material={fx.ring} />
      <mesh geometry={geo.volute} material={fx.body} castShadow receiveShadow />
      <mesh geometry={geo.sand} material={m.sand} castShadow receiveShadow />
      <mesh geometry={geo.sandDeep} material={m.sandDeep} receiveShadow />
      <mesh geometry={geo.metal} material={m.metal} castShadow />
      <mesh geometry={geo.accent} material={m.accent} castShadow />
      <group ref={rotor} position={[-0.075, AXIS_Y, 0]}>
        <mesh geometry={geo.coupling} material={m.accent} />
      </group>
      <SensorPuck position={[-0.52, AXIS_Y + 0.3, 0]} led={fx.led} />
    </group>
  );
}
