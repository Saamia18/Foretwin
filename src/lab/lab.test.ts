import { describe, expect, it } from 'vitest';
import { initFactory, stepFactory, type FactoryStep } from '../sim/factory';
import { namedScenario, stopScenario } from '../sim/scenario';
import { machineFailureTime } from '../sim/faults';
import { cascadeTimeline } from './cascade';
import { compareActions, runForward, stateAt } from './forward';

const SEED = 4;

function runSteps(seed: number, sc: ReturnType<typeof namedScenario>, n: number): FactoryStep[] {
  let st = initFactory(seed, sc);
  const out: FactoryStep[] = [];
  for (let i = 0; i < n; i++) { const s = stepFactory(st, sc); st = s.state; out.push(s); }
  return out;
}

describe('cascade timeline', () => {
  it('a filler stop starves the machines after it in line order and blocks the ones before it', () => {
    const sc = stopScenario(SEED, 'M4', 400);
    const stop = sc.stops[0]!;
    const steps = runSteps(SEED, sc, Math.min(sc.length, stop.start + 120));
    const tl = cascadeTimeline(steps, stop.start, ['M4']);
    expect(tl[0]).toMatchObject({ machine: 'M4', root: true, after: 0 });
    const at = (id: string) => tl.find((e) => e.machine === id);
    expect(at('M5')?.state).toBe('starved');
    expect(at('M6')?.state).toBe('starved');
    expect(at('M7')?.state).toBe('starved');
    // Downstream starves in order: capper before labeller before packer.
    expect(at('M5')!.t).toBeLessThanOrEqual(at('M6')!.t);
    expect(at('M6')!.t).toBeLessThanOrEqual(at('M7')!.t);
    expect(at('M2')?.state).toBe('blocked');
    for (let i = 1; i < tl.length; i++) expect(tl[i]!.t).toBeGreaterThanOrEqual(tl[i - 1]!.t);
  });

  it('records each machine once and ignores anything before the break', () => {
    const sc = stopScenario(SEED, 'M4', 400);
    const steps = runSteps(SEED, sc, sc.stops[0]!.start + 120);
    const tl = cascadeTimeline(steps, sc.stops[0]!.start, ['M4']);
    expect(new Set(tl.map((e) => e.machine)).size).toBe(tl.length);
    expect(tl.every((e) => e.after >= 0)).toBe(true);
    expect(cascadeTimeline(steps, 10_000, ['M4'])).toEqual([]);
  });
});

describe('forward-run comparison', () => {
  const sc = namedScenario('chiller-failure', SEED);
  const failAt = machineFailureTime(sc.faults, 'M3')!;
  const now = failAt - 90;
  const state = stateAt(SEED, sc, now);

  it('is deterministic and leaves the current state untouched', () => {
    const before = JSON.stringify(state);
    const a = compareActions(state, sc, 'M3', 2);
    const b = compareActions(state, sc, 'M3', 2);
    expect(a).toEqual(b);
    expect(JSON.stringify(state)).toBe(before);
    expect(a.samples).toBe(120);
  });

  it('carrying on lets the chiller fail; stopping for maintenance now prevents it and loses less output', () => {
    const c = compareActions(state, sc, 'M3', 4);
    const by = Object.fromEntries(c.outcomes.map((o) => [o.action, o]));
    expect(by['carry-on']!.failures.some((f) => f.machine === 'M3')).toBe(true);
    expect(by.maintain!.failures.some((f) => f.machine === 'M3')).toBe(false);
    expect(by.maintain!.lostBottles).toBeLessThan(by['carry-on']!.lostBottles);
    expect(by.maintain!.targetHealthEnd).toBeGreaterThan(by['carry-on']!.targetHealthEnd!);
    expect(c.reference.failures).toEqual([]);
  });

  it('slowing the line uses less energy and makes fewer bottles than carrying on (same seed, same start)', () => {
    const healthy = namedScenario('healthy', SEED);
    const st = stateAt(SEED, healthy, 200);
    const c = compareActions(st, healthy, null, 2);
    expect(c.outcomes.map((o) => o.action)).toEqual(['carry-on', 'slow']);
    const [carry, slow] = c.outcomes;
    expect(carry!.lostBottles).toBeLessThan(1); // healthy carry-on equals the fault-free reference
    expect(slow!.energyKwh).toBeLessThan(carry!.energyKwh);
    expect(slow!.bottles).toBeLessThan(carry!.bottles);
  });

  it('matches a plain simulator run for carry on', () => {
    const r = runForward(state, sc, 60, 'M3');
    let st = state, bottles = 0;
    for (let i = 0; i < 60; i++) { const s = stepFactory(st, sc); st = s.state; bottles += (s.samples.find((x) => x.machine === 'M7')!.throughput) * 120; }
    expect(r.bottles).toBeCloseTo(bottles, 9);
  });
});
