import { Suspense, lazy, useMemo } from 'react';
import { Box } from 'lucide-react';
import { demoVisuals } from '../../three/demo';
import { demoMode } from '../../three/params';
import { useLiveSim } from '../liveSim';
import { TwoPane } from '../shell/TwoPane';
import { EventLog } from '../twin/EventLog';
import { MachineCard } from '../twin/MachineCard';
import { MachineDetail } from '../twin/MachineDetail';
import { MachineList } from '../twin/MachineList';
import { PlantSummary } from '../twin/PlantSummary';
import { AlarmTimeline } from '../twin/AlarmTimeline';
import { RootCauseCard } from '../twin/RootCauseCard';
import { Toasts } from '../twin/Toasts';
import { SimControls } from '../twin/SimControls';
import { StaleBadge } from '../twin/StaleBadge';
import { useSimLoop } from '../useSimLoop';
import { usePlantAudio } from '../../audio/usePlantAudio';

const FactoryScene = lazy(() => import('../../three/FactoryScene'));

function ScenePlaceholder() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 rounded-card bg-inset/60 p-6 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-pill border border-line bg-panel shadow-soft">
        <Box aria-hidden className="h-6 w-6 text-muted" strokeWidth={1.75} />
      </span>
      <p className="text-sm text-muted">Loading the 3D bottling plant…</p>
    </div>
  );
}

/**
 * Scene data: the live simulator (carrying on where it was, or "#/?demo=<scenario>" such as
 * filler-stop), or the frozen "#/?demo=states" snapshot for visual review.
 */
function useSceneData() {
  const mode = useMemo(demoMode, []);
  const frozen = useMemo(() => (mode === 'states' ? demoVisuals(mode) : null), [mode]);
  const live = useLiveSim((s) => s.scene);
  const { onReady } = useSimLoop(mode, !frozen);
  return { scene: frozen ?? live, onReady };
}

export function TwinPage() {
  const { scene: visuals, onReady } = useSceneData();
  usePlantAudio();
  return (
    <TwoPane
      scene={
        <div className="relative h-full">
          <Suspense fallback={<ScenePlaceholder />}>
            <FactoryScene machines={visuals.machines} edges={visuals.edges} plant={visuals.plant} onReady={onReady} />
          </Suspense>
          <StaleBadge className="absolute left-3 top-14 z-30 shadow-soft sm:top-3" />
          <MachineCard />
        </div>
      }
    >
      <div>
        <h1 className="text-xl text-ink">The line</h1>
        <p className="mt-1 text-sm text-muted">See trouble before it stops the line. Click any machine in the scene to stop it, break it or repair it.</p>
      </div>
      <SimControls />
      <RootCauseCard />
      <AlarmTimeline />
      <PlantSummary />
      <EventLog />
      <MachineList />
      <MachineDetail />
      <Toasts />
    </TwoPane>
  );
}
