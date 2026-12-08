/**
 * Bottles queued on each conveyor segment: round(fill x capacity) of them, packed at the
 * downstream end by queueLayout (the same pure function the tests check against the buffer).
 * Four instanced meshes: glass, product inside, caps (after the capper) and labels (after the
 * labeller). Matrices are rewritten only when a queue's count changes.
 */
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, DataTexture, InstancedMesh, LatheGeometry, Matrix4, RGBAFormat, SRGBColorSpace, Vector2 } from 'three';
import { MACHINES } from '../sim/config';
import { clay, glass, sharedMaterials } from './materials';
import { PROCESS } from './palette';
import { BOTTLE_SEGMENTS, CONVEYOR } from './plantLayout';
import { BOTTLE_R, queueLayout, type QueueSpec } from './queueLayout';
import { BOTTLE_H } from './shells/capper';
import type { EdgeVisuals } from './types';

const BASE_Y = CONVEYOR.height + 0.01;
const MAX = BOTTLE_SEGMENTS.reduce((n, s) => n + s.bottles, 0);

interface SegmentLook {
  spec: QueueSpec;
  capped: boolean;
  labelled: boolean;
}

/** What a bottle on each segment looks like, from the machine it has just left. */
const SEGMENTS: SegmentLook[] = BOTTLE_SEGMENTS.map((s) => {
  const t = MACHINES[s.from].type;
  return {
    spec: { x0: s.x0, x1: s.x1, capacity: s.bottles, z: CONVEYOR.z, width: CONVEYOR.width - 0.06 },
    capped: t === 'capper' || t === 'labeller',
    labelled: t === 'labeller',
  };
});

function bottleGeometry() {
  const r = BOTTLE_R;
  const h = BOTTLE_H;
  const profile = [
    [0, 0], [r * 0.85, 0], [r, 0.02], [r, h * 0.58], [r * 0.9, h * 0.66], [r * 0.48, h * 0.8], [r * 0.4, h * 0.94], [r * 0.46, h * 0.96], [r * 0.42, h],
  ].map(([x, y]) => new Vector2(x, y));
  return new LatheGeometry(profile, 16);
}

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

export function Bottles({ edges }: { edges: MutableRefObject<EdgeVisuals> }) {
  const geo = useMemo(
    () => ({
      glass: bottleGeometry(),
      liquid: new CylinderGeometry(BOTTLE_R * 0.86, BOTTLE_R * 0.86, BOTTLE_H * 0.6, 12).translate(0, BOTTLE_H * 0.3 + 0.012, 0),
      cap: new CylinderGeometry(BOTTLE_R * 0.5, BOTTLE_R * 0.5, 0.045, 12).translate(0, BOTTLE_H + 0.012, 0),
      label: new CylinderGeometry(BOTTLE_R + 0.003, BOTTLE_R + 0.003, BOTTLE_H * 0.3, 16, 1, true).translate(0, BOTTLE_H * 0.36, 0),
    }),
    [],
  );
  const mats = useMemo(() => {
    const label = clay('#FFFFFF');
    label.map = labelTexture();
    return { glass: glass(0.38), liquid: clay(PROCESS.product, 0.6), label };
  }, []);
  const refs = { glass: useRef<InstancedMesh>(null), liquid: useRef<InstancedMesh>(null), cap: useRef<InstancedMesh>(null), label: useRef<InstancedMesh>(null) };
  const lastKey = useRef('');
  const m = useMemo(() => new Matrix4(), []);

  useFrame(() => {
    const layouts = SEGMENTS.map((s, i) => queueLayout(edges.current[BOTTLE_SEGMENTS[i]!.edge]?.fill ?? 0, s.spec));
    const key = layouts.map((l) => l.length).join(',');
    if (key === lastKey.current) return;
    lastKey.current = key;
    const n = { glass: 0, liquid: 0, cap: 0, label: 0 };
    layouts.forEach((pts, i) => {
      const look = SEGMENTS[i]!;
      for (const [x, z] of pts) {
        m.makeTranslation(x, BASE_Y, z);
        refs.glass.current?.setMatrixAt(n.glass++, m);
        refs.liquid.current?.setMatrixAt(n.liquid++, m);
        if (look.capped) refs.cap.current?.setMatrixAt(n.cap++, m);
        if (look.labelled) refs.label.current?.setMatrixAt(n.label++, m);
      }
    });
    for (const k of Object.keys(refs) as Array<keyof typeof refs>) {
      const mesh = refs[k].current;
      if (!mesh) continue;
      mesh.count = n[k];
      mesh.instanceMatrix.needsUpdate = true;
    }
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
