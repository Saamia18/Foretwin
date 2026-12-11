import { describe, expect, it } from 'vitest';
import { GLOSSARY } from '../content/glossary';
import { LEVEL_DEFS } from './levels';
import { FOLLOW_START, followDone, followSelect, PRODUCT_PATH } from './levels/follow';
import { advance, answer, canAdvance, currentStep, NEW_RUN, quizScore, reach, validateLevel, type LevelDef, type RunState } from './steps';
import { parseTerms, termsIn } from './terms';
import { isOpen, trailNodes } from './trail';

/** Plays a level through: reaches every goal, answers every question (wrong first if asked). */
function complete(level: LevelDef, wrongFirst = false): RunState {
  let s = NEW_RUN;
  for (let guard = 0; !s.finished && guard < 50; guard++) {
    const step = currentStep(level, s)!;
    if (step.kind === 'explore' || step.kind === 'task') for (const g of step.goals) s = reach(level, s, g);
    if (step.kind === 'quiz') step.questions.forEach((q, i) => {
      if (wrongFirst) s = answer(level, s, i, (q.answer + 1) % q.options.length);
      s = answer(level, s, i, q.answer);
    });
    s = advance(level, s);
  }
  return s;
}

describe('level content', () => {
  it.each(Object.values(LEVEL_DEFS))('level $n is well formed: read, explore, task and a three-question quiz last', (level) => {
    expect(validateLevel(level)).toEqual([]);
  });
  it('every [[term]] in the guide text is in the glossary, and the glossary has about ten terms', () => {
    const text = Object.values(LEVEL_DEFS).flatMap((l) => l.steps.map((s) => ('body' in s ? s.body : ''))).join(' ');
    for (const t of termsIn(text)) expect(GLOSSARY[t], t).toBeDefined();
    expect(Object.keys(GLOSSARY).length).toBeGreaterThanOrEqual(10);
  });
  it('never uses words that do not belong in training mode', () => {
    const all = JSON.stringify(LEVEL_DEFS).toLowerCase();
    for (const w of ['game', 'boss', ' xp', 'xp ']) expect(all).not.toContain(w);
  });
});

describe('step engine', () => {
  const level = LEVEL_DEFS[1]!;
  it('read steps advance freely; explore and task steps wait for their goals', () => {
    let s = advance(level, NEW_RUN);
    expect(s.step).toBe(1);
    expect(canAdvance(level, s)).toBe(false);
    expect(advance(level, s)).toBe(s);
    s = reach(level, s, 'link-cut'); // a goal of a later step does not count now
    expect(s.goals).toEqual([]);
    s = reach(level, s, 'followed');
    expect(canAdvance(level, s)).toBe(true);
    expect(reach(level, s, 'followed')).toBe(s);
  });
  it('a quiz needs every answer right; retries are allowed and only first tries are scored', () => {
    const done = complete(level, true);
    expect(done.finished).toBe(true);
    expect(quizScore(level, done)).toEqual({ correct: 0, total: 3, shown: 0, skipped: 0 });
    expect(quizScore(level, complete(level)).correct).toBe(3);
  });
  it('ignores invalid answers and actions after the end', () => {
    const done = complete(level);
    expect(currentStep(level, done)).toBeNull();
    expect(answer(level, done, 0, 1)).toBe(done);
    expect(advance(level, done)).toBe(done);
  });
  it.each(Object.values(LEVEL_DEFS))('level $n can be completed', (l) => {
    expect(complete(l).finished).toBe(true);
  });
});

describe('follow the product', () => {
  it('accepts the stages only in product order, and says which click was wrong', () => {
    expect(PRODUCT_PATH).toEqual(['M1', 'M2', 'M4', 'M5', 'M6', 'M7']);
    let s = followSelect(FOLLOW_START, 'M2');
    expect(s).toEqual({ next: 0, wrong: 'M2' });
    for (const id of PRODUCT_PATH) s = followSelect(s, id);
    expect(followDone(s)).toBe(true);
    expect(followSelect({ next: 2, wrong: null }, 'M1')).toEqual({ next: 2, wrong: null });
    expect(followSelect({ next: 2, wrong: null }, 'M3').wrong).toBe('M3');
  });
});

describe('trail map', () => {
  it('opens all six levels strictly in order', () => {
    expect(trailNodes([]).map((n) => n.status)).toEqual(['available', 'locked', 'locked', 'locked', 'locked', 'locked']);
    expect(trailNodes([1]).map((n) => n.status)).toEqual(['done', 'available', 'locked', 'locked', 'locked', 'locked']);
    expect(trailNodes([1, 2, 3, 4]).map((n) => n.status)).toEqual(['done', 'done', 'done', 'done', 'available', 'locked']);
    expect(trailNodes([1, 2, 3, 4, 5]).map((n) => n.status)).toEqual(['done', 'done', 'done', 'done', 'done', 'available']);
    expect(trailNodes([]).some((n) => n.status === 'soon')).toBe(false);
    expect(isOpen(3, [1])).toBe(false);
    expect(isOpen(6, [1, 2, 3, 4])).toBe(false);
    expect(isOpen(6, [1, 2, 3, 4, 5])).toBe(true);
    // A level already completed stays done even if an earlier one is not.
    expect(trailNodes([1, 3]).find((n) => n.n === 3)!.status).toBe('done');
  });
});

describe('glossary terms', () => {
  it('splits text into plain parts and defined terms', () => {
    const seg = parseTerms('A [[window|windows]] of [[sample]]s and [[unknown]].');
    expect(seg.map((x) => x.text)).toEqual(['A ', 'windows', ' of ', 'sample', 's and ', 'unknown', '.']);
    expect(seg[1]).toMatchObject({ term: 'window', definition: GLOSSARY.window });
    expect('term' in seg[5]!).toBe(false);
  });
});
