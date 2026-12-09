import { useEffect, useState } from 'react';
import { Unplug } from 'lucide-react';
import { cx } from '../cx';
import { mmss } from '../live/labels';
import { useLiveSim } from '../liveSim';

/** "Stale for 00:12" while the data link is cut; renders nothing while it is up. Ticks once a second. */
export function StaleBadge({ className }: { className?: string }) {
  const since = useLiveSim((s) => s.staleSince);
  const [, tick] = useState(0);
  useEffect(() => {
    if (since === null) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [since]);
  if (since === null) return null;
  const secs = (performance.now() - since) / 1000;
  return (
    <span
      role="status"
      className={cx('inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-pill border border-warn/60 bg-warn-tint px-2.5 text-xs font-medium text-warn-ink', className)}
    >
      <Unplug aria-hidden className="h-3.5 w-3.5" strokeWidth={2.25} />
      Stale for <span className="num">{mmss(secs)}</span>
    </span>
  );
}
