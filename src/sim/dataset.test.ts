import { describe, expect, it } from 'vitest';
import { MACHINES, SEEDS } from './config';
import { CSV_COLUMNS, CSV_HEADER, fmt, planRuns, sampleToCsvRow, scenarioFor, seedRange } from './dataset';
import { run } from './factory';
import { FAULT_TYPES, MACHINE_IDS } from './types';

describe('dataset plan', () => {
  const train = planRuns('train', seedRange(SEEDS.train));
  const test = planRuns('test', seedRange(SEEDS.test));

  it('uses the configured, non-overlapping seeds', () => {
    expect(train.map((p) => p.seed)).toEqual(seedRange([1, 200]));
    expect(test.map((p) => p.seed)).toEqual(seedRange([1001, 1060]));
    const a = new Set(train.map((p) => p.seed));
    expect(test.some((p) => a.has(p.seed))).toBe(false);
  });

  it('has ~40% healthy runs and spreads fault types evenly', () => {
    for (const plan of [train, test]) {
      const healthy = plan.filter((p) => p.faultType === null).length;
      expect(healthy).toBe(Math.round(plan.length * 0.4));
      const counts = FAULT_TYPES.map((f) => plan.filter((p) => p.faultType === f).length);
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    }
  });

  it('only assigns faults to machines they apply to', () => {
    for (const p of [...train, ...test]) {
      if (p.faultType) expect(MACHINES[p.machine!].faults).toContain(p.faultType);
    }
  });

  it('is deterministic', () => {
    expect(planRuns('train', seedRange(SEEDS.train))).toEqual(train);
  });
});

describe('CSV schema', () => {
  it('has the agreed columns in order', () => {
    expect(CSV_HEADER).toBe('run_id,seed,t,machine,temp,vib,press,energy,load,state,fault_type,ttf');
  });

  it('every row has one field per column with the right types', () => {
    const plan = planRuns('test', seedRange(SEEDS.test)).find((p) => p.faultType === 'sensor_dropout')!;
    const samples = run(plan.seed, scenarioFor(plan, 200));
    let sawEmpty = false;
    for (const s of samples) {
      const f = sampleToCsvRow(plan.runId, plan.seed, s).split(',');
      expect(f).toHaveLength(CSV_COLUMNS.length);
      expect(f[0]).toBe(plan.runId);
      expect(Number(f[1])).toBe(plan.seed);
      expect(Number.isInteger(Number(f[2]))).toBe(true);
      expect(MACHINE_IDS).toContain(f[3]);
      for (const i of [4, 5, 6, 7]) {
        if (f[i] === '') sawEmpty = true;
        else expect(Number.isFinite(Number(f[i]))).toBe(true);
      }
      expect(Number(f[8])).toBeGreaterThanOrEqual(0);
      expect(['healthy', 'degrading', 'failed']).toContain(f[9]);
      expect(['', ...FAULT_TYPES]).toContain(f[10]);
      expect(f[11] === '' || Number.isInteger(Number(f[11]))).toBe(true);
    }
    const anyNan = samples.some((s) => Number.isNaN(s.temp));
    expect(sawEmpty).toBe(anyNan);
  });

  it('formats NaN and null as empty, and never writes -0', () => {
    expect(fmt(NaN, 2)).toBe('');
    expect(fmt(null, 2)).toBe('');
    expect(fmt(-0.0001, 2)).toBe('0.00');
    expect(fmt(1.23456, 3)).toBe('1.235');
  });
});
