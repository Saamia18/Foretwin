import { describe, expect, it } from 'vitest';
import { parseRuns, runOf, useLevelRuns } from './levelRuns';
import { LEVEL_DEFS } from './levels';
import { useProgress } from './progress';
import {
  advance, answer, canAdvance, currentStep, hintOpen, NEW_RUN, qKey, quizScore, reach, showAnswer, toggleHint, type LevelDef, type RunState,
} from './steps';

/** Moves to the quiz (reaching every goal on the way). */
function toQuiz(level: LevelDef): RunState {
  let s = NEW_RUN;
  for (let guard = 0; currentStep(level, s)?.kind !== 'quiz' && guard < 50; guard++) {
    const step = currentStep(level, s)!;
    if (step.kind === 'explore' || step.kind === 'task') for (const g of step.goals) s = reach(level, s, g);
    s = advance(level, s);
  }
  return s;
}
const quizOf = (level: LevelDef, s: RunState) => { const st = currentStep(level, s)!; if (st.kind !== 'quiz') throw new Error('not a quiz'); return st; };

describe('quiz hints', () => {
  const all = Object.values(LEVEL_DEFS).flatMap((l) => l.steps.flatMap((s) => (s.kind === 'quiz' ? s.questions.map((q) => ({ n: l.n, q })) : [])));
  it('covers every question in every level', () => { expect(all.length).toBe(Object.keys(LEVEL_DEFS).length * 3); });
  it.each(all)('level $n: "$q.q" has a hint that does not give the correct option away', ({ q }) => {
    expect(q.hint.trim().length).toBeGreaterThan(10);
    expect(q.hint.toLowerCase()).not.toContain(q.options[q.answer]!.toLowerCase());
  });
});

describe.each(Object.values(LEVEL_DEFS))('level $n quiz help', (level) => {
  it('a hint opens once, closes, cannot reopen, and does not change the score', () => {
    const start = toQuiz(level);
    const opened = toggleHint(level, start, 0);
    expect(opened.hints[qKey(start.step, 0)]).toBe('open');
    expect(hintOpen(opened)).toBe(true);
    const closed = toggleHint(level, opened, 0);
    expect(closed.hints[qKey(start.step, 0)]).toBe('closed');
    expect(hintOpen(closed)).toBe(false);
    expect(toggleHint(level, closed, 0)).toBe(closed);
    let s = closed;
    quizOf(level, s).questions.forEach((q, i) => { s = answer(level, s, i, q.answer); });
    expect(quizScore(level, s)).toEqual({ correct: 3, total: 3, shown: 0 });
  });

  it('a shown answer locks the question, scores it as not correct, and the level still completes', () => {
    let s = showAnswer(level, toQuiz(level), 1);
    const key = qKey(s.step, 1);
    expect(s.shown).toEqual([key]);
    const q1 = quizOf(level, s).questions[1]!;
    expect(answer(level, s, 1, q1.answer)).toBe(s); // locked
    expect(showAnswer(level, s, 1)).toBe(s);
    expect(toggleHint(level, s, 1)).toBe(s);
    quizOf(level, s).questions.forEach((q, i) => { if (i !== 1) s = answer(level, s, i, q.answer); });
    expect(canAdvance(level, s)).toBe(true);
    s = advance(level, s);
    expect(s.finished).toBe(true);
    expect(quizScore(level, s)).toEqual({ correct: 2, total: 3, shown: 1 });
  });

  it('showing the answer after a correct answer does nothing, and closes an open hint', () => {
    const start = toQuiz(level);
    const q0 = quizOf(level, start).questions[0]!;
    const right = answer(level, start, 0, q0.answer);
    expect(showAnswer(level, right, 0)).toBe(right);
    const shown = showAnswer(level, toggleHint(level, start, 2), 2);
    expect(shown.hints[qKey(start.step, 2)]).toBe('closed');
  });
});

describe('level runs store with quiz help', () => {
  it('restart clears hints and shown answers; completion is recorded after Show answer', () => {
    const level = LEVEL_DEFS[1]!;
    const st = useLevelRuns.getState();
    st.restart(1);
    level.steps.forEach((step) => {
      if (step.kind === 'explore' || step.kind === 'task') step.goals.forEach((g) => st.reach(1, g));
      if (step.kind === 'quiz') { st.toggleHint(1, 0); step.questions.forEach((_, i) => st.showAnswer(1, i)); }
      st.next(1);
    });
    const run = runOf(useLevelRuns.getState().runs, 1);
    expect(run.finished).toBe(true);
    expect(quizScore(level, run)).toEqual({ correct: 0, total: 3, shown: 3 });
    expect(useProgress.getState().progress.levels).toContain(1);
    st.restart(1);
    const fresh = runOf(useLevelRuns.getState().runs, 1);
    expect(fresh.hints).toEqual({});
    expect(fresh.shown).toEqual([]);
  });
});

describe('saved progress', () => {
  it('old saves without hints or shown still load, with empty help state', () => {
    const old = JSON.stringify({ 1: { step: 2, goals: ['a'], answers: { '4-0': 1 }, firstTry: { '4-0': 1 }, finished: false } });
    const runs = parseRuns(old);
    expect(runs[1]).toMatchObject({ step: 2, goals: ['a'], answers: { '4-0': 1 }, hints: {}, shown: [], finished: false });
  });

  it('new saves round-trip, and junk values are dropped', () => {
    const run: RunState = { ...NEW_RUN, step: 1, hints: { '4-0': 'closed', '4-1': 'open' }, shown: ['4-2'] };
    expect(parseRuns(JSON.stringify({ 1: run }))[1]).toEqual(run);
    const junk = parseRuns(JSON.stringify({ 1: { step: 0, hints: { '4-0': 'maybe' }, shown: 'x' }, 99: { step: 0 } }));
    expect(junk[1]).toMatchObject({ hints: {}, shown: [] });
    expect(junk[99]).toBeUndefined();
    expect(parseRuns('not json')).toEqual({});
    expect(parseRuns(null)).toEqual({});
  });
});
