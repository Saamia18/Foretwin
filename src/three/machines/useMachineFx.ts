/**
 * Per-machine visual effects, driven from the latest props in a ref (no React
 * re-render per frame): heat tint, vibration jitter, glow ring colour, and the
 * stopped look (still and slightly desaturated) when stopped, tripped or failed.
 */
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, MeshBasicMaterial, MeshStandardMaterial, type Group } from 'three';
import type { MachineId } from '../../sim/types';
import { dampFactor } from '../fly';
import { glowTexture } from '../geometry/glowTexture';
import { clay } from '../materials';
import { CLAY, desaturate, heatColor, statusHex } from '../palette';
import type { MachineVisual, MachineVisuals } from '../types';

let ringTex: ReturnType<typeof glowTexture> | null = null;

export interface MachineFx {
  group: MutableRefObject<Group | null>;
  body: MeshStandardMaterial;
  ring: MeshBasicMaterial;
}

const RING_OPACITY = { normal: 0.42, watch: 0.55, warning: 0.62, critical: 0.75, stopped: 0.16 } as const;

/** Powered down: an operator stop, a trip, or a failure. Starved and blocked machines stay powered. */
export function isStoppedLook(v: MachineVisual): boolean {
  return v.status === 'stopped' || v.runState === 'failed' || v.runState === 'tripped';
}

/** Pulse for warning and critical: a sine in [-1, 1], or 0 when calm or reduced motion. */
export function statusPulse(v: MachineVisual, t: number, reduced: boolean): number {
  if (reduced || isStoppedLook(v)) return 0;
  return v.status === 'critical' ? Math.sin(t * 7) : v.status === 'warning' ? Math.sin(t * 3.5) : 0;
}

export function useMachineFx(id: MachineId, machines: MutableRefObject<MachineVisuals>, reduced: boolean): MachineFx {
  const group = useRef<Group | null>(null);
  const mats = useMemo(() => {
    ringTex ??= glowTexture('ring');
    return {
      body: clay(CLAY.ivory),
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
  const phase = useMemo(() => Number(id.slice(1)) * 1.7, [id]);

  useFrame((state, dt) => {
    const v = machines.current[id];
    const stopped = isStoppedLook(v);
    const t = state.clock.elapsedTime;
    const f = dampFactor(6, Math.min(dt, 0.1));

    // Heat tint: cream -> amber -> terracotta; stopped machines go slightly grey.
    heatColor(v.heat, tmp.heat);
    if (stopped) desaturate(tmp.heat, 0.45, tmp.heat).multiplyScalar(0.93);
    mats.body.color.lerp(tmp.heat, reduced ? 1 : f);

    // Status colour on the glow ring. Warning and critical pulse (not under reduced motion).
    mats.ring.color.set(statusHex(v.status));
    mats.ring.opacity = RING_OPACITY[v.status] * (1 + 0.25 * statusPulse(v, t, reduced));

    // Vibration jitter (small, high frequency) around the group's rest position.
    const g = group.current;
    if (g) {
      const amp = reduced || stopped ? 0 : 0.012 * Math.min(1, Math.max(0, v.vibration));
      g.position.x = (g.userData.restX ??= g.position.x) + amp * Math.sin(t * 61 + phase);
      g.position.z = (g.userData.restZ ??= g.position.z) + amp * Math.sin(t * 47 + phase * 2);
    }
  });

  return { group, body: mats.body, ring: mats.ring };
}
