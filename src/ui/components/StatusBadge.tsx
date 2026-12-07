import { cx } from '../cx';
import { STATUS, type StatusLevel } from './status';

interface StatusBadgeProps {
  level: StatusLevel;
  size?: 'sm' | 'md';
  /** Overrides the default label (e.g. "Bearing wear"). The level word is still announced. */
  label?: string;
  /** Icon only (the icon shape still differs per level); the label stays available to screen readers. */
  iconOnly?: boolean;
  className?: string;
}

export function StatusBadge({ level, size = 'md', label, iconOnly = false, className }: StatusBadgeProps) {
  const s = STATUS[level];
  const Icon = s.icon;
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border font-medium',
        size === 'sm' ? 'h-6 px-2 text-xs' : 'h-7 px-2.5 text-sm',
        s.badge,
        className,
      )}
    >
      <Icon aria-hidden className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} strokeWidth={2.25} />
      {iconOnly ? <span className="sr-only">{label ?? s.label}</span> : (label ?? s.label)}
      {label && <span className="sr-only"> ({s.label})</span>}
    </span>
  );
}
