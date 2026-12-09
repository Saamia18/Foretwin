import { Ban, CircleDashed, CirclePause, OctagonX, Play, type LucideIcon } from 'lucide-react';
import type { RunState } from '../../sim/types';
import { cx } from '../cx';
import { RUN_STATE_WORD } from '../live/labels';

const STYLE: Record<RunState, { icon: LucideIcon; cls: string }> = {
  running: { icon: Play, cls: 'bg-ok-tint text-ok-ink border-ok/40' },
  starved: { icon: CircleDashed, cls: 'bg-warn-tint text-warn-ink border-warn/60 border-dashed' },
  blocked: { icon: Ban, cls: 'bg-warn-tint text-warn-ink border-warn/60' },
  tripped: { icon: CirclePause, cls: 'bg-inset text-ink border-muted/50' },
  failed: { icon: OctagonX, cls: 'bg-crit-tint text-crit-ink border-crit/50' },
};

/** Run state in words with its own icon (never colour alone). */
export function RunStatePill({ state, className }: { state: RunState; className?: string }) {
  const { icon: Icon, cls } = STYLE[state];
  return (
    <span className={cx('inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-pill border px-2 text-xs font-medium', cls, className)}>
      <Icon aria-hidden className="h-3 w-3" strokeWidth={2.5} />
      {RUN_STATE_WORD[state]}
    </span>
  );
}
