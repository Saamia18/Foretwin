import { describe, expect, it } from 'vitest';
import { gradeFor, median, responseTime, SCORING, scoreShift, type ShiftTotals } from './scoring';

const base: ShiftTotals = {
  bottles: 40000, energyKwh: 400, refBottles: 40000, refEnergyKwh: 400,
  faults: [{ visibleAt: 100, actedAt: 100 }, { visibleAt: 200, actedAt: 190 }], unnecessaryStops: 0,
};

describe('shift scoring', () => {
  it('gives a perfect shift 100 and an A', () => {
    const s = scoreShift(base);
    expect(s.total).toBe(100);
    expect(s.grade).toBe('A');
    expect(s.passed).toBe(true);
    expect(s.responses).toEqual([0, 0]);
  });

  it('measures response from when the problem became visible, and counts acting early as 0', () => {
    expect(responseTime({ visibleAt: 100, actedAt: 130 })).toBe(30);
    expect(responseTime({ visibleAt: 100, actedAt: 80 })).toBe(0);
    expect(responseTime({ visibleAt: null, actedAt: 80 })).toBe(0);
    expect(responseTime({ visibleAt: 100, actedAt: null })).toBeNull();
  });

  it('scores a missed fault as zero response and reports it', () => {
    const s = scoreShift({ ...base, faults: [{ visibleAt: 100, actedAt: null }, { visibleAt: 200, actedAt: 200 }] });
    expect(s.missed).toBe(1);
    expect(s.parts.response).toBeCloseTo(0.5);
    expect(s.total).toBe(Math.round(100 - 100 * SCORING.weights.response * 0.5));
  });

  it('scales response credit down linearly to zero', () => {
    const half = scoreShift({ ...base, faults: [{ visibleAt: 0, actedAt: SCORING.responseZero / 2 }] });
    expect(half.parts.response).toBeCloseTo(0.5);
    const late = scoreShift({ ...base, faults: [{ visibleAt: 0, actedAt: SCORING.responseZero * 3 }] });
    expect(late.parts.response).toBe(0);
  });

  it('rewards output and energy per bottle relative to the fault-free reference', () => {
    const s = scoreShift({ ...base, bottles: 30000, energyKwh: 360 });
    expect(s.parts.output).toBeCloseTo(0.75);
    expect(s.energyPerBottle).toBeCloseTo(0.012);
    expect(s.parts.energy).toBeCloseTo(0.01 / 0.012);
    expect(scoreShift({ ...base, bottles: 50000 }).parts.output).toBe(1);
    expect(scoreShift({ ...base, bottles: 0 }).parts.energy).toBe(0);
  });

  it('takes points off for each unnecessary stop, never below zero', () => {
    expect(scoreShift({ ...base, unnecessaryStops: 2 }).total).toBe(100 - 2 * SCORING.stopPenalty);
    expect(scoreShift({ ...base, bottles: 0, faults: [{ visibleAt: 0, actedAt: null }], unnecessaryStops: 20 }).total).toBe(0);
  });

  it('a shift with no faults gets full response credit', () => {
    expect(scoreShift({ ...base, faults: [] }).parts.response).toBe(1);
  });

  it('maps totals to grades and finds medians', () => {
    expect(gradeFor(85).grade).toBe('A');
    expect(gradeFor(84).grade).toBe('B');
    expect(gradeFor(55).grade).toBe('C');
    expect(gradeFor(54).grade).toBe('D');
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});
