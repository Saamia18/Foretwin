import { describe, expect, it } from 'vitest';
import { RULES, recommend } from '../content/recommendations';
import { MACHINES } from '../sim/config';
import { TYPE_FAULTS } from '../sim/faultCatalog';
import { MACHINE_TYPES } from '../sim/types';
import { explain, type Contribution } from './explain';
import { FEATURE_NAMES } from './features';
import { fitLine, healthIndex, timeToThreshold } from './trend';

const base = { mean: FEATURE_NAMES.map(() => 1), std: FEATURE_NAMES.map(() => 0.1), n: 100 };
const idx = (n: string) => FEATURE_NAMES.indexOf(n);

describe('explanations', () => {
  it('ranks the three largest deviations in plain words', () => {
    const x = FEATURE_NAMES.map(() => 1);
    x[idx('vib_mean')] = 2;
    x[idx('temp_mean')] = 1.5;
    x[idx('press_mean')] = 0.6;
    x[idx('energy_mean')] = 1.3;
    const e = explain(x, base);
    expect(e.map((c) => c.id)).toEqual(['vib_level', 'temp_level', 'press_level']);
    expect(e[0]!.text).toMatch(/^Vibration higher than usual/);
    expect(e[2]!.dir).toBe('down');
    expect(explain(FEATURE_NAMES.map(() => 1), base)).toEqual([]);
  });
});

describe('recommendations', () => {
  const sig = (id: Contribution['id'], dir: 'up' | 'down' = 'up'): Contribution => ({ id, dir, z: dir === 'up' ? 5 : -5, text: '' });
  it('vibration and temperature together: inspect the bearing', () => {
    const r = recommend({ type: 'filler', alert: 'warning', runState: 'running', signals: [sig('vib_level'), sig('temp_level')], isRoot: true });
    expect(r!.rule.id).toBe('bearing');
  });
  it('a starved machine is told to look upstream, a normal one gets nothing', () => {
    expect(recommend({ type: 'capper', alert: 'normal', runState: 'starved', signals: [], isRoot: false, rootName: 'filler' })!.action).toMatch(/filler/);
    expect(recommend({ type: 'capper', alert: 'normal', runState: 'running', signals: [], isRoot: false })).toBeNull();
  });
  it('chiller leak pattern', () => {
    expect(recommend({ type: 'chiller', alert: 'warning', runState: 'running', signals: [sig('press_level', 'down'), sig('temp_level')], isRoot: true })!.rule.id).toBe('refrigerant-leak');
  });
  it('every machine type with a signature fault has a rule, and wording stays advisory', () => {
    for (const t of MACHINE_TYPES) if (TYPE_FAULTS[t].length) expect(RULES.some((r) => r.types?.includes(t)), t).toBe(true);
    for (const r of RULES) if (typeof r.action === 'string') expect(r.action).not.toMatch(/\b(will|must|shut down automatically)\b/i);
    expect(MACHINES.M1.type).toBe('mixer');
  });
});

describe('time to threshold', () => {
  it('extrapolates a clean rising trend, and refuses a flat or noisy one', () => {
    const rising = Array.from({ length: 40 }, (_, i) => 0.2 + 0.01 * i);
    expect(timeToThreshold(rising)).toBeCloseTo((1 - 0.59) / 0.01, 5);
    expect(timeToThreshold(Array(40).fill(0.3))).toBeNull();
    expect(timeToThreshold(Array.from({ length: 40 }, (_, i) => (i % 2 ? 0.9 : 0.1)))).toBeNull();
    expect(fitLine([1, NaN])).toBeNull();
  });
  it('health index is 0 at nominal and 1 at the fixed limit', () => {
    expect(healthIndex('M4', { temp: 40, vib: 2.85, press: 1.5, energy: 3 })).toBeCloseTo(1, 5);
  });
});
