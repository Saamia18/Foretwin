import { describe, expect, it } from 'vitest';
import { useProgress } from './progress';
import { rankOf } from './progressRules';
import { ShiftRunner } from './shift/engine';

describe('progress store', () => {
  it('records a finished shift: rank and badges update (storage unavailable is tolerated)', () => {
    const r = new ShiftRunner(21, null);
    const serviced = new Set<string>();
    while (!r.done) {
      for (const f of r.plan) if (r.state.t >= f.at && !serviced.has(f.machine) && r.stopNow(f.machine)) serviced.add(f.machine);
      r.step();
    }
    const res = r.result();
    const s = res.score;
    const earned = useProgress.getState().recordShift({
      date: '2026-12-09', score: s.total, grade: s.grade, missed: s.missed, unnecessaryStops: res.unnecessaryStops,
      outputRatio: s.parts.output, medianResponse: s.medianResponse, caughtEarly: 0,
    });
    const p = useProgress.getState().progress;
    expect(p.assessments).toHaveLength(1);
    expect(earned).toContain('first-shift');
    expect(p.streak.count).toBe(1);
    expect(rankOf(p).name).toBe(s.passed ? 'Technician' : 'Apprentice');
  });
});
