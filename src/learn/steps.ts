/**
 * Training-mode step engine. A level is data: read, explore, task and quiz steps. Explore and
 * task steps finish when their goals are reached (reported by the level's widgets); a quiz
 * finishes when every question has been answered correctly (retries allowed, first tries scored).
 * Pure: the store in levelRuns.ts persists RunState.
 */
import type { ReferenceId } from '../content/references';

export interface Question {
  q: string;
  options: readonly string[];
  answer: number;
  /** One or two sentences, shown after answering. */
  explain: string;
}

interface Base { title: string; body: string }
export type Step =
  | (Base & { kind: 'read' })
  | (Base & { kind: 'explore' | 'task'; goals: readonly string[]; widget: string })
  | { kind: 'quiz'; title: string; questions: readonly Question[] };

export interface LevelDef {
  n: number;
  title: string;
  summary: string;
  steps: readonly Step[];
  recap: readonly string[];
  hood: { method: readonly string[]; reference: ReferenceId };
}

export interface RunState {
  step: number;
  goals: string[];
  /** Latest choice per question, key "step-question". */
  answers: Record<string, number>;
  /** First choice per question, for the quiz score. */
  firstTry: Record<string, number>;
  finished: boolean;
}

export const NEW_RUN: RunState = { step: 0, goals: [], answers: {}, firstTry: {}, finished: false };

export const qKey = (step: number, q: number) => `${step}-${q}`;

export function currentStep(level: LevelDef, s: RunState): Step | null {
  return s.finished ? null : (level.steps[s.step] ?? null);
}

export function canAdvance(level: LevelDef, s: RunState): boolean {
  const step = currentStep(level, s);
  if (!step) return false;
  if (step.kind === 'read') return true;
  if (step.kind === 'quiz') return step.questions.every((q, i) => s.answers[qKey(s.step, i)] === q.answer);
  return step.goals.every((g) => s.goals.includes(g));
}

export function advance(level: LevelDef, s: RunState): RunState {
  if (!canAdvance(level, s)) return s;
  const next = s.step + 1;
  return next >= level.steps.length ? { ...s, finished: true } : { ...s, step: next };
}

/** A widget reports a goal. Goals only count for the step that is showing. */
export function reach(level: LevelDef, s: RunState, goal: string): RunState {
  const step = currentStep(level, s);
  if (!step || step.kind === 'read' || step.kind === 'quiz' || !step.goals.includes(goal) || s.goals.includes(goal)) return s;
  return { ...s, goals: [...s.goals, goal] };
}

export function answer(level: LevelDef, s: RunState, q: number, choice: number): RunState {
  const step = currentStep(level, s);
  if (!step || step.kind !== 'quiz' || !step.questions[q] || choice < 0 || choice >= step.questions[q]!.options.length) return s;
  const key = qKey(s.step, q);
  return { ...s, answers: { ...s.answers, [key]: choice }, firstTry: key in s.firstTry ? s.firstTry : { ...s.firstTry, [key]: choice } };
}

/** Questions answered correctly at the first try, out of all quiz questions in the level. */
export function quizScore(level: LevelDef, s: RunState): { correct: number; total: number } {
  let correct = 0, total = 0;
  level.steps.forEach((step, i) => {
    if (step.kind !== 'quiz') return;
    step.questions.forEach((q, j) => { total++; if (s.firstTry[qKey(i, j)] === q.answer) correct++; });
  });
  return { correct, total };
}

/** Steps of each kind a level must contain (read, explore, task, quiz), checked by tests. */
export function validateLevel(level: LevelDef): string[] {
  const errs: string[] = [];
  for (const k of ['read', 'explore', 'task', 'quiz'] as const) if (!level.steps.some((s) => s.kind === k)) errs.push(`no ${k} step`);
  for (const s of level.steps) if (s.kind === 'quiz') {
    if (s.questions.length !== 3) errs.push(`quiz "${s.title}" has ${s.questions.length} questions`);
    for (const q of s.questions) if (q.answer < 0 || q.answer >= q.options.length) errs.push(`bad answer index in "${q.q}"`);
  }
  if (level.steps[level.steps.length - 1]?.kind !== 'quiz') errs.push('last step is not the quiz');
  return errs;
}
