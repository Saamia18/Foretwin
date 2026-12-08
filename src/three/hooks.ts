/** Reduced motion, frameloop and visibility handling. */
import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { useSceneStore } from './sceneStore';
import type { EdgeVisuals, MachineVisuals } from './types';

export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Continuous rendering normally; render-on-demand when the user prefers reduced motion. */
export function desiredFrameloop(reduced: boolean): 'always' | 'demand' {
  return reduced ? 'demand' : 'always';
}

/**
 * Inside the Canvas. Keeps the frameloop right:
 *  - 'never' while the tab is hidden; restores always/demand when visible again.
 *  - In demand mode, invalidates when machine or edge visuals or the scene store change.
 */
export function FrameloopManager({ reduced, machines, edges }: { reduced: boolean; machines: MachineVisuals; edges: EdgeVisuals }) {
  const setFrameloop = useThree((s) => s.setFrameloop);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const apply = () => {
      if (document.hidden) setFrameloop('never');
      else {
        setFrameloop(desiredFrameloop(reduced));
        invalidate();
      }
    };
    apply();
    document.addEventListener('visibilitychange', apply);
    return () => document.removeEventListener('visibilitychange', apply);
  }, [reduced, setFrameloop, invalidate]);

  useEffect(() => {
    invalidate();
  }, [machines, edges, invalidate]);

  useEffect(() => useSceneStore.subscribe(() => invalidate()), [invalidate]);

  return null;
}
