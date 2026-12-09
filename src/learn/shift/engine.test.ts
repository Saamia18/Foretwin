import { describe, expect, it } from 'vitest';
import { loadModelsForTest } from '../../ml/models.testutil';
import { planFaults, SHIFT, ShiftRunner } from './engine';

const models = loadModelsForTest();

function play(seed: number, act?: (r: ShiftRunner) => void) {
  const r = new ShiftRunner(seed, models);
  while (!r.done) { act?.(r); r.step(); }
  return r.result();
}

describe('Shift Manager engine', () => {
  it('plans two gradual faults and one sudden stop on three different machines, seeded', () => {
    const p = planFaults(11);
    expect(p.map((f) => f.mode)).toEqual(['gradual', 'gradual', 'sudden']);
    expect(new Set(p.map((f) => f.machine)).size).toBe(3);
    expect(planFaults(11)).toEqual(p);
    expect(planFaults(12)).not.toEqual(p);
    for (const f of p) expect(f.at).toBeLessThan(SHIFT.warm + SHIFT.samples);
  });

  it('a hands-off shift lets every planted fault fail and scores no response', () => {
    const res = play(11);
    expect(res.review.every((r) => r.failedAt !== null)).toBe(true);
    expect(res.score.missed).toBe(3);
    expect(res.bottles).toBeLessThan(res.refBottles);
    expect(res.unnecessaryStops).toBe(0);
  });

  it('acting on each fault when the model warns (or the machine stops) scores better than doing nothing', () => {
    const idle = play(11);
    const serviced = new Set<string>();
    const res = play(11, (r) => {
      for (const f of r.plan) {
        const ml = r.ml(f.machine);
        const warned = ml && (ml.alert === 'warning' || ml.alert === 'critical');
        const stopped = r.state.machines[f.machine].failed;
        if ((warned || stopped) && !serviced.has(f.machine) && r.scheduleMaintenance(f.machine)) serviced.add(f.machine);
      }
    });
    expect(res.score.total).toBeGreaterThan(idle.score.total);
    expect(res.score.missed).toBe(0);
    expect(res.unnecessaryStops).toBe(0);
    expect(res.review.some((r) => r.repairedAt !== null)).toBe(true);
  });

  it('counts stopping a healthy machine as unnecessary', () => {
    const planted = new Set(planFaults(11).map((f) => f.machine));
    const healthy = (['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9'] as const).find((m) => !planted.has(m))!;
    let done = false;
    const res = play(11, (r) => { if (!done) { done = r.stopNow(healthy); } });
    expect(res.unnecessaryStops).toBe(1);
  });

  it('slowing the line lowers output and energy, and is deterministic', () => {
    const a = play(11, (r) => r.setSlow(true));
    const b = play(11, (r) => r.setSlow(true));
    const idle = play(11);
    expect(a.score.total).toBe(b.score.total);
    expect(a.energyKwh).toBeLessThan(idle.energyKwh);
  });

  it.runIf(models)('records what the models flagged for the review', () => {
    const res = play(11);
    expect(res.modelsUsed).toBe(true);
    expect(res.review.some((r) => r.firstWarning !== null || r.firstCritical !== null)).toBe(true);
  });
});
