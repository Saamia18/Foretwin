import { FlaskConical } from 'lucide-react';
import { cx } from '../cx';

/** Always visible. Every screen must say the data is simulated. */
export function SimulatedPill({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-pill border border-warn/60 bg-warn-tint px-2.5 text-xs font-medium text-warn-ink',
        className,
      )}
    >
      <FlaskConical aria-hidden className="h-3.5 w-3.5" strokeWidth={2.25} />
      All data is simulated
    </span>
  );
}
