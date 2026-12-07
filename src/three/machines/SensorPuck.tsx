import { useMemo } from 'react';
import { CylinderGeometry, PlaneGeometry, SphereGeometry, type MeshBasicMaterial, type MeshStandardMaterial } from 'three';
import { sharedMaterials } from '../materials';
import type { Vec3 } from '../types';

const puckGeo = new CylinderGeometry(0.085, 0.095, 0.05, 24);
const ledGeo = new SphereGeometry(0.032, 16, 12);

/** A sensor puck with a status LED on top. */
export function SensorPuck({ position, led }: { position: Vec3; led: MeshStandardMaterial }) {
  return (
    <group position={position}>
      <mesh geometry={puckGeo} material={sharedMaterials().dark} castShadow />
      <mesh geometry={ledGeo} material={led} position={[0, 0.03, 0]} />
    </group>
  );
}

/** Soft status glow ring on the slab around a machine. */
export function GlowRing({ size, material }: { size: number; material: MeshBasicMaterial }) {
  const geo = useMemo(() => new PlaneGeometry(size, size), [size]);
  return <mesh geometry={geo} material={material} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} renderOrder={2} />;
}
