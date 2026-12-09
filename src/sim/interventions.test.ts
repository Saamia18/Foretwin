import { describe, expect, it } from 'vitest';
import { initFactory, lineSpeedFactor, stepFactory, type FactoryState, type FactoryStep } from './factory';
import { severityAt } from './faults';
import { faultSpecAt, injectFault, needsRepair, repair, setLineSpeed, stopNow } from './interventions';
import { healthyScenario } from './scenario';
import type { MachineId, Scenario } from './types';

function runTo(state: FactoryState, scenario: Scenario, n: number): FactoryStep {
  let last = stepFactory(state, scenario);
  for (let i = 1; i < n; i++) last = stepFactory(last.state, scenario);
  return last;
}
const rs = (s: FactoryStep, m: MachineId) => s.samples.find((x) => x.machine === m)!.runState;

describe('live interventions', () => {
  const seed = 7;
  const base = healthyScenario(seed);
  const warm = runTo(initFactory(seed, base), base, 30);

  it('a gradual fault starts at the chosen severity and keeps building', () => {
    const f = faultSpecAt('bearing_wear', 'M4', 100, 0.5);
    expect(f.kind).toBe('progressive');
    if (f.kind !== 'progressive') return;
    expect(severityAt(f, 100)).toBeCloseTo(0.5, 1);
    expect(severityAt(f, 120)).toBeGreaterThan(severityAt(f, 100));
    expect(f.onset + f.duration).toBeGreaterThan(100);
  });

  it('a sudden fault stops the machine within a few samples, whatever the severity', () => {
    const t = warm.state.t;
    const sc = injectFault(base, 'M5', 'capper_jam', t, 0.1);
    expect(rs(runTo(warm.state, sc, 4), 'M5')).toBe('failed');
  });

  it('rejects a fault that does not fit the machine type', () => {
    expect(() => faultSpecAt('capper_jam', 'M1', 10, 0.5)).toThrow();
  });

  it('stop now trips the machine and starves the next one once its buffer empties', () => {
    const sc = stopNow(base, 'M4', warm.state.t);
    expect(stopNow(sc, 'M4', warm.state.t)).toBe(sc);
    const after = runTo(warm.state, sc, 40);
    expect(rs(after, 'M4')).toBe('tripped');
    expect(rs(after, 'M5')).toBe('starved');
    expect(after.samples.find((x) => x.machine === 'M5')!.cause).toBe('M4');
  });

  it('repair clears the fault and the failure, and the line runs again', () => {
    const sc = injectFault(base, 'M4', 'bearing_seizure', warm.state.t, 0.5);
    const broken = runTo(warm.state, sc, 20);
    expect(rs(broken, 'M4')).toBe('failed');
    expect(needsRepair(broken.state, sc, 'M4')).toBe(true);
    const fixed = repair(broken.state, sc, 'M4', broken.state.t);
    expect(fixed.scenario.faults).toHaveLength(0);
    expect(needsRepair(fixed.state, fixed.scenario, 'M4')).toBe(false);
    const again = runTo(fixed.state, fixed.scenario, 30);
    expect(rs(again, 'M4')).toBe('running');
    expect(rs(again, 'M5')).toBe('running');
  });

  it('repair ends an operator stop', () => {
    const sc = stopNow(base, 'M2', warm.state.t);
    const stopped = runTo(warm.state, sc, 5);
    const fixed = repair(stopped.state, sc, 'M2', stopped.state.t);
    expect(rs(runTo(fixed.state, fixed.scenario, 2), 'M2')).toBe('running');
  });

  it('is deterministic', () => {
    const a = injectFault(base, 'M3', 'refrigerant_leak', 50, 0.6);
    const b = injectFault(base, 'M3', 'refrigerant_leak', 50, 0.6);
    expect(a).toEqual(b);
  });
});

describe('operator line speed', () => {
  it('scales the demanded line speed from the chosen sample, and back', () => {
    const base = healthyScenario(5, 200);
    let sc = setLineSpeed(base, 50, 0.7);
    sc = setLineSpeed(sc, 120, 1);
    expect(lineSpeedFactor(sc, 49)).toBe(1);
    expect(lineSpeedFactor(sc, 50)).toBe(0.7);
    expect(lineSpeedFactor(sc, 130)).toBe(1);
    expect(setLineSpeed(base, 0, 0.01).speed![0]!.factor).toBe(0.3);
    let a = initFactory(5, base);
    let b = initFactory(5, sc);
    let sa: FactoryStep | null = null;
    let sb: FactoryStep | null = null;
    for (let t = 0; t < 80; t++) {
      sa = stepFactory(a, base); a = sa.state;
      sb = stepFactory(b, sc); b = sb.state;
    }
    expect(sb!.plant.lineSpeed).toBeCloseTo(sa!.plant.lineSpeed * 0.7, 6);
  });
});
