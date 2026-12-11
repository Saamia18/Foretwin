/**
 * Training-mode step engine. A level is data: read, explore, task and quiz steps. Explore and
 * task steps finish when their goals are reached (reported by the level's widgets); a quiz
 * finishes when every question has been answered correctly, skipped or had its answer shown (retries
 * allowed; first tries scored; a skipped or shown answer never counts as correct; hints do not affect
 * the score).
 * Pure: the store in levelRuns.ts persists RunState.
 */
import type { ReferenceId } from '../content/references';

export interface Question {
  q: string;
  options: readonly string[];
  answer: number;
  /** One or two sentences, shown after answering. */
  explain: string;
  /** A nudge towards the answer that does not state it. */
  hint: string;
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
  /** Hints used, by question key: open (showing) or closed. Once used, a hint cannot be used again. */
  hints: Record<string, 'open' | 'closed'>;
  /** Questions whose answer was shown (locked, scored as not correct). */
  shown: string[];
  /** Questions skipped (left unanswered, scored as not correct). A skipped question can be reopened. */
  skipped: string[];
  finished: boolean;
}

export const NEW_RUN: RunState = { step: 0, goals: [], answers: {}, firstTry: {}, hints: {}, shown: [], skipped: [], finished: false };

export const qKey = (step: number, q: number) => `${step}-${q}`;

export function currentStep(level: LevelDef, s: RunState): Step | null {
  return s.finished ? null : (level.steps[s.step] ?? null);
}

export function canAdvance(level: LevelDef, s: RunState): boolean {
  const step = currentStep(level, s);
  if (!step) return false;
  if (step.kind === 'read') return true;
  if (step.kind === 'quiz') return step.questions.every((q, i) => isSettled(q, s, qKey(s.step, i)));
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

/** A question is settled once it is answered correctly, skipped or its answer was shown; its Hint, Skip and Show answer buttons then go. */
export function isSettled(q: Question, s: RunState, key: string): boolean {
  return s.answers[key] === q.answer || s.shown.includes(key) || s.skipped.includes(key);
}

/** The current quiz question q, or null if there is none or it is already settled. */
function openQuestion(level: LevelDef, s: RunState, q: number): Question | null {
  const step = currentStep(level, s);
  const question = step?.kind === 'quiz' ? step.questions[q] : undefined;
  return question && !isSettled(question, s, qKey(s.step, q)) ? question : null;
}

export function answer(level: LevelDef, s: RunState, q: number, choice: number): RunState {
  const step = currentStep(level, s);
  if (!step || step.kind !== 'quiz' || !step.questions[q] || choice < 0 || choice >= step.questions[q]!.options.length) return s;
  const key = qKey(s.step, q);
  if (s.shown.includes(key) || s.skipped.includes(key)) return s;
  return { ...s, answers: { ...s.answers, [key]: choice }, firstTry: key in s.firstTry ? s.firstTry : { ...s.firstTry, [key]: choice } };
}

/** Opens the hint (first use) or closes it. A closed hint stays used and does not reopen. */
export function toggleHint(level: LevelDef, s: RunState, q: number): RunState {
  if (!openQuestion(level, s, q)) return s;
  const key = qKey(s.step, q);
  const now = s.hints[key];
  if (now === 'closed') return s;
  return { ...s, hints: { ...s.hints, [key]: now === 'open' ? 'closed' : 'open' } };
}

/** The hints with this question's hint closed, if it was open. */
function closeHint(s: RunState, key: string): RunState['hints'] {
  return s.hints[key] === 'open' ? { ...s.hints, [key]: 'closed' } : s.hints;
}

/** True when question q of the current quiz is skipped. */
function isSkipped(level: LevelDef, s: RunState, q: number): boolean {
  const step = currentStep(level, s);
  return step?.kind === 'quiz' && !!step.questions[q] && s.skipped.includes(qKey(s.step, q));
}

/**
 * Reveals the answer: the question locks, counts as not correct, and the quiz can still be finished.
 * Also works on a skipped question (it becomes shown instead).
 */
export function showAnswer(level: LevelDef, s: RunState, q: number): RunState {
  const skipped = isSkipped(level, s, q);
  if (!skipped && !openQuestion(level, s, q)) return s;
  const key = qKey(s.step, q);
  return { ...s, shown: [...s.shown, key], skipped: s.skipped.filter((k) => k !== key), hints: closeHint(s, key) };
}

/** Skips the question: left unanswered, counts as not correct, and the quiz can still be finished. */
export function skipQuestion(level: LevelDef, s: RunState, q: number): RunState {
  if (!openQuestion(level, s, q)) return s;
  const key = qKey(s.step, q);
  return { ...s, skipped: [...s.skipped, key], hints: closeHint(s, key) };
}

/** Reopens a skipped question so it can be answered (first tries still count as before). */
export function unskipQuestion(level: LevelDef, s: RunState, q: number): RunState {
  if (!isSkipped(level, s, q)) return s;
  const key = qKey(s.step, q);
  return { ...s, skipped: s.skipped.filter((k) => k !== key) };
}

/** True while a hint is showing on the current step (the guide looks thoughtful). */
export function hintOpen(s: RunState): boolean {
  return Object.entries(s.hints).some(([k, v]) => v === 'open' && k.startsWith(`${s.step}-`));
}

/** Questions answered correctly at the first try (skipped or shown answers never count), out of all quiz questions in the level. */
export function quizScore(level: LevelDef, s: RunState): { correct: number; total: number; shown: number; skipped: number } {
  let correct = 0, total = 0, shown = 0, skipped = 0;
  level.steps.forEach((step, i) => {
    if (step.kind !== 'quiz') return;
    step.questions.forEach((q, j) => {
      const key = qKey(i, j);
      total++;
      if (s.shown.includes(key)) shown++;
      else if (s.skipped.includes(key)) skipped++;
      else if (s.firstTry[key] === q.answer) correct++;
    });
  });
  return { correct, total, shown, skipped };
}

/** Steps of each kind a level must contain (read, explore, task, quiz), checked by tests. */
export function validateLevel(level: LevelDef): string[] {
  const errs: string[] = [];
  for (const k of ['read', 'explore', 'task', 'quiz'] as const) if (!level.steps.some((s) => s.kind === k)) errs.push(`no ${k} step`);
  for (const s of level.steps) if (s.kind === 'quiz') {
    if (s.questions.length !== 3) errs.push(`quiz "${s.title}" has ${s.questions.length} questions`);
    for (const q of s.questions) {
      if (q.answer < 0 || q.answer >= q.options.length) errs.push(`bad answer index in "${q.q}"`);
      if (!q.hint.trim()) errs.push(`no hint for "${q.q}"`);
      else if (q.options[q.answer] && q.hint.toLowerCase().includes(q.options[q.answer]!.toLowerCase())) errs.push(`hint gives away the answer to "${q.q}"`);
    }
  }
  if (level.steps[level.steps.length - 1]?.kind !== 'quiz') errs.push('last step is not the quiz');
  return errs;
}
