import { Unplug } from 'lucide-react';
import { simClock } from '../live/labels';
import { useLiveSim } from '../liveSim';

/** "Last received 09:10" while the data link is cut, so frozen values are never mistaken for live ones. */
export function StaleNote() {
  const linkUp = useLiveSim((s) => s.linkUp);
  const t = useLiveSim((s) => s.snap.step.plant.t);
  if (linkUp) return null;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-warn-ink">
      <Unplug aria-hidden className="h-3.5 w-3.5" />
      Last received <span className="num">{simClock(t)}</span>
    </span>
  );
}
