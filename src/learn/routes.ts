/**
 * Training-mode routes, shared by the real Learn links and the Demo Mode tour so they cannot drift
 * apart, and the rule that picks which Learn view to show. Pure.
 */

/** The trail (training-mode overview). */
export const LEARN_HASH = '#/learn';

/** Opens level n with its guide card and steps. */
export const levelHash = (n: number): string => `${LEARN_HASH}/${n}`;

export type ShiftPhaseLike = 'intro' | 'briefing' | 'loading' | 'running' | 'paused' | 'done';
export type LearnView = 'level' | 'briefing' | 'shift' | 'result' | 'overview';

/**
 * Which Learn view to render. An open level in the URL always wins, so a level link never lands on
 * a paused shift's bare 3D scene (the shift stays paused and comes back on the trail).
 */
export function learnView(phase: ShiftPhaseLike, levelInUrl: number | null, levelOpen: boolean): LearnView {
  if (levelInUrl !== null && levelOpen) return 'level';
  if (phase === 'briefing') return 'briefing';
  if (phase === 'loading' || phase === 'running' || phase === 'paused') return 'shift';
  if (phase === 'done') return 'result';
  return 'overview';
}
