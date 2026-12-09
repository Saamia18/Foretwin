/** Feeds the plant sound layer from the live simulator, the selection and the camera, 10 times a second. */
import { useEffect } from 'react';
import type { AlertLevel } from '../ml/alerts';
import { MACHINE_IDS, type MachineId } from '../sim/types';
import { onCamera, useSceneStore } from '../three/sceneStore';
import { useLiveSim } from '../ui/liveSim';
import type { Listener } from './mix';
import { PlantAudio } from './plant';
import { useSound } from './settings';

export function usePlantAudio(): void {
  useEffect(() => {
    const plant = new PlantAudio();
    let listener: Listener = { x: 0, z: 0, yaw: 0 };
    const off = onCamera((m) => { listener = m; });
    const tick = () => {
      const s = useSound.getState();
      if (!s.on || !s.unlocked) { plant.stop(); return; }
      const live = useLiveSim.getState();
      const ml = live.ml.machines;
      const levels = ml ? (Object.fromEntries(MACHINE_IDS.map((id) => [id, ml[id].alert])) as Record<MachineId, AlertLevel>) : null;
      plant.update({
        machines: live.scene.machines,
        levels,
        focused: useSceneStore.getState().selected,
        listener,
        paused: live.paused,
        now: performance.now(),
      });
    };
    const id = window.setInterval(tick, 100);
    return () => {
      window.clearInterval(id);
      off();
      plant.stop();
    };
  }, []);
}
