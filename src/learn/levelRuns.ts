/** Where each level is up to (step, goals, answers), persisted in localStorage inside try/catch. */
import { create } from 'zustand';
import { LEVEL_DEFS } from './levels';
import { useProgress } from './progress';
import { advance, answer, NEW_RUN, reach, showAnswer, skipQuestion, toggleHint, unskipQuestion, type RunState } from './steps';

const KEY = 'foretwin.levels';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Parses saved runs. Fields added later (hints, shown, skipped) default to empty, so older saves still load. */
export function parseRuns(raw: string | null): Record<number, RunState> {
  try {
    const v = JSON.parse(raw ?? '{}') as Record<string, Partial<RunState>>;
    const out: Record<number, RunState> = {};
    if (!isObj(v)) return out;
    for (const [k, r] of Object.entries(v)) {
      const n = Number(k);
      if (!LEVEL_DEFS[n] || typeof r?.step !== 'number') continue;
      const hints = isObj(r.hints) ? Object.fromEntries(Object.entries(r.hints).filter(([, h]) => h === 'open' || h === 'closed')) as RunState['hints'] : {};
      out[n] = {
        ...NEW_RUN, ...r,
        step: Math.min(Math.max(0, r.step), LEVEL_DEFS[n]!.steps.length - 1),
        goals: Array.isArray(r.goals) ? r.goals : [],
        answers: isObj(r.answers) ? r.answers : {},
        firstTry: isObj(r.firstTry) ? r.firstTry : {},
        hints,
        shown: Array.isArray(r.shown) ? r.shown.filter((x): x is string => typeof x === 'string') : [],
        skipped: Array.isArray(r.skipped) ? r.skipped.filter((x): x is string => typeof x === 'string') : [],
      } as RunState;
    }
    return out;
  } catch {
    return {};
  }
}

function read(): Record<number, RunState> {
  try {
    return parseRuns(window.localStorage.getItem(KEY));
  } catch {
    return {};
  }
}

function write(runs: Record<number, RunState>) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(runs));
  } catch {
    /* storage unavailable: keep in memory only */
  }
}

interface LevelRunsState {
  runs: Record<number, RunState>;
  reach: (n: number, goal: string) => void;
  answer: (n: number, q: number, choice: number) => void;
  toggleHint: (n: number, q: number) => void;
  showAnswer: (n: number, q: number) => void;
  skip: (n: number, q: number) => void;
  unskip: (n: number, q: number) => void;
  /** Moves on; returns true when this finished the level. */
  next: (n: number) => boolean;
  back: (n: number) => void;
  restart: (n: number) => void;
}

export const runOf = (runs: Record<number, RunState>, n: number) => runs[n] ?? NEW_RUN;

export const useLevelRuns = create<LevelRunsState>((set, get) => {
  const update = (n: number, f: (s: RunState) => RunState) => {
    const level = LEVEL_DEFS[n];
    if (!level) return;
    const before = runOf(get().runs, n);
    const after = f(before);
    if (after === before) return;
    const runs = { ...get().runs, [n]: after };
    set({ runs });
    write(runs);
  };
  return {
    runs: typeof window === 'undefined' ? {} : read(),
    reach: (n, goal) => update(n, (s) => reach(LEVEL_DEFS[n]!, s, goal)),
    answer: (n, q, c) => update(n, (s) => answer(LEVEL_DEFS[n]!, s, q, c)),
    toggleHint: (n, q) => update(n, (s) => toggleHint(LEVEL_DEFS[n]!, s, q)),
    showAnswer: (n, q) => update(n, (s) => showAnswer(LEVEL_DEFS[n]!, s, q)),
    skip: (n, q) => update(n, (s) => skipQuestion(LEVEL_DEFS[n]!, s, q)),
    unskip: (n, q) => update(n, (s) => unskipQuestion(LEVEL_DEFS[n]!, s, q)),
    next: (n) => {
      update(n, (s) => advance(LEVEL_DEFS[n]!, s));
      const done = runOf(get().runs, n).finished;
      if (done) useProgress.getState().completeLevel(n);
      return done;
    },
    back: (n) => update(n, (s) => (s.step > 0 && !s.finished ? { ...s, step: s.step - 1 } : s)),
    restart: (n) => update(n, () => NEW_RUN),
  };
});
