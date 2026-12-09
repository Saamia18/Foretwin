import { describe, expect, it } from 'vitest';
import {
  BADGES, completeLevel, currentStreak, EMPTY_PROGRESS, parseProgress, rankOf, nextRank, recordAssessment, updateStreak,
  type AssessmentRecord,
} from './progressRules';

const rec = (over: Partial<AssessmentRecord> = {}): AssessmentRecord => ({
  date: '2026-12-01', score: 72, grade: 'B', missed: 0, unnecessaryStops: 0, outputRatio: 0.8, medianResponse: 14, caughtEarly: 1, ...over,
});

describe('ranks', () => {
  it('starts as Apprentice and climbs with levels and assessments', () => {
    expect(rankOf(EMPTY_PROGRESS).name).toBe('Apprentice');
    expect(nextRank(EMPTY_PROGRESS)!.name).toBe('Technician');
    const passed = recordAssessment(EMPTY_PROGRESS, rec({ grade: 'C' }), '2026-12-01');
    expect(rankOf(passed).name).toBe('Technician');
    const failed = recordAssessment(EMPTY_PROGRESS, rec({ grade: 'D' }), '2026-12-01');
    expect(rankOf(failed).name).toBe('Apprentice');
    let p = passed;
    for (const l of [1, 2, 3, 4]) p = completeLevel(p, l, '2026-12-01');
    expect(rankOf(p).name).toBe('Engineer');
    for (const l of [5, 6]) p = completeLevel(p, l, '2026-12-01');
    expect(rankOf(p).name).toBe('Engineer');
    p = recordAssessment(p, rec({ grade: 'B' }), '2026-12-01');
    expect(rankOf(p).name).toBe('Plant Manager');
    expect(nextRank(p)).toBeNull();
  });
  it('ignores duplicate and out-of-range levels', () => {
    let p = completeLevel(EMPTY_PROGRESS, 1, '2026-12-01');
    p = completeLevel(p, 1, '2026-12-01');
    p = completeLevel(p, 9, '2026-12-01');
    expect(p.levels).toEqual([1]);
  });
});

describe('badges', () => {
  it('has eight, each unique', () => {
    expect(BADGES).toHaveLength(8);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(8);
  });
  it('awards badges from a shift and keeps them', () => {
    const p = recordAssessment(EMPTY_PROGRESS, rec(), '2026-12-01');
    expect(p.badges).toEqual(expect.arrayContaining(['first-shift', 'early-catch', 'clean-sheet']));
    expect(p.badges).not.toContain('top-grade');
    expect(p.badges).not.toContain('steady-line');
    const q = recordAssessment(p, rec({ grade: 'A', missed: 2, caughtEarly: 0, outputRatio: 0.9, medianResponse: 5 }), '2026-12-01');
    expect(q.badges).toEqual(expect.arrayContaining(['first-shift', 'top-grade', 'steady-line']));
    expect(q.badges).not.toContain('quick-response'); // missed faults do not count as quick
    expect(new Set(q.badges).size).toBe(q.badges.length);
  });
  it('awards the streak and full-course badges', () => {
    let p = EMPTY_PROGRESS;
    ['2026-12-01', '2026-12-02', '2026-12-03'].forEach((d, i) => { p = completeLevel(p, i + 1, d); });
    expect(p.badges).toContain('three-days');
    for (const l of [4, 5, 6]) p = completeLevel(p, l, '2026-12-03');
    expect(p.badges).toContain('full-course');
  });
});

describe('streak', () => {
  it('counts consecutive days, keeps the same day, restarts after a gap', () => {
    let s = updateStreak(EMPTY_PROGRESS.streak, '2026-12-30');
    expect(s).toEqual({ count: 1, last: '2026-12-30' });
    s = updateStreak(s, '2026-12-30');
    expect(s.count).toBe(1);
    s = updateStreak(s, '2026-12-31');
    s = updateStreak(s, '2027-01-01');
    expect(s.count).toBe(3);
    expect(updateStreak(s, '2027-01-04').count).toBe(1);
  });
  it('shows a lapsed streak as zero', () => {
    const s = { count: 4, last: '2026-12-01' };
    expect(currentStreak(s, '2026-12-02')).toBe(4);
    expect(currentStreak(s, '2026-12-03')).toBe(0);
    expect(currentStreak({ count: 0, last: null }, '2026-12-03')).toBe(0);
  });
});

describe('storage parsing', () => {
  it('survives missing or malformed data', () => {
    expect(parseProgress(null)).toEqual(EMPTY_PROGRESS);
    expect(parseProgress('not json')).toEqual(EMPTY_PROGRESS);
    expect(parseProgress('{"levels":[1,"x"],"badges":[3,"first-shift"]}')).toMatchObject({ levels: [1], badges: ['first-shift'] });
  });
});
