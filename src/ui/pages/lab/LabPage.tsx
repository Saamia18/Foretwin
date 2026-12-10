import { Suspense, lazy, useEffect } from 'react';
import { usePlantAudio, type PlantSource } from '../../../audio/usePlantAudio';
import { useSceneStore } from '../../../three/sceneStore';
import { TwoPane } from '../../shell/TwoPane';
import { BreakPanel, LabControls } from './BreakPanel';
import { CascadePanel, OutputPanel } from './CascadePanel';
import { ComparePanel } from './ComparePanel';
import { tickLab, useLab } from './labStore';

const FactoryScene = lazy(() => import('../../../three/FactoryScene'));

/** Frame loop: advances the lab's simulator by real elapsed time while the page is open. */
function useLabLoop() {
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      tickLab(Math.min(250, now - last));
      last = now;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); useSceneStore.getState().closeCard(); };
  }, []);
}

/** The lab's own simulator copy (no alert levels, so no chimes). */
const labSound = (): PlantSource => { const l = useLab.getState(); return { machines: l.scene.machines, levels: null, paused: l.paused }; };

export function LabPage() {
  useLabLoop();
  usePlantAudio(labSound);
  const scene = useLab((s) => s.scene);
  return (
    <TwoPane
      scene={
        <Suspense fallback={null}>
          <FactoryScene machines={scene.machines} edges={scene.edges} plant={scene.plant} />
        </Suspense>
      }
    >
      <div>
        <h1 className="text-xl text-ink">What-If Lab</h1>
        <p className="mt-1 text-sm text-muted">Break any machine and watch the failure spread, then compare what to do next with forward runs of the same simulator. Separate from the live twin.</p>
      </div>
      <LabControls />
      <BreakPanel />
      <OutputPanel />
      <CascadePanel />
      <ComparePanel />
    </TwoPane>
  );
}
