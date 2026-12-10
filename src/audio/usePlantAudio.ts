/**
 * Feeds the plant sound layer from a scene source (the live simulator by default, or a page's own
 * copy: lab, shift, energy replay), the selection and the camera, 10 times a second.
 */
import { useEffect } from 'react';
import type { AlertLevel } from '../ml/alerts';
import { MACHINE_IDS, type MachineId } from '../sim/types';
import type { MachineVisuals } from '../three/types';
import { onCamera, useSceneStore } from '../three/sceneStore';
import { useLiveSim } from '../ui/liveSim';
import type { Listener } from './mix';
import { PlantAudio } from './plant';
import { useSound } from './settings';

export interface PlantSource {
  machines: MachineVisuals;
  /** Alert levels for alarm chimes; null when the page has none (no chimes). */
  levels: Partial<Record<MachineId, AlertLevel>> | null;
  /** Paused: hums hold, process clinks stop. */
  paused: boolean;
}

/** The live twin (Twin page and Level 1). */
export function liveSource(): PlantSource {
  const live = useLiveSim.getState();
  const ml = live.ml.machines;
  const levels = ml ? (Object.fromEntries(MACHINE_IDS.map((id) => [id, ml[id].alert])) as Record<MachineId, AlertLevel>) : null;
  return { machines: live.scene.machines, levels, paused: live.paused };
}

/** `source` must be stable (a module-level function); it returns null while the page has no scene. */
export function usePlantAudio(source: () => PlantSource | null = liveSource): void {
  useEffect(() => {
    const plant = new PlantAudio();
    let listener: Listener = { x: 0, z: 0, yaw: 0 };
    const off = onCamera((m) => { listener = m; });
    const tick = () => {
      const s = useSound.getState();
      const src = source();
      if (!s.on || !s.unlocked || !src) { plant.stop(); return; }
      plant.update({ ...src, focused: useSceneStore.getState().selected, listener, now: performance.now() });
    };
    const id = window.setInterval(tick, 100);
    return () => {
      window.clearInterval(id);
      off();
      plant.stop();
    };
  }, [source]);
}
