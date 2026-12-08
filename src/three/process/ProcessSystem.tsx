/**
 * Everything that flows: bottles (four instanced meshes in one pool) plus five effect pools, one
 * draw call each: product streams, beads (product, chilled water, air pulses; per-instance colour),
 * puffs (bubbles, leak puffs), cartons, and markers (edge pulses, idle markers; camera-facing glow).
 * Emitters fill them every frame from refs only; no React state.
 */
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CylinderGeometry, DataTexture, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RGBAFormat, SRGBColorSpace, SphereGeometry, type InstancedMesh } from 'three';
import { glowTexture } from '../geometry/glowTexture';
import { clay, glass, sharedMaterials } from '../materials';
import { PROCESS } from '../palette';
import type { EdgeVisuals, MachineVisuals, PlantVisual } from '../types';
import { BottlePool, bottleGeometries } from './bottlePool';
import type { Emitter, FxPools } from './emitters';
import { InstanceWriter } from './instances';
import type { MachineMotion } from './MotionDriver';
import type { BeltMotion } from './motion';

const MAX_BOTTLES = 460;
const MAX_FX = { streams: 40, beads: 400, puffs: 60, cartons: 24, markers: 40 } as const;
type FxKey = keyof typeof MAX_FX;

/** Ivory label with an ink-blue band through the middle (v runs up the label). */
function labelTexture(): DataTexture {
  const rows = [PROCESS.label, PROCESS.label, PROCESS.labelBand, PROCESS.labelBand, PROCESS.label, PROCESS.label];
  const data = new Uint8Array(rows.length * 4);
  rows.forEach((hex, i) => {
    const n = parseInt(hex.slice(1), 16);
    data.set([(n >> 16) & 255, (n >> 8) & 255, n & 255, 255], i * 4);
  });
  const t = new DataTexture(data, 1, rows.length, RGBAFormat);
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function fxResources() {
  const white = new MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.6, metalness: 0 });
  return {
    geo: {
      // Unit-length stream hanging down from y = 0.
      streams: new CylinderGeometry(0.011, 0.009, 1, 6, 1, true).translate(0, -0.5, 0),
      beads: new SphereGeometry(0.032, 8, 6),
      puffs: new SphereGeometry(1, 10, 8),
      cartons: new BoxGeometry(1, 1, 1),
      markers: new PlaneGeometry(1, 1),
    },
    mat: {
      streams: clay(PROCESS.product, 0.5),
      beads: white,
      puffs: new MeshBasicMaterial({ color: '#FBF7EE', transparent: true, opacity: 0.55, depthWrite: false }),
      cartons: clay(PROCESS.carton, 0.92),
      markers: new MeshBasicMaterial({ map: glowTexture('dot'), transparent: true, depthWrite: false, toneMapped: false }),
    },
  };
}

export interface ProcessSystemProps {
  machines: MutableRefObject<MachineVisuals>;
  edges: MutableRefObject<EdgeVisuals>;
  plant: MutableRefObject<PlantVisual>;
  belt: MutableRefObject<BeltMotion>;
  motion: MutableRefObject<MachineMotion>;
  emitters: Emitter[];
  reduced: boolean;
}

export function ProcessSystem({ machines, edges, plant, belt, motion, emitters, reduced }: ProcessSystemProps) {
  const geo = useMemo(bottleGeometries, []);
  const fx = useMemo(fxResources, []);
  const mats = useMemo(() => {
    const label = clay('#FFFFFF');
    label.map = labelTexture();
    return { glass: glass(0.38), liquid: clay(PROCESS.product, 0.6), label };
  }, []);
  const b = { glass: useRef<InstancedMesh>(null), liquid: useRef<InstancedMesh>(null), cap: useRef<InstancedMesh>(null), label: useRef<InstancedMesh>(null) };
  const f: Record<FxKey, MutableRefObject<InstancedMesh | null>> = {
    streams: useRef<InstancedMesh>(null), beads: useRef<InstancedMesh>(null), puffs: useRef<InstancedMesh>(null),
    cartons: useRef<InstancedMesh>(null), markers: useRef<InstancedMesh>(null),
  };
  const pools = useRef<{ bottles: BottlePool; fx: FxPools } | null>(null);
  const lastTravel = useRef(belt.current.travel);

  useFrame((state, rawDt) => {
    pools.current ??= {
      bottles: new BottlePool({ glass: b.glass.current, liquid: b.liquid.current, cap: b.cap.current, label: b.label.current }, MAX_BOTTLES),
      fx: Object.fromEntries((Object.keys(MAX_FX) as FxKey[]).map((k) => [k, new InstanceWriter(f[k].current, MAX_FX[k])])) as unknown as FxPools,
    };
    const { bottles, fx: writers } = pools.current;
    const beltStep = belt.current.travel - lastTravel.current;
    lastTravel.current = belt.current.travel;
    bottles.begin();
    for (const w of Object.values(writers)) w.begin();
    const ctx = {
      pool: bottles, fx: writers, machines: machines.current, edges: edges.current, plant: plant.current, belt: belt.current,
      motion: motion.current, beltStep, dt: Math.min(rawDt, 0.1), t: state.clock.elapsedTime, reduced, camera: state.camera,
    };
    for (const e of emitters) e(ctx);
    bottles.end();
    for (const w of Object.values(writers)) w.end();
  });

  const s = sharedMaterials();
  return (
    <group name="process">
      <instancedMesh ref={b.liquid} args={[geo.liquid, mats.liquid, MAX_BOTTLES]} castShadow frustumCulled={false} />
      <instancedMesh ref={b.cap} args={[geo.cap, s.cap, MAX_BOTTLES]} castShadow frustumCulled={false} />
      <instancedMesh ref={b.label} args={[geo.label, mats.label, MAX_BOTTLES]} frustumCulled={false} />
      <instancedMesh ref={b.glass} args={[geo.glass, mats.glass, MAX_BOTTLES]} renderOrder={3} frustumCulled={false} />
      {(Object.keys(MAX_FX) as FxKey[]).map((k) => (
        <instancedMesh key={k} ref={f[k]} args={[fx.geo[k], fx.mat[k], MAX_FX[k]]} frustumCulled={false} renderOrder={k === 'markers' || k === 'puffs' ? 4 : 0} />
      ))}
    </group>
  );
}
