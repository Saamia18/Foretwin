/**
 * Conveyor in front of the machines, with crates moving downstream. The belt texture
 * scrolls with the crates. Everything stops when any machine is stopped (line starved).
 */
import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, Color, CylinderGeometry, DataTexture, InstancedMesh, Matrix4, Quaternion, RepeatWrapping, RGBAFormat, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MACHINE_IDS } from '../sim/types';
import { dampFactor } from './fly';
import { mergeParts, place } from './geometry/merge';
import { CONVEYOR } from './layout';
import { clay, sharedMaterials } from './materials';
import { CLAY } from './palette';
import type { MachineVisuals } from './types';

const LEN = CONVEYOR.x1 - CONVEYOR.x0;
const CX = (CONVEYOR.x0 + CONVEYOR.x1) / 2;
const BELT_Y = CONVEYOR.height;
const SLAT = 0.3;
const CRATES = 9;
const SPEED = 0.35;
const CRATE = { w: 0.32, h: 0.24 };
const CRATE_COLORS = [CLAY.sand, CLAY.terracotta, CLAY.ivory, CLAY.sandDeep];

/** Belt slats: a 32 x 4 texture, darker line at one end of each slat. */
function slatTexture(): DataTexture {
  const w = 32;
  const h = 4;
  const data = new Uint8Array(w * h * 4);
  for (let x = 0; x < w; x++) {
    const v = x < 3 ? 185 : 255;
    for (let y = 0; y < h; y++) data.set([v, v, v, 255], (y * w + x) * 4);
  }
  const t = new DataTexture(data, w, h, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(LEN / SLAT, 1);
  t.needsUpdate = true;
  return t;
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function buildFrame() {
  const half = CONVEYOR.width / 2 + 0.03;
  const legs = [];
  for (let x = CONVEYOR.x0 + 0.3; x <= CONVEYOR.x1 - 0.3 + 1e-6; x += (LEN - 0.6) / 5) {
    for (const z of [-half + 0.02, half - 0.02]) {
      legs.push(place(new BoxGeometry(0.06, BELT_Y - 0.04, 0.06), { position: [x, (BELT_Y - 0.04) / 2, CONVEYOR.z + z] }));
    }
  }
  return {
    rails: mergeParts([
      place(new RoundedBoxGeometry(LEN + 0.1, 0.1, 0.05, 2, 0.02), { position: [CX, BELT_Y - 0.01, CONVEYOR.z - half] }),
      place(new RoundedBoxGeometry(LEN + 0.1, 0.1, 0.05, 2, 0.02), { position: [CX, BELT_Y - 0.01, CONVEYOR.z + half] }),
    ]),
    legs: mergeParts([
      ...legs,
      place(new CylinderGeometry(0.065, 0.065, CONVEYOR.width, 20), { position: [CONVEYOR.x0, BELT_Y - 0.03, CONVEYOR.z], rotation: [Math.PI / 2, 0, 0] }),
      place(new CylinderGeometry(0.065, 0.065, CONVEYOR.width, 20), { position: [CONVEYOR.x1, BELT_Y - 0.03, CONVEYOR.z], rotation: [Math.PI / 2, 0, 0] }),
    ]),
    belt: new BoxGeometry(LEN, 0.03, CONVEYOR.width - 0.04),
    crate: new RoundedBoxGeometry(CRATE.w, CRATE.h, CRATE.w, 2, 0.04),
  };
}

export function Conveyor({ machines, reduced }: { machines: MutableRefObject<MachineVisuals>; reduced: boolean }) {
  const geo = useMemo(buildFrame, []);
  const mats = useMemo(() => {
    const belt = clay(CLAY.belt, 0.92);
    belt.map = slatTexture();
    return { belt, crate: clay('#FFFFFF', 0.9) };
  }, []);
  const crates = useRef<InstancedMesh>(null);
  const xs = useRef(Array.from({ length: CRATES }, (_, i) => CONVEYOR.x0 + (i + 0.5) * (LEN / CRATES)));
  const speed = useRef(SPEED);
  const tmp = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), p: new Vector3(), s: new Vector3() }), []);
  const s = sharedMaterials();

  useLayoutEffect(() => {
    const mesh = crates.current;
    if (!mesh) return;
    const c = new Color();
    for (let i = 0; i < CRATES; i++) mesh.setColorAt(i, c.set(CRATE_COLORS[i % CRATE_COLORS.length]!));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const lineStopped = MACHINE_IDS.some((id) => machines.current[id].status === 'stopped');
    const goal = reduced || lineStopped ? 0 : SPEED;
    speed.current += (goal - speed.current) * (reduced ? 1 : dampFactor(3, dt));
    const d = speed.current * dt;
    if (mats.belt.map) mats.belt.map.offset.x -= d / SLAT;
    const mesh = crates.current;
    if (!mesh) return;
    for (let i = 0; i < CRATES; i++) {
      let x = xs.current[i]! + d;
      if (x > CONVEYOR.x1) x -= LEN;
      xs.current[i] = x;
      // Crates grow in at the start of the belt and shrink away at the end.
      const k = Math.max(0.001, smoothstep(CONVEYOR.x0, CONVEYOR.x0 + 0.4, x) * (1 - smoothstep(CONVEYOR.x1 - 0.4, CONVEYOR.x1, x)));
      tmp.p.set(x, BELT_Y + 0.015 + (CRATE.h / 2) * k, CONVEYOR.z);
      tmp.q.setFromAxisAngle(new Vector3(0, 1, 0), (i % 3) * 0.12 - 0.12);
      tmp.s.set(k, k, k);
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <mesh geometry={geo.rails} material={s.sandDeep} castShadow receiveShadow />
      <mesh geometry={geo.legs} material={s.metal} castShadow />
      <mesh geometry={geo.belt} material={mats.belt} position={[CX, BELT_Y, CONVEYOR.z]} receiveShadow />
      <instancedMesh ref={crates} args={[geo.crate, mats.crate, CRATES]} castShadow frustumCulled={false} />
    </group>
  );
}
