import { cx } from '../cx';

interface SkeletonProps {
  shape?: 'text' | 'rect' | 'circle';
  className?: string;
  /** Number of text lines (shape="text"). */
  lines?: number;
}

/** Loading placeholder. The shimmer stops under prefers-reduced-motion. */
export function Skeleton({ shape = 'rect', className, lines = 1 }: SkeletonProps) {
  if (shape === 'text') {
    return (
      <div className={cx('space-y-2', className)} aria-hidden>
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className={cx('skeleton h-3 rounded-pill', i === lines - 1 && lines > 1 ? 'w-3/5' : 'w-full')} />
        ))}
      </div>
    );
  }
  return (
    <div
      aria-hidden
      className={cx('skeleton', shape === 'circle' ? 'rounded-pill' : 'rounded-card', className)}
    />
  );
}
