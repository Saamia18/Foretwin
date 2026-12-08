/**
 * Every bottle in the scene: four instanced meshes (glass, product, cap, label) filled each frame by
 * the emitters (conveyor segments, filler, capper, labeller, packer). Reads only refs; no React state.
 */
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { DataTexture, RGBAFormat, SRGBColorSpace, type InstancedMesh } from 'three';
import { clay, glass, sharedMaterials } from '../materials';
import { PROCESS } from '../palette';
import type { EdgeVisuals, MachineVisuals, PlantVisual } from '../types';
import { BottlePool, bottleGeometries } from './bottlePool';
import type { Emitter } from './emitters';
import type { BeltMotion } from './motion';

const MAX = 420;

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

export interface BottleSystemProps {
  machines: MutableRefObject<MachineVisuals>;
  edges: MutableRefObject<EdgeVisuals>;
  plant: MutableRefObject<PlantVisual>;
  belt: MutableRefObject<BeltMotion>;
  emitters: Emitter[];
  reduced: boolean;
}

export function BottleSystem({ machines, edges, plant, belt, emitters, reduced }: BottleSystemProps) {
  const geo = useMemo(bottleGeometries, []);
  const mats = useMemo(() => {
    const label = clay('#FFFFFF');
    label.map = labelTexture();
    return { glass: glass(0.38), liquid: clay(PROCESS.product, 0.6), label };
  }, []);
  const refs = { glass: useRef<InstancedMesh>(null), liquid: useRef<InstancedMesh>(null), cap: useRef<InstancedMesh>(null), label: useRef<InstancedMesh>(null) };
  const pool = useRef<BottlePool | null>(null);
  const lastTravel = useRef(belt.current.travel);

  useFrame((state, rawDt) => {
    pool.current ??= new BottlePool({ glass: refs.glass.current, liquid: refs.liquid.current, cap: refs.cap.current, label: refs.label.current }, MAX);
    const p = pool.current;
    const dt = Math.min(rawDt, 0.1);
    const beltStep = belt.current.travel - lastTravel.current;
    lastTravel.current = belt.current.travel;
    p.begin();
    const ctx = { pool: p, machines: machines.current, edges: edges.current, plant: plant.current, belt: belt.current, beltStep, dt, t: state.clock.elapsedTime, reduced };
    for (const e of emitters) e(ctx);
    p.end();
  });

  const s = sharedMaterials();
  return (
    <group name="bottles">
      <instancedMesh ref={refs.liquid} args={[geo.liquid, mats.liquid, MAX]} castShadow frustumCulled={false} />
      <instancedMesh ref={refs.cap} args={[geo.cap, s.cap, MAX]} castShadow frustumCulled={false} />
      <instancedMesh ref={refs.label} args={[geo.label, mats.label, MAX]} frustumCulled={false} />
      <instancedMesh ref={refs.glass} args={[geo.glass, mats.glass, MAX]} renderOrder={3} frustumCulled={false} />
    </group>
  );
}
