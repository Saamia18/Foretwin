/**
 * M1 Air compressor: horizontal capsule receiver tank on saddles, a small motor and
 * compressor head on top joined by a belt to a flywheel, and a round pressure gauge.
 */
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, Group, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { dampFactor } from '../fly';
import { mergeParts, place } from '../geometry/merge';
import { MACHINES_LAYOUT } from '../layout';
import { sharedMaterials } from '../materials';
import type { MachineVisuals } from '../types';
import { GlowRing, SensorPuck } from './SensorPuck';
import { useMachineFx } from './useMachineFx';

const TANK_Y = 0.74;
const TOP = 1.32; // motor / head axis height
const FRONT = 0.2; // pulley plane (z)
const GAUGE: [number, number, number] = [0.66, 1.4, 0.18];
const ALONG_X: [number, number, number] = [0, 0, -Math.PI / 2];
const ALONG_Z: [number, number, number] = [Math.PI / 2, 0, 0];

function buildStatic() {
  const sand = mergeParts([
    place(new RoundedBoxGeometry(0.18, 0.32, 0.72, 2, 0.04), { position: [-0.5, 0.2, 0] }),
    place(new RoundedBoxGeometry(0.18, 0.32, 0.72, 2, 0.04), { position: [0.5, 0.2, 0] }),
    // Motor (axis along z) with domed back, and compressor head.
    place(new CylinderGeometry(0.17, 0.17, 0.42, 28), { position: [-0.32, TOP, -0.04], rotation: ALONG_Z }),
    place(new SphereGeometry(0.16, 20, 12), { position: [-0.32, TOP, -0.25], scale: [1, 1, 0.45] }),
    place(new CylinderGeometry(0.13, 0.15, 0.3, 24), { position: [0.26, TOP - 0.02, -0.06] }),
    // Gauge case and stem.
    place(new CylinderGeometry(0.135, 0.135, 0.06, 32), { position: GAUGE, rotation: ALONG_Z }),
    place(new CylinderGeometry(0.025, 0.025, 0.3, 10), { position: [GAUGE[0], 1.2, GAUGE[2] - 0.02] }),
  ]);
  const sandDeep = mergeParts([
    place(new RoundedBoxGeometry(2.0, 0.06, 1.0, 2, 0.025), { position: [0, 0.03, 0] }),
    place(new RoundedBoxGeometry(0.95, 0.07, 0.42, 2, 0.03), { position: [-0.02, TANK_Y + 0.41, -0.06] }),
  ]);
  const metal = mergeParts([
    place(new TorusGeometry(0.405, 0.016, 8, 40), { position: [-0.36, TANK_Y, 0], rotation: [0, Math.PI / 2, 0] }),
    place(new TorusGeometry(0.405, 0.016, 8, 40), { position: [0.36, TANK_Y, 0], rotation: [0, Math.PI / 2, 0] }),
    ...[0.04, 0.1, 0.16].map((dy) => place(new TorusGeometry(0.15, 0.018, 6, 24), { position: [0.26, TOP + dy - 0.06, -0.06], rotation: [Math.PI / 2, 0, 0] })),
  ]);
  // Drive belt: a closed loop around the motor pulley and the flywheel.
  const belt = new TubeGeometry(
    new CatmullRomCurve3(
      [[-0.32, TOP + 0.08], [0.0, TOP + 0.19], [0.26, TOP + 0.23], [0.5, TOP], [0.26, TOP - 0.23], [0.0, TOP - 0.19], [-0.32, TOP - 0.08], [-0.41, TOP]].map(
        ([x, y]) => new Vector3(x, y, FRONT + 0.02),
      ),
      true,
      'catmullrom',
      0.3,
    ),
    48,
    0.016,
    6,
    true,
  );
  const dark = mergeParts([
    place(belt),
    place(new TorusGeometry(0.135, 0.014, 8, 32), { position: [GAUGE[0], GAUGE[1], GAUGE[2] + 0.032] }),
    ...Array.from({ length: 9 }, (_, i) => {
      const a = ((225 - i * 33.75) * Math.PI) / 180;
      return place(new BoxGeometry(0.022, 0.006, 0.004), {
        position: [GAUGE[0] + Math.cos(a) * 0.088, GAUGE[1] + Math.sin(a) * 0.088, GAUGE[2] + 0.034],
        rotation: [0, 0, a],
      });
    }),
  ]);
  const face = place(new CircleGeometry(0.112, 32), { position: [GAUGE[0], GAUGE[1], GAUGE[2] + 0.031] });
  const flywheel = mergeParts([
    place(new TorusGeometry(0.2, 0.035, 10, 36)),
    place(new CylinderGeometry(0.045, 0.045, 0.07, 16), { rotation: ALONG_Z }),
    ...[0, 1, 2].map((k) => place(new BoxGeometry(0.36, 0.035, 0.03), { rotation: [0, 0, (k * Math.PI) / 3] })),
  ]);
  const pulley = mergeParts([
    place(new CylinderGeometry(0.075, 0.075, 0.05, 20), { rotation: ALONG_Z }),
    place(new BoxGeometry(0.12, 0.02, 0.055)),
  ]);
  const needle = place(new BoxGeometry(0.095, 0.012, 0.006), { position: [0.035, 0, 0] });
  const tank = place(new CapsuleGeometry(0.4, 1.15, 10, 32), { position: [0, TANK_Y, 0], rotation: ALONG_X });
  return { sand, sandDeep, metal, dark, face, flywheel, pulley, needle, tank };
}

/** Gauge needle angle (radians from +x) for a 0..1 reading; the dial spans 225 deg to -45 deg. */
export function gaugeAngle(value: number): number {
  return ((225 - 270 * Math.min(1, Math.max(0, value))) * Math.PI) / 180;
}

export function Compressor({ machines, reduced }: { machines: MutableRefObject<MachineVisuals>; reduced: boolean }) {
  const geo = useMemo(buildStatic, []);
  const fx = useMachineFx('M1', machines, reduced);
  const fly = useRef<Group>(null);
  const pul = useRef<Group>(null);
  const needle = useRef<Group>(null);
  const reading = useRef(0.62);
  const m = sharedMaterials();
  const { pos, size } = MACHINES_LAYOUT.M1;

  useFrame((state, dt) => {
    const a = fx.spin.current;
    if (fly.current) fly.current.rotation.z = -a * 2.2;
    if (pul.current) pul.current.rotation.z = -a * 6;
    // Needle rests near the nominal reading with a tiny flutter; drops to zero when stopped.
    const stopped = machines.current.M1.status === 'stopped';
    const goal = stopped ? 0 : 0.62 + (reduced ? 0 : 0.012 * Math.sin(state.clock.elapsedTime * 2.3));
    reading.current += (goal - reading.current) * (reduced ? 1 : dampFactor(3, Math.min(dt, 0.1)));
    if (needle.current) needle.current.rotation.z = gaugeAngle(reading.current);
  });

  return (
    <group ref={fx.group} position={[pos[0], 0, pos[1]]}>
      <GlowRing size={Math.max(size[0], size[2]) * 1.35} material={fx.ring} />
      <mesh geometry={geo.tank} material={fx.body} castShadow receiveShadow />
      <mesh geometry={geo.sand} material={m.sand} castShadow receiveShadow />
      <mesh geometry={geo.sandDeep} material={m.sandDeep} castShadow receiveShadow />
      <mesh geometry={geo.metal} material={m.metal} castShadow />
      <mesh geometry={geo.dark} material={m.dark} castShadow />
      <mesh geometry={geo.face} material={m.ivory} />
      <group ref={fly} position={[0.26, TOP, FRONT]}>
        <mesh geometry={geo.flywheel} material={m.accent} castShadow />
      </group>
      <group ref={pul} position={[-0.32, TOP, FRONT]}>
        <mesh geometry={geo.pulley} material={m.metal} castShadow />
      </group>
      <group ref={needle} position={[GAUGE[0], GAUGE[1], GAUGE[2] + 0.036]}>
        <mesh geometry={geo.needle} material={m.accent} />
      </group>
      <SensorPuck position={[-0.02, TANK_Y + 0.47, 0.22]} led={fx.led} />
    </group>
  );
}
