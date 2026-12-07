/**
 * Per-machine visual effects, driven from the latest props in a ref (no React
 * re-render per frame): heat tint, vibration jitter, LED and glow ring colour,
 * idle spin, and the stopped look (still and slightly desaturated).
 */
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, MeshBasicMaterial, MeshStandardMaterial, type Group } from 'three';
import type { MachineId } from '../../sim/types';
import { dampFactor } from '../fly';
import { glowTexture } from '../geometry/glowTexture';
import { clay } from '../materials';
import { CLAY, desaturate, heatColor, statusHex } from '../palette';
import type { MachineVisuals } from '../types';

let ringTex: ReturnType<typeof glowTexture> | null = null;

export interface MachineFx {
  group: MutableRefObject<Group | null>;
  body: MeshStandardMaterial;
  led: MeshStandardMaterial;
  ring: MeshBasicMaterial;
  /** Accumulated spin angle in radians; read it in the machine's own useFrame. */
  spin: MutableRefObject<number>;
}

const RING_OPACITY = { normal: 0.42, watch: 0.55, warning: 0.62, critical: 0.75, stopped: 0.16 } as const;

export function useMachineFx(id: MachineId, machines: MutableRefObject<MachineVisuals>, reduced: boolean): MachineFx {
  const group = useRef<Group | null>(null);
  const spin = useRef(0);
  const mats = useMemo(() => {
    ringTex ??= glowTexture('ring');
    return {
      body: clay(CLAY.ivory),
      led: new MeshStandardMaterial({ color: '#3a352e', emissive: '#8A9A6B', emissiveIntensity: 1.6, roughness: 0.4, metalness: 0 }),
      ring: new MeshBasicMaterial({
        map: ringTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.3,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    };
  }, []);
  const tmp = useMemo(() => ({ heat: new Color(), status: new Color() }), []);
  const phase = useMemo(() => id.charCodeAt(1) * 1.7, [id]);

  useFrame((state, dt) => {
    const v = machines.current[id];
    const stopped = v.status === 'stopped';
    const t = state.clock.elapsedTime;
    const f = dampFactor(6, Math.min(dt, 0.1));

    // Heat tint: cream -> amber -> terracotta; stopped machines go slightly grey.
    heatColor(v.heat, tmp.heat);
    if (stopped) desaturate(tmp.heat, 0.45, tmp.heat).multiplyScalar(0.93);
    mats.body.color.lerp(tmp.heat, reduced ? 1 : f);

    // Status colour on LED and ring. Warning and critical pulse (not under reduced motion).
    tmp.status.set(statusHex(v.status));
    mats.led.emissive.copy(tmp.status);
    mats.ring.color.copy(tmp.status);
    const pulse =
      reduced || stopped ? 0 : v.status === 'critical' ? Math.sin(t * 7) : v.status === 'warning' ? Math.sin(t * 3.5) : 0;
    mats.led.emissiveIntensity = stopped ? 0.12 : 1.6 + 0.8 * pulse;
    mats.ring.opacity = RING_OPACITY[v.status] * (1 + 0.25 * pulse);

    // Vibration jitter (small, high frequency) around the group's rest position.
    const g = group.current;
    if (g) {
      const amp = reduced || stopped ? 0 : 0.012 * Math.min(1, Math.max(0, v.vibration));
      g.position.x = (g.userData.restX ??= g.position.x) + amp * Math.sin(t * 61 + phase);
      g.position.z = (g.userData.restZ ??= g.position.z) + amp * Math.sin(t * 47 + phase * 2);
    }

    if (!reduced && !stopped) spin.current += dt;
  });

  return { group, body: mats.body, led: mats.led, ring: mats.ring, spin };
}
