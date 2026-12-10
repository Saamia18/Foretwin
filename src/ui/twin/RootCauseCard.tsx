/** Likely root cause of the current incident, with the chain of effects and the runners-up. */
import { Crosshair, ShieldCheck } from 'lucide-react';
import { MACHINES } from '../../sim/config';
import { useSceneStore } from '../../three/sceneStore';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useLiveSim } from '../liveSim';

export function RootCauseCard() {
  const ml = useLiveSim((s) => s.ml);
  const rc = ml.rc;
  return (
    <Card data-demo="card-rootcause" data-tour="rootcause" title="Likely root cause" eyebrow="From run states, alerts and the plant graph">
      {ml.status !== 'ready' ? (
        <p className="text-sm text-muted">{ml.status === 'loading' ? 'Loading the models…' : 'Model not trained yet. Run npm run ml.'}</p>
      ) : !rc?.incident ? (
        <div className="flex items-start gap-3 text-sm text-muted">
          <ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-ok-ink" />
          <p>No incident: every machine is running with no alerts.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-lg text-ink">
                <span className="num">{rc.root}</span> {MACHINES[rc.root!].name}
              </p>
              <p className="text-xs text-muted">{rc.ranked[0]!.reasons.join(' · ')}</p>
            </div>
            <Button data-demo="rc-show" size="sm" variant="ghost" icon={<Crosshair aria-hidden className="h-4 w-4" />} onClick={() => useSceneStore.getState().select(rc.root!, { fly: true })}>
              Show
            </Button>
          </div>
          <p className="rounded-[10px] border border-line bg-inset px-3 py-2 text-sm text-ink">{rc.chain}</p>
          {rc.ranked.length > 1 && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wider text-muted">Also considered</p>
              <ul className="flex flex-col gap-0.5 text-xs text-muted">
                {rc.ranked.slice(1, 3).map((c) => (
                  <li key={c.id}>
                    <span className="num text-ink">{c.id}</span> {MACHINES[c.id].name}: {c.reasons.join(', ') || 'affected'}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-xs text-muted">A ranking to help you look first, not a certainty. Advisory only.</p>
        </div>
      )}
    </Card>
  );
}
