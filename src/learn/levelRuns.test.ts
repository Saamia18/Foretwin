import { describe, expect, it } from 'vitest';
import { runOf, useLevelRuns } from './levelRuns';
import { LEVEL_DEFS } from './levels';
import { useProgress } from './progress';
import { isOpen } from './trail';

describe('level runs store', () => {
  it('completing Level 1 records it in progress and opens Level 2; restart starts over', () => {
    const level = LEVEL_DEFS[1]!;
    const st = useLevelRuns.getState();
    level.steps.forEach((step) => {
      if (step.kind === 'explore' || step.kind === 'task') step.goals.forEach((g) => st.reach(1, g));
      if (step.kind === 'quiz') step.questions.forEach((q, i) => st.answer(1, i, q.answer));
      st.next(1);
    });
    expect(runOf(useLevelRuns.getState().runs, 1).finished).toBe(true);
    expect(useProgress.getState().progress.levels).toContain(1);
    expect(isOpen(2, useProgress.getState().progress.levels)).toBe(true);
    st.restart(1);
    expect(runOf(useLevelRuns.getState().runs, 1).step).toBe(0);
    expect(useProgress.getState().progress.levels).toContain(1); // completion is kept
  });
});
