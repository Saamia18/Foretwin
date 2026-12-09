/** Runs the demo timeline: which steps fall due between two times, and a runner-agnostic executor. */
import type { DemoAction, DemoStep } from './script';

/** Steps with prev < at <= now, in order (at = 0 counts from prev < 0). */
export function dueSteps(steps: readonly DemoStep[], prev: number, now: number): DemoStep[] {
  return steps.filter((s) => s.at > prev && s.at <= now);
}

/** What a runner must provide. Every method is safe to call in any order. */
export interface DemoEnv {
  perform(action: DemoAction): void;
}

export function runDue(steps: readonly DemoStep[], prev: number, now: number, env: DemoEnv): DemoStep[] {
  const due = dueSteps(steps, prev, now);
  for (const s of due) env.perform(s.run);
  return due;
}
