import { describe, expect, it } from 'vitest';
import { failureTime } from './faults';
import { initFactory, run, stepFactory } from './factory';
import { faultScenario, healthyScenario } from './scenario';
import { of } from './testUtil';

describe('determinism', () => {
  it('same seed and scenario give identical output', () => {
    const sc = faultScenario(17, 'cavitation', 'M2');
    expect(run(17, sc)).toEqual(run(17, sc));
  });

  it('different seeds give different output', () => {
    const a = run(1, healthyScenario(1));
    const b = run(2, healthyScenario(2));
    expect(a[0]!.temp).not.toBe(b[0]!.temp);
  });

  it('stepping one sample at a time equals run()', () => {
    const sc = healthyScenario(3, 50);
    let st = initFactory(3, sc);
    const stepped = [];
    for (let i = 0; i < 50; i++) {
      const r = stepFactory(st, sc);
      st = r.state;
      stepped.push(...r.samples);
    }
    expect(stepped).toEqual(run(3, sc));
  });

  it('a fault on one machine leaves other machines bit-identical until it fails (independent streams)', () => {
    const seed = 8;
    const sc = faultScenario(seed, 'bearing_wear', 'M6');
    const spec = sc.faults[0]!;
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    const before = (s: ReturnType<typeof run>) => of(s, 'M2').filter((x) => x.t < failureTime(spec));
    expect(before(run(seed, sc))).toEqual(before(run(seed, healthyScenario(seed))));
    expect(before(run(seed, sc)).length).toBeGreaterThan(100);
  });
});

describe('ground-truth labels', () => {
  it('ttf counts down to the failure sample on the faulty machine only', () => {
    const sc = faultScenario(12, 'overheating', 'M9');
    const spec = sc.faults[0]!;
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    const fa = failureTime(spec);
    const s = run(12, sc);
    const m3 = of(s, 'M9');
    expect(m3[0]!.ttf).toBe(fa);
    expect(m3[fa - 1]!.ttf).toBe(1);
    expect(m3[Math.min(fa, sc.length - 1)]!.ttf).toBe(0);
    expect(of(s, 'M1').every((x) => x.ttf === null)).toBe(true);
    expect(m3[spec.onset]!.faultType).toBe('overheating');
    expect(m3[spec.onset - 1]!.faultType).toBe('');
  });

  it('healthy runs have no faults, no ttf, full health and every machine running', () => {
    const s = run(2, healthyScenario(2));
    expect(s.every((x) => x.state === 'healthy' && x.faultType === '' && x.ttf === null && x.health === 1)).toBe(true);
    expect(s.every((x) => x.runState === 'running' && x.cause === '' && x.throughput > 0)).toBe(true);
  });

  it('sudden faults stop the machine within a few samples of onset', () => {
    const sc = faultScenario(30, 'capper_jam', 'M5');
    const spec = sc.faults[0]!;
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    const m5 = of(run(30, sc), 'M5');
    expect(m5[spec.onset - 1]!.runState).toBe('running');
    expect(failureTime(spec) - spec.onset).toBeLessThanOrEqual(3);
    expect(m5[failureTime(spec)]!.runState).toBe('failed');
    expect(m5[failureTime(spec)]!.throughput).toBe(0);
  });
});
