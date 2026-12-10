import { Suspense, lazy, useEffect, useRef, useState, type ComponentType } from 'react';
import { Check } from 'lucide-react';
import { useLevelRuns } from '../../../../learn/levelRuns';
import { FOLLOW_START, followDone, followSelect, PRODUCT_PATH, type FollowState } from '../../../../learn/levels/follow';
import type { Step } from '../../../../learn/steps';
import { MACHINES } from '../../../../sim/config';
import type { MachineId } from '../../../../sim/types';
import { useSceneStore } from '../../../../three/sceneStore';
import { Toggle } from '../../../components/Toggle';
import { cx } from '../../../cx';
import { useLiveSim } from '../../../liveSim';
import { StaleBadge } from '../../../twin/StaleBadge';
import { useSimLoop } from '../../../useSimLoop';
import type { WidgetProps } from '../LevelPage';

import { usePlantAudio } from '../../../../audio/usePlantAudio';

const FactoryScene = lazy(() => import('../../../../three/FactoryScene'));

/** The live twin's plant (same simulator and store as the Twin page). */
export function Level1Visual(_: { step: Step | null }) {
  useSimLoop(null);
  usePlantAudio();
  const scene = useLiveSim((s) => s.scene);
  useEffect(() => () => useSceneStore.getState().closeCard(), []);
  return (
    <div className="relative h-full">
      <Suspense fallback={null}>
        <FactoryScene machines={scene.machines} edges={scene.edges} plant={scene.plant} />
      </Suspense>
      <StaleBadge className="absolute left-3 top-3 z-30 shadow-soft" />
    </div>
  );
}

function FollowWidget({ n }: WidgetProps) {
  const [s, setS] = useState<FollowState>(FOLLOW_START);
  const ref = useRef(s);
  ref.current = s;
  const pick = (id: MachineId) => {
    const next = followSelect(ref.current, id);
    setS(next);
    if (followDone(next)) useLevelRuns.getState().reach(n, 'followed');
  };
  // Clicks in the 3D scene count too.
  useEffect(() => useSceneStore.subscribe((st, prev) => { if (st.selected !== prev.selected || st.card !== prev.card) pick(st.selected); }), []);
  const done = followDone(s);
  const prev = PRODUCT_PATH[s.next - 1];
  return (
    <div>
      <ol aria-label="Product path so far" className="flex flex-wrap items-center gap-1.5">
        {PRODUCT_PATH.map((id, i) => (
          <li key={id} className={cx('inline-flex items-center gap-1 rounded-pill border px-2.5 py-1 text-xs', i < s.next ? 'border-ok bg-ok-tint text-ink' : 'border-dashed border-line text-faint')}>
            {i < s.next ? <><Check aria-hidden className="h-3 w-3 text-ok-ink" />{MACHINES[id].short}</> : <span>Stage {i + 1}<span className="sr-only">, not found yet</span></span>}
          </li>
        ))}
      </ol>
      <p role="status" className="mt-2 text-xs text-muted">
        {done ? 'From mixer to pallet: the case packer stacks the cartons. Well followed.'
          : s.wrong ? `Not yet: the product does not reach the ${MACHINES[s.wrong].name.toLowerCase()} at this point.`
          : prev ? `Where does the product go after the ${MACHINES[prev].name.toLowerCase()}?` : 'Where does the product start?'}
      </p>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {(Object.keys(MACHINES) as MachineId[]).map((id) => (
          <button key={id} type="button" onClick={() => { useSceneStore.getState().select(id); }} disabled={done}
            className="rounded-card border border-line bg-panel px-2 py-1.5 text-left text-xs text-ink transition duration-200 ease-out hover:bg-inset focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-60">
            <span className="num text-muted">{id}</span> {MACHINES[id].short}
          </button>
        ))}
      </div>
    </div>
  );
}

function LinkWidget({ n }: WidgetProps) {
  const linkUp = useLiveSim((s) => s.linkUp);
  const cut = useRef(false);
  useEffect(() => {
    const { reach } = useLevelRuns.getState();
    if (!linkUp) { cut.current = true; reach(n, 'link-cut'); }
    else if (cut.current) reach(n, 'link-restored');
  }, [linkUp, n]);
  // Leaving the level always restores the feed.
  useEffect(() => () => { if (!useLiveSim.getState().linkUp) useLiveSim.getState().setLink(true); }, []);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-panel p-3">
      <Toggle label="Data link" checked={linkUp} onChange={useLiveSim.getState().setLink} />
      <StaleBadge />
      <span className="text-xs text-muted">{linkUp ? 'Live: new samples arrive every simulated minute.' : 'Cut: the scene and readings are frozen; the plant keeps running.'}</span>
    </div>
  );
}

export const WIDGETS_1: Record<string, ComponentType<WidgetProps>> = { follow: FollowWidget, link: LinkWidget };
