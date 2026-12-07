import { describe, expect, it } from 'vitest';
import { failureTime } from './faults';
import { initFactory, run, stepFactory } from './factory';
import { faultScenario, healthyScenario } from './scenario';
import { of } from './testUtil';
import type { Scenario } from './types';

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
    const sc = faultScenario(seed, 'air_leak', 'M1');
    const spec = sc.faults[0]!;
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    const before = (s: ReturnType<typeof run>) => of(s, 'M3').filter((x) => x.t < failureTime(spec));
    expect(before(run(seed, sc))).toEqual(before(run(seed, healthyScenario(seed))));
    expect(before(run(seed, sc)).length).toBeGreaterThan(100);
  });
});

describe('line dependency', () => {
  it('a failed upstream machine zeroes downstream throughput, upstream keeps running', () => {
    const sc = faultScenario(4, 'bearing_wear', 'M2');
    const spec = sc.faults[0]!;
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    const fa = failureTime(spec);
    expect(fa).toBeLessThan(sc.length);
    const s = run(4, sc);
    const at = (m: string, t: number) => s.find((x) => x.machine === m && x.t === t)!;
    expect(at('M3', fa - 1).throughput).toBeGreaterThan(0);
    for (let t = fa; t < sc.length; t++) {
      expect(at('M2', t).throughput).toBe(0);
      expect(at('M3', t).throughput).toBe(0);
      expect(at('M4', t).throughput).toBe(0);
      expect(at('M3', t).starved).toBe(true);
      expect(at('M3', t).state).toBe('healthy');
      expect(at('M1', t).throughput).toBeGreaterThan(0);
    }
  });

  it('a planned stop starves downstream only while stopped', () => {
    const base = healthyScenario(6, 100);
    const sc: Scenario = { ...base, stops: [{ machine: 'M1', start: 20, end: 40 }] };
    const s = run(6, sc);
    const tp = (m: string, t: number) => s.find((x) => x.machine === m && x.t === t)!.throughput;
    for (const m of ['M1', 'M2', 'M3', 'M4']) {
      expect(tp(m, 30)).toBe(0);
      expect(tp(m, 60)).toBeGreaterThan(0);
    }
    expect(s.find((x) => x.machine === 'M1' && x.t === 30)!.energy).toBe(0);
  });
});

describe('ground-truth labels', () => {
  it('ttf counts down to the failure sample on the faulty machine only', () => {
    const sc = faultScenario(12, 'overheating', 'M3');
    const spec = sc.faults[0]!;
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    const fa = failureTime(spec);
    const s = run(12, sc);
    const m3 = of(s, 'M3');
    expect(m3[0]!.ttf).toBe(fa);
    expect(m3[fa - 1]!.ttf).toBe(1);
    expect(m3[Math.min(fa, sc.length - 1)]!.ttf).toBe(0);
    expect(of(s, 'M1').every((x) => x.ttf === null)).toBe(true);
    expect(m3[spec.onset]!.faultType).toBe('overheating');
    expect(m3[spec.onset - 1]!.faultType).toBe('');
  });

  it('healthy runs have no faults, no ttf and full health', () => {
    const s = run(2, healthyScenario(2));
    expect(s.every((x) => x.state === 'healthy' && x.faultType === '' && x.ttf === null && x.health === 1)).toBe(true);
  });
});
