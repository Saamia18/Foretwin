/**
 * Training-mode progress rules: ranks from completed levels and assessments, eight badges and
 * a daily streak. Pure, so they are unit-tested; the store in progress.ts persists the state.
 */
import type { Grade } from './shift/scoring';

export const LEVEL_COUNT = 6;

export interface AssessmentRecord {
  date: string;
  score: number;
  grade: Grade;
  missed: number;
  unnecessaryStops: number;
  outputRatio: number;
  medianResponse: number | null;
  /** Gradual faults serviced before they failed. */
  caughtEarly: number;
}

export interface Progress {
  /** Completed level numbers, 1 to 6. */
  levels: number[];
  assessments: AssessmentRecord[];
  badges: string[];
  streak: { count: number; last: string | null };
}

export const EMPTY_PROGRESS: Progress = { levels: [], assessments: [], badges: [], streak: { count: 0, last: null } };

export type RankName = 'Apprentice' | 'Technician' | 'Engineer' | 'Plant Manager';

const GRADE_ORDER: Grade[] = ['D', 'C', 'B', 'A'];
const atLeast = (g: Grade | null, min: Grade) => g !== null && GRADE_ORDER.indexOf(g) >= GRADE_ORDER.indexOf(min);

export function bestGrade(p: Progress): Grade | null {
  let best: Grade | null = null;
  for (const a of p.assessments) if (!best || GRADE_ORDER.indexOf(a.grade) > GRADE_ORDER.indexOf(best)) best = a.grade;
  return best;
}

export const RANKS: readonly { name: RankName; need: string; test: (levels: number, best: Grade | null) => boolean }[] = [
  { name: 'Apprentice', need: 'Where everyone starts.', test: () => true },
  { name: 'Technician', need: 'Complete two levels or pass the assessment (grade C or better).', test: (l, g) => l >= 2 || atLeast(g, 'C') },
  { name: 'Engineer', need: 'Complete four levels and pass the assessment, or complete all six levels.', test: (l, g) => (l >= 4 && atLeast(g, 'C')) || l >= LEVEL_COUNT },
  { name: 'Plant Manager', need: 'Complete all six levels and reach grade B or better in the assessment.', test: (l, g) => l >= LEVEL_COUNT && atLeast(g, 'B') },
];

export function rankIndex(p: Progress): number {
  const l = new Set(p.levels.filter((n) => n >= 1 && n <= LEVEL_COUNT)).size;
  const g = bestGrade(p);
  let i = 0;
  RANKS.forEach((r, k) => { if (r.test(l, g)) i = k; });
  return i;
}

export const rankOf = (p: Progress) => RANKS[rankIndex(p)]!;
export const nextRank = (p: Progress) => RANKS[rankIndex(p) + 1] ?? null;

export interface Badge { id: string; name: string; how: string; earned: (p: Progress) => boolean }

export const BADGES: readonly Badge[] = [
  { id: 'first-shift', name: 'First shift', how: 'Complete the Shift Manager assessment.', earned: (p) => p.assessments.length > 0 },
  { id: 'early-catch', name: 'Early catch', how: 'Service a gradual fault before it fails.', earned: (p) => p.assessments.some((a) => a.caughtEarly > 0) },
  { id: 'clean-sheet', name: 'Clean sheet', how: 'Finish a shift with no missed faults and no unnecessary stops.', earned: (p) => p.assessments.some((a) => a.missed === 0 && a.unnecessaryStops === 0) },
  { id: 'steady-line', name: 'Steady line', how: 'Keep output at 85 % or more of a fault-free shift.', earned: (p) => p.assessments.some((a) => a.outputRatio >= 0.85) },
  { id: 'quick-response', name: 'Quick response', how: 'Median response of 10 samples or less in a shift.', earned: (p) => p.assessments.some((a) => a.medianResponse !== null && a.medianResponse <= 10 && a.missed === 0) },
  { id: 'top-grade', name: 'Top grade', how: 'Reach grade A in the assessment.', earned: (p) => p.assessments.some((a) => a.grade === 'A') },
  { id: 'three-days', name: 'Three days running', how: 'Practise on three days in a row.', earned: (p) => p.streak.count >= 3 },
  { id: 'full-course', name: 'Full course', how: 'Complete all six levels.', earned: (p) => new Set(p.levels).size >= LEVEL_COUNT },
];

/** Badge ids earned now that were not stored before. Badges, once earned, are kept. */
export function newBadges(p: Progress): string[] {
  return BADGES.filter((b) => !p.badges.includes(b.id) && b.earned(p)).map((b) => b.id);
}

/** Local calendar date as YYYY-MM-DD. */
export function dayKey(d: Date): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

function daysBetween(a: string, b: string): number {
  const [ya, ma, da] = a.split('-').map(Number) as [number, number, number];
  const [yb, mb, db] = b.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86_400_000);
}

/** Streak after activity on `today`: same day keeps it, the next day adds one, a gap restarts at 1. */
export function updateStreak(s: Progress['streak'], today: string): Progress['streak'] {
  if (!s.last) return { count: 1, last: today };
  const gap = daysBetween(s.last, today);
  if (gap <= 0) return { count: Math.max(1, s.count), last: gap < 0 ? s.last : today };
  return { count: gap === 1 ? s.count + 1 : 1, last: today };
}

/** The streak as shown today: it lapses once a whole day has passed without practice. */
export function currentStreak(s: Progress['streak'], today: string): number {
  if (!s.last) return 0;
  return daysBetween(s.last, today) <= 1 ? s.count : 0;
}

function withBadges(p: Progress): Progress {
  return { ...p, badges: [...p.badges, ...newBadges(p)] };
}

export function recordAssessment(p: Progress, rec: AssessmentRecord, today: string): Progress {
  return withBadges({ ...p, assessments: [...p.assessments, rec].slice(-20), streak: updateStreak(p.streak, today) });
}

export function completeLevel(p: Progress, level: number, today: string): Progress {
  if (level < 1 || level > LEVEL_COUNT) return p;
  const levels = p.levels.includes(level) ? p.levels : [...p.levels, level].sort((a, b) => a - b);
  return withBadges({ ...p, levels, streak: updateStreak(p.streak, today) });
}

/** Defensive parse of stored progress: anything malformed falls back to empty fields. */
export function parseProgress(raw: string | null): Progress {
  if (!raw) return EMPTY_PROGRESS;
  try {
    const v = JSON.parse(raw) as Partial<Progress>;
    return {
      levels: Array.isArray(v.levels) ? v.levels.filter((n): n is number => typeof n === 'number') : [],
      assessments: Array.isArray(v.assessments) ? v.assessments.filter((a) => a && typeof a.score === 'number' && typeof a.grade === 'string') : [],
      badges: Array.isArray(v.badges) ? v.badges.filter((b): b is string => typeof b === 'string') : [],
      streak: v.streak && typeof v.streak.count === 'number' ? { count: v.streak.count, last: typeof v.streak.last === 'string' ? v.streak.last : null } : EMPTY_PROGRESS.streak,
    };
  } catch {
    return EMPTY_PROGRESS;
  }
}
