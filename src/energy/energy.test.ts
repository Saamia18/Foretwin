import { describe, expect, it } from 'vitest';
import { MACHINES, TARIFF } from '../sim/config';
import { healthyScenario } from '../sim/scenario';
import { detectFlags, ENERGY_RULE, energyCost, energyZ, fitBaselines, loadZ, sampleFlag, tariffAt, type Baseline } from './analysis';
import { ENERGY_SCENARIOS, ENERGY_SEED, runSteps } from './scenarios';
import { compareSchedule, peakDemand, withStartDelays } from './schedule';

const healthy = runSteps(ENERGY_SEED, healthyScenario(ENERGY_SEED));
const base = fitBaselines(healthy);
const flagsFor = (k: keyof typeof ENERGY_SCENARIOS) => detectFlags(runSteps(ENERGY_SEED, ENERGY_SCENARIOS[k].make(ENERGY_SEED)), base);

describe('energy baselines', () => {
  it('recover the simulator power law from a healthy run', () => {
    const m = MACHINES.M1.energy;
    expect(base.M1.a).toBeCloseTo(m.base, 1);
    expect(base.M1.b).toBeCloseTo(m.kLoad, 0);
    expect(base.M1.sigmaE).toBeGreaterThan(0);
  });
});

describe('idle-running and overload detectors', () => {
  const b: Baseline = { a: 1, b: 4, sigmaE: 0.1, loadMean: 0.7, loadStd: 0.1 };
  it('flags a single sample only when energy is high for its load', () => {
    expect(energyZ(b, 0.5, 2)).toBeCloseTo(0);
    expect(loadZ(b, 0.4)).toBeCloseTo(-3);
    expect(sampleFlag(b, 0.4, 1 + 4 * 0.16 + 0.5, true)).toBe('idle-running');
    expect(sampleFlag(b, 0.95, 1 + 4 * 0.9025 + 0.5, true)).toBe('overload');
    expect(sampleFlag(b, 0.4, 1 + 4 * 0.16 + 0.1, true)).toBeNull(); // low load, normal energy
    expect(sampleFlag(b, 0.95, 1 + 4 * 0.9025, true)).toBeNull(); // high load, energy as expected
    expect(sampleFlag(b, 0.7, 1 + 4 * 0.49 + 1, true)).toBeNull(); // high energy at normal load: neither rule
    expect(sampleFlag(b, 0.4, 9, false)).toBeNull();
    expect(sampleFlag(b, 0.4, Number.NaN, true)).toBeNull();
  });
  it('raises no flags on the healthy run', () => {
    expect(detectFlags(healthy, base)).toEqual([]);
  });
  it('flags overload on a mixer overload and a belt overload, on the right machine', () => {
    const m = flagsFor('mixer-overload');
    expect(m.length).toBeGreaterThan(0);
    expect(m.every((f) => f.machine === 'M1' && f.kind === 'overload')).toBe(true);
    expect(flagsFor('belt-overload').some((f) => f.machine === 'M8' && f.kind === 'overload')).toBe(true);
  });
  it('flags idle-running when the overloaded mixer is blocked by the filler stop, with excess energy and cost', () => {
    const f = flagsFor('mixer-overload-filler-stop').filter((x) => x.kind === 'idle-running');
    expect(f.length).toBeGreaterThan(0);
    expect(f[0]!.machine).toBe('M1');
    expect(f[0]!.end - f[0]!.start + 1).toBeGreaterThanOrEqual(ENERGY_RULE.persist);
    expect(f[0]!.excessKwh).toBeGreaterThan(0);
    expect(f[0]!.cost).toBeGreaterThan(0);
  });
  it('prices energy at the illustrative tariff by sim clock (06:00 start, peak 08:00 to 20:00)', () => {
    expect(tariffAt(0)).toBe(TARIFF.offPeak);
    expect(tariffAt(119)).toBe(TARIFF.offPeak);
    expect(tariffAt(120)).toBe(TARIFF.peak);
    const c = energyCost(healthy);
    expect(c.cost).toBeGreaterThan(c.kwh * TARIFF.offPeak);
    expect(c.cost).toBeLessThan(c.kwh * TARIFF.peak);
  });
});

describe('scheduling comparison', () => {
  const sc = healthyScenario(ENERGY_SEED);
  it('peak demand is the highest 15-sample rolling mean of plant power', () => {
    const p = peakDemand(healthy);
    const power = healthy.map((s) => s.samples.reduce((a, x) => a + x.energy, 0));
    let best = 0;
    for (let i = 14; i < power.length; i++) best = Math.max(best, power.slice(i - 14, i + 1).reduce((a, b) => a + b, 0) / 15);
    expect(p.kw).toBeCloseTo(best, 9);
  });
  it('no delays gives the same run; delays are real operator stops from the start', () => {
    expect(withStartDelays(sc, { M1: 0 })).toBe(sc);
    expect(withStartDelays(sc, { M1: 30 }).stops).toEqual([{ machine: 'M1', start: 0, end: 30 }]);
    const same = compareSchedule(ENERGY_SEED, sc, {});
    expect(same.deltaPeakKw).toBe(0);
  });
  it('holding machines off changes energy and output in a deterministic rerun', () => {
    const a = compareSchedule(ENERGY_SEED, sc, { M1: 60, M3: 60 }, healthy);
    const b = compareSchedule(ENERGY_SEED, sc, { M1: 60, M3: 60 });
    expect(a).toEqual(b);
    expect(a.shifted.kwh).toBeLessThan(a.base.kwh);
    // Not necessarily lower: a held-off mixer refills its drained tank faster afterwards, which can raise the peak.
    expect(a.deltaPeakKw).toBeCloseTo(a.shifted.peakKw - a.base.peakKw, 12);
    expect(a.shifted.peakKw).not.toBe(a.base.peakKw);
    const all = compareSchedule(ENERGY_SEED, sc, Object.fromEntries((['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9'] as const).map((m) => [m, 120])));
    expect(all.shifted.bottles).toBeLessThan(all.base.bottles);
  });
});
