/** Small action card over the 3D scene for the machine clicked in the scene. Escape closes it. */
import { useEffect } from 'react';
import { X } from 'lucide-react';
import { MACHINES } from '../../sim/config';
import { useSceneStore } from '../../three/sceneStore';
import { StatusBadge } from '../components/StatusBadge';
import { useLiveSim } from '../liveSim';
import { MachineActions } from './MachineActions';
import { RunStatePill } from './RunStatePill';

export function MachineCard() {
  const id = useSceneStore((s) => s.card);
  const close = useSceneStore((s) => s.closeCard);
  const m = useLiveSim((s) => (id ? s.scene.machines[id] : null));
  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id, close]);
  if (!id || !m) return null;
  return (
    <div
      role="dialog"
      aria-label={`${id} ${MACHINES[id].name} actions`}
      className="absolute bottom-3 right-3 z-40 max-h-[calc(100%-64px)] w-[290px] max-w-[calc(100%-24px)] overflow-y-auto rounded-card border border-line bg-panel/95 p-3 shadow-lift backdrop-blur-sm"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-display text-base text-ink">
            <span className="num">{id}</span> {MACHINES[id].name}
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            <RunStatePill state={m.runState} />
            <StatusBadge level={m.status} size="sm" />
          </div>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill text-muted transition duration-200 hover:bg-inset hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>
      <MachineActions key={id} id={id} compact />
    </div>
  );
}
