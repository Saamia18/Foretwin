/** Matte clay materials (roughness 0.85 to 0.95, metalness near 0). Shared where colour is fixed. */
import { DoubleSide, MeshStandardMaterial, type ColorRepresentation, type Material } from 'three';
import { CLAY, PROCESS } from './palette';
import type { MatKey } from './shells/types';

export function clay(color: ColorRepresentation, roughness = 0.9): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness: 0.02 });
}

/** Translucent glass: tank windows, bowl walls, bottles. Never casts shadows. */
export function glass(opacity = 0.32): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: PROCESS.glass,
    roughness: 0.35,
    metalness: 0,
    transparent: true,
    opacity,
    depthWrite: false,
    side: DoubleSide,
  });
}

type SharedKey = 'sand' | 'sandDeep' | 'accent' | 'dark' | 'metal' | 'ivory' | 'glass' | 'chilled' | 'label' | 'air' | 'cap';
let shared: Record<SharedKey, MeshStandardMaterial> | null = null;

/** Lazily created so tests can import modules without a GPU. */
export function sharedMaterials() {
  shared ??= {
    ivory: clay(CLAY.ivory),
    sand: clay(CLAY.sand),
    sandDeep: clay(CLAY.sandDeep, 0.92),
    accent: clay(CLAY.terracotta, 0.86),
    dark: clay(CLAY.dark, 0.85),
    metal: clay(CLAY.metal, 0.85),
    glass: glass(),
    chilled: clay(PROCESS.chilled, 0.85),
    label: clay(PROCESS.label),
    air: clay(PROCESS.air, 0.88),
    cap: clay(PROCESS.cap, 0.85),
  };
  return shared;
}

let xrayGlass: MeshStandardMaterial | null = null;

/** The one translucent shell material for the x-rayed machine (only one machine is x-rayed at a time); its opacity fades in. */
export function xrayGlassMaterial(): MeshStandardMaterial {
  xrayGlass ??= glass(0.22);
  return xrayGlass;
}

/** Per-machine instances for materials the next step tints (product warming, frost, cartons). */
export function ownMaterials() {
  return {
    product: clay(PROCESS.product, 0.7),
    frost: clay(PROCESS.frost, 0.8),
    carton: clay(PROCESS.carton, 0.92),
  };
}

/** Resolves a shell material key to a material. */
export function resolveMaterial(key: MatKey, body: Material, own: ReturnType<typeof ownMaterials>): Material {
  if (key === 'body') return body;
  if (key === 'product' || key === 'frost' || key === 'carton') return own[key];
  return sharedMaterials()[key];
}
