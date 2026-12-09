/**
 * Runs the live simulator's fixed-step loop while the component is mounted.
 * A demo scenario ("#/?demo=filler-stop") starts paused at its key moment and resumes
 * when the 3D scene is on screen, so "0 s" is the event.
 */
import { useCallback, useEffect } from 'react';
import { isScenarioName } from './liveCore';
import { ensureModels, runLiveLoop, useLiveSim } from './liveSim';

export function useSimLoop(mode: string | null, enabled = true): { onReady: () => void } {
  useEffect(() => {
    if (!enabled) return;
    ensureModels();
    // Without a demo, the plant carries on where it was (leaving the page and coming back keeps it).
    if (isScenarioName(mode)) {
      useLiveSim.getState().start(mode);
      useLiveSim.getState().pause();
    }
    return runLiveLoop({ debug: mode !== null });
  }, [mode, enabled]);
  const onReady = useCallback(() => {
    if (enabled && isScenarioName(mode) && useLiveSim.getState().paused) useLiveSim.getState().resume();
  }, [mode, enabled]);
  return { onReady };
}
