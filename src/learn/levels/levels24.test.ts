import { describe, expect, it } from 'vitest';
import { CHANNEL_SPECS } from '../../sim/config';
import { buildTrend, COST, maintenanceCost, maintenanceScore, PREDICT } from './predict';
import { applyFixes, buildSignal, CLEAN_TARGET, cleaningScore, fillGaps, removeSpikes, signalError, SIGNAL_SEED, smooth } from './signal';

describe('level 2 fixes', () => {
  it('fill gaps by straight lines, and hold the nearest value at the edges', () => {
    expect(fillGaps([1, Number.NaN, Number.NaN, 4])).toEqual([1, 2, 3, 4]);
    expect(fillGaps([Number.NaN, 2, Number.NaN])).toEqual([2, 2, 2]);
  });
  it('remove a spike but leave ordinary readings alone', () => {
    const xs = [1, 1.02, 0.98, 1.01, 9, 0.99, 1.03, 1, 0.97];
    const out = removeSpikes(xs);
    expect(out[4]).toBeCloseTo(1, 1);
    expect(out.filter((_, i) => i !== 4)).toEqual(xs.filter((_, i) => i !== 4));
  });
  it('smooth with a centred moving average that skips missing readings', () => {
    expect(smooth([0, 0, 5, 0, 0])[2]).toBeCloseTo(1);
    expect(smooth([1, Number.NaN, 3])[1]).toBe(2);
  });
});

describe('level 2 scoring', () => {
  const sig = buildSignal(SIGNAL_SEED);
  it('builds a known clean signal with injected gaps and spikes', () => {
    expect(sig.raw).toHaveLength(sig.clean.length);
    expect(sig.gaps).toHaveLength(3);
    expect(sig.spikes).toHaveLength(5);
    for (const [a, b] of sig.gaps) for (let i = a; i <= b; i++) expect(Number.isNaN(sig.raw[i])).toBe(true);
    expect(sig.clean.every(Number.isFinite)).toBe(true);
    expect(buildSignal(SIGNAL_SEED).raw).toEqual(sig.raw);
  });
  it('scores error reduction against the clean signal; no fixes scores zero, a perfect stream scores one', () => {
    expect(cleaningScore(sig, []).reduction).toBe(0);
    expect(signalError(sig.clean, sig.clean)).toBe(0);
    const s = cleaningScore(sig, ['remove-spikes', 'fill-gaps', 'smooth']);
    expect(s.error).toBeLessThan(s.rawError);
    expect(s.reduction).toBeGreaterThan(0);
  });
  it('rewards removing spikes before smoothing, and only that order reaches the target', () => {
    const good = cleaningScore(sig, ['remove-spikes', 'fill-gaps', 'smooth']).reduction;
    const bad = cleaningScore(sig, ['smooth', 'remove-spikes', 'fill-gaps']).reduction;
    expect(good).toBeGreaterThanOrEqual(CLEAN_TARGET);
    expect(bad).toBeLessThan(CLEAN_TARGET);
    expect(cleaningScore(sig, ['remove-spikes']).reduction).toBeLessThan(CLEAN_TARGET);
  });
  it('normalising rescales but never changes the score by itself', () => {
    const a = cleaningScore(sig, ['remove-spikes', 'smooth']).reduction;
    const b = cleaningScore(sig, ['remove-spikes', 'smooth', 'normalise']).reduction;
    expect(b).toBeCloseTo(a, 9);
    expect(applyFixes([2], ['normalise'], 4)).toEqual([0.5]);
  });
});

describe('level 4 run and scoring', () => {
  const tr = buildTrend();
  it('uses a real gradual chiller run: decision before the failure, with the trend rising', () => {
    expect(tr.failureAt).toBeGreaterThan(tr.decideAt);
    expect(tr.decideAt + COST.maxAhead).toBeGreaterThan(tr.failureAt); // the slider can reach past the failure
    expect(tr.tempSmooth[tr.decideAt]!).toBeGreaterThan(CHANNEL_SPECS[PREDICT.machine].temp.nominal);
    expect(tr.tempLimit).toBe(CHANNEL_SPECS[PREDICT.machine].temp.limit);
  });
  it('matches the quiz: the fixed temperature alarm did not fire before the failure in this run', () => {
    expect(tr.alarmAt).toBeNull();
  });
  it('costs a planned stop by the useful life given up, and a late one as an unplanned failure', () => {
    expect(maintenanceCost(100, 160)).toEqual({ kind: 'planned', cost: COST.plannedStop + COST.lifePerHour, hoursEarly: 1 });
    expect(maintenanceCost(160, 160).kind).toBe('unplanned');
    expect(maintenanceCost(200, 160).cost).toBe(COST.unplannedFailure);
  });
  it('scores 1 just before the failure, less when early, and least when too late', () => {
    expect(maintenanceScore(159, 160)).toBeCloseTo(1);
    const early = maintenanceScore(40, 160), late = maintenanceScore(170, 160);
    expect(early).toBeLessThan(1);
    expect(late).toBeLessThan(early);
    expect(late).toBeCloseTo((COST.plannedStop + COST.lifePerHour / 60) / COST.unplannedFailure);
  });
});
