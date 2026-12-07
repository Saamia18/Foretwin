/**
 * M4 Helical gearbox: single-stage reducer in a rounded casing. The input shaft lines up
 * with the motor; the output shaft leaves the far side. X-ray makes the casing translucent
 * and shows the two meshing helical gears and the bearing sensor pucks.
 */
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CylinderGeometry, Group, MeshStandardMaterial, SphereGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { helicalGearGeometry, meshPhases, pitchRadius } from '../geometry/helicalGear';
import { mergeParts, place } from '../geometry/merge';
import { MACHINES_LAYOUT } from '../layout';
import { sharedMaterials } from '../materials';
import { useSceneStore } from '../sceneStore';
import type { MachineVisuals } from '../types';
import { MOTOR } from './Motor';
import { GlowRing, SensorPuck } from './SensorPuck';
import { useMachineFx } from './useMachineFx';

const AXIS_Y = MOTOR.axisY;
const MOD = 0.018;
const PINION = { teeth: 20, module: MOD, faceWidth: 0.22, twist: 0.43, bore: 0.035 };
const GEAR = { teeth: 36, module: MOD, faceWidth: 0.22, twist: -0.24, bore: 0.045 };
const CENTRE = pitchRadius(PINION) + pitchRadius(GEAR);
const PHASE = meshPhases(GEAR.teeth);
const RATIO = PINION.teeth / GEAR.teeth;
const ALONG_X: [number, number, number] = [0, 0, -Math.PI / 2];

/** Input shaft local z: lines up with the motor shaft (same world z as M3). */
const IN_Z = MACHINES_LAYOUT.M3.pos[1] - MACHINES_LAYOUT.M4.pos[1];
const OUT_Z = IN_Z - CENTRE;
/** Local x of the motor's coupling face (world -> gearbox local). */
const MOTOR_COUPLING_X = MACHINES_LAYOUT.M3.pos[0] - 0.12 + MOTOR.shaftEnd + 0.06 - MACHINES_LAYOUT.M4.pos[0];
const HALF_W = 0.4;

function buildStatic() {
  const casing = new RoundedBoxGeometry(HALF_W * 2, 0.9, 1.14, 4, 0.16);
  const sand = mergeParts([
    ...[[-1, IN_Z], [1, IN_Z], [1, OUT_Z], [-1, OUT_Z]].map(([s, z]) =>
      place(new CylinderGeometry(0.14, 0.14, 0.07, 28), { position: [s! * (HALF_W + 0.02), AXIS_Y, z!], rotation: ALONG_X }),
    ),
  ]);
  const sandDeep = mergeParts([
    place(new RoundedBoxGeometry(1.05, 0.07, 1.3, 2, 0.03), { position: [0, 0.035, (IN_Z + OUT_Z) / 2] }),
  ]);
  const accent = mergeParts([
    place(new RoundedBoxGeometry(0.42, 0.04, 0.42, 2, 0.02), { position: [0, 1.03, (IN_Z + OUT_Z) / 2] }),
    place(new CylinderGeometry(0.03, 0.03, 0.08, 10), { position: [0.12, 1.08, OUT_Z + 0.1] }),
    place(new SphereGeometry(0.045, 12, 8), { position: [0.12, 1.13, OUT_Z + 0.1] }),
  ]);
  const inShaftLen = -HALF_W - MOTOR_COUPLING_X;
  const inRotor = mergeParts([
    place(new CylinderGeometry(0.045, 0.045, inShaftLen + 0.1, 16), { position: [MOTOR_COUPLING_X + inShaftLen / 2, 0, 0], rotation: ALONG_X }),
  ]);
  const inCoupling = mergeParts([
    place(new CylinderGeometry(0.12, 0.12, 0.1, 24), { position: [MOTOR_COUPLING_X + 0.07, 0, 0], rotation: ALONG_X }),
    ...[0, 1, 2].map((k) => {
      const a = (k * Math.PI * 2) / 3 + Math.PI / 3;
      return place(new BoxGeometry(0.06, 0.07, 0.07), { position: [MOTOR_COUPLING_X + 0.0, Math.cos(a) * 0.08, Math.sin(a) * 0.08], rotation: [a, 0, 0] });
    }),
  ]);
  const outRotor = mergeParts([
    place(new CylinderGeometry(0.06, 0.06, 0.42, 16), { position: [HALF_W + 0.2, 0, 0], rotation: ALONG_X }),
    place(new BoxGeometry(0.2, 0.025, 0.03), { position: [HALF_W + 0.26, 0.06, 0] }),
  ]);
  const outFlange = place(new CylinderGeometry(0.15, 0.15, 0.06, 28), { position: [HALF_W + 0.38, 0, 0], rotation: ALONG_X });
  return {
    casing,
    sand,
    sandDeep,
    accent,
    inRotor,
    inCoupling,
    outRotor,
    outFlange,
    pinion: helicalGearGeometry(PINION),
    gear: helicalGearGeometry(GEAR),
    innerShaft: new CylinderGeometry(0.035, 0.035, HALF_W * 2 - 0.1, 12),
    housings: mergeParts(
      [[-1, IN_Z], [1, OUT_Z]].map(([s, z]) =>
        place(new CylinderGeometry(0.085, 0.085, 0.1, 20), { position: [s! * (HALF_W - 0.1), AXIS_Y, z!], rotation: ALONG_X }),
      ),
    ),
  };
}

export function Gearbox({ machines, reduced }: { machines: MutableRefObject<MachineVisuals>; reduced: boolean }) {
  const geo = useMemo(buildStatic, []);
  const fx = useMachineFx('M4', machines, reduced);
  const xray = useSceneStore((s) => s.xray);
  const glass = useMemo(
    () => new MeshStandardMaterial({ transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.6, metalness: 0 }),
    [],
  );
  const inRotor = useRef<Group>(null);
  const outRotor = useRef<Group>(null);
  const pinion = useRef<Group>(null);
  const gear = useRef<Group>(null);
  const m = sharedMaterials();
  const { pos, size } = MACHINES_LAYOUT.M4;

  useFrame(() => {
    // Same speed as the motor shaft on the input; the output turns slower by the gear ratio.
    const a = fx.spin.current * 7;
    if (inRotor.current) inRotor.current.rotation.x = a;
    if (outRotor.current) outRotor.current.rotation.x = -a * RATIO;
    if (pinion.current) pinion.current.rotation.z = PHASE.pinion + a;
    if (gear.current) gear.current.rotation.z = PHASE.gear - a * RATIO;
    glass.color.copy(fx.body.color);
  });

  return (
    <group ref={fx.group} position={[pos[0], 0, pos[1]]}>
      <group position={[0, 0, (IN_Z + OUT_Z) / 2]}>
        <GlowRing size={Math.max(size[0], size[2]) * 1.5} material={fx.ring} />
      </group>
      <mesh geometry={geo.casing} material={xray ? glass : fx.body} position={[0, 0.58, (IN_Z + OUT_Z) / 2]} castShadow={!xray} receiveShadow renderOrder={xray ? 3 : 0} />
      <mesh geometry={geo.sand} material={m.sand} castShadow />
      <mesh geometry={geo.sandDeep} material={m.sandDeep} receiveShadow />
      <mesh geometry={geo.accent} material={m.accent} castShadow />
      <group ref={inRotor} position={[0, AXIS_Y, IN_Z]}>
        <mesh geometry={geo.inRotor} material={m.metal} castShadow />
        <mesh geometry={geo.inCoupling} material={m.accent} castShadow />
      </group>
      <group ref={outRotor} position={[0, AXIS_Y, OUT_Z]}>
        <mesh geometry={geo.outRotor} material={m.metal} castShadow />
        <mesh geometry={geo.outFlange} material={m.accent} castShadow />
      </group>
      <SensorPuck position={[-0.15, 1.08, IN_Z - 0.05]} led={fx.led} />
      {xray && (
        <>
          {/* Gears face along x: the group maps local z (gear axis) to world x and local x to world -z. */}
          <group position={[0, AXIS_Y, IN_Z]} rotation={[0, Math.PI / 2, 0]}>
            <group ref={pinion}>
              <mesh geometry={geo.pinion} material={m.accent} />
            </group>
            <group ref={gear} position={[CENTRE, 0, 0]}>
              <mesh geometry={geo.gear} material={m.metal} />
            </group>
            <mesh geometry={geo.innerShaft} material={m.dark} rotation={[Math.PI / 2, 0, 0]} />
            <mesh geometry={geo.innerShaft} material={m.dark} position={[CENTRE, 0, 0]} rotation={[Math.PI / 2, 0, 0]} />
          </group>
          <mesh geometry={geo.housings} material={m.sand} />
          <SensorPuck position={[-HALF_W + 0.1, AXIS_Y + 0.11, IN_Z]} led={fx.led} />
          <SensorPuck position={[HALF_W - 0.1, AXIS_Y + 0.11, OUT_Z]} led={fx.led} />
        </>
      )}
    </group>
  );
}
