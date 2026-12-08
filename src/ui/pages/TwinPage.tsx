import { Suspense, lazy, useCallback, useEffect, useMemo } from 'react';
import { ArrowRight, Box, ShieldCheck } from 'lucide-react';
import { MACHINES, MATERIAL_CHAIN } from '../../sim';
import { demoVisuals } from '../../three/demo';
import { demoMode } from '../../three/params';
import { Card } from '../components/Card';
import { isScenarioName } from '../liveCore';
import { runLiveLoop, useLiveSim } from '../liveSim';
import { TwoPane } from '../shell/TwoPane';

const FactoryScene = lazy(() => import('../../three/FactoryScene'));

const LINE = MATERIAL_CHAIN.map((id) => `${id} ${MACHINES[id].name}`);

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
 * Scene data: the live simulator (a healthy shift, or "#/?demo=<scenario>" such as filler-stop),
 * or the frozen "#/?demo=states" snapshot for visual review.
 */
function useSceneData() {
  const mode = useMemo(demoMode, []);
  const frozen = useMemo(() => (mode === 'states' ? demoVisuals(mode) : null), [mode]);
  const live = useLiveSim((s) => s.scene);
  useEffect(() => {
    if (frozen) return;
    const sim = useLiveSim.getState();
    sim.start(isScenarioName(mode) ? mode : 'healthy');
    // A demo scenario holds at its key moment until the 3D scene is on screen, so "0 s" is the event.
    if (isScenarioName(mode)) sim.pause();
    return runLiveLoop({ debug: mode !== null });
  }, [frozen, mode]);
  const onReady = useCallback(() => {
    if (!frozen && useLiveSim.getState().paused) useLiveSim.getState().resume();
  }, [frozen]);
  return { scene: frozen ?? live, onReady };
}

export function TwinPage() {
  const { scene: visuals, onReady } = useSceneData();
  return (
    <TwoPane
      scene={
        <Suspense fallback={<ScenePlaceholder />}>
          <FactoryScene machines={visuals.machines} edges={visuals.edges} plant={visuals.plant} onReady={onReady} />
        </Suspense>
      }
    >
      <div>
        <h1 className="text-xl text-ink">The line</h1>
        <p className="mt-1 text-sm text-muted">See trouble before it stops the line.</p>
      </div>
      <Card title="Line overview" eyebrow="Product flow, upstream to downstream">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm text-ink">
          {LINE.map((m, i) => (
            <li key={m} className="flex items-center gap-2">
              <span className="rounded-pill border border-line bg-inset px-2.5 py-1">{m}</span>
              {i < LINE.length - 1 && <ArrowRight aria-hidden className="h-4 w-4 text-faint" />}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted">Live readings appear here once the simulator is running.</p>
      </Card>
      <Card title="Alerts">
        <div className="flex items-start gap-3 text-sm text-muted">
          <ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-ok-ink" />
          <p>No alerts yet. Alerts and recommendations are advisory only and never control a machine.</p>
        </div>
      </Card>
    </TwoPane>
  );
}
