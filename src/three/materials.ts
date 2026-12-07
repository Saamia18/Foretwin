/** Matte clay materials (roughness 0.85 to 0.95, metalness near 0). Shared where colour is fixed. */
import { MeshStandardMaterial, type ColorRepresentation } from 'three';
import { CLAY } from './palette';

export function clay(color: ColorRepresentation, roughness = 0.9): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness: 0.02 });
}

let shared: Record<'sand' | 'sandDeep' | 'accent' | 'dark' | 'metal' | 'ivory', MeshStandardMaterial> | null = null;

/** Lazily created so tests can import modules without a GPU. */
export function sharedMaterials() {
  shared ??= {
    ivory: clay(CLAY.ivory),
    sand: clay(CLAY.sand),
    sandDeep: clay(CLAY.sandDeep, 0.92),
    accent: clay(CLAY.terracotta, 0.86),
    dark: clay(CLAY.dark, 0.85),
    metal: clay(CLAY.metal, 0.85),
  };
  return shared;
}
