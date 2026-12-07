import type { ReactNode } from 'react';
import { cx } from '../cx';
import { StatusBadge } from './StatusBadge';
import type { StatusLevel } from './status';

interface StatTileProps {
  label: string;
  value: string;
  unit?: string;
  status?: StatusLevel;
  /** Small secondary line, e.g. "nominal 62 C". */
  hint?: ReactNode;
  /** Usually a Sparkline. */
  chart?: ReactNode;
  className?: string;
}

export function StatTile({ label, value, unit, status, hint, chart, className }: StatTileProps) {
  return (
    <div className={cx('flex min-w-0 flex-col gap-2 rounded-card border border-line bg-panel p-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <p className="text-sm text-muted">{label}</p>
        {status && <StatusBadge level={status} size="sm" />}
      </div>
      <p className="num text-xl leading-none text-ink">
        {value}
        {unit && <span className="ml-1 text-sm text-muted">{unit}</span>}
      </p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {chart}
    </div>
  );
}
