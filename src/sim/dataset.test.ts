import { describe, expect, it } from 'vitest';
import { MACHINES, SEEDS, faultMode } from './config';
import { CSV_COLUMNS, CSV_HEADER, fmt, planRuns, sampleToCsvRow, scenarioFor, seedRange } from './dataset';
import { run } from './factory';
import { FAULT_TYPES, MACHINE_IDS, RUN_STATES } from './types';

describe('dataset plan', () => {
  const train = planRuns('train', seedRange(SEEDS.train));
  const test = planRuns('test', seedRange(SEEDS.test));

  it('uses the configured, non-overlapping seeds', () => {
    expect(train.map((p) => p.seed)).toEqual(seedRange([1, 200]));
    expect(test.map((p) => p.seed)).toEqual(seedRange([1001, 1060]));
    const a = new Set(train.map((p) => p.seed));
    expect(test.some((p) => a.has(p.seed))).toBe(false);
  });

  it('has 30% healthy and 20% cascade runs, and single faults on every machine type', () => {
    for (const plan of [train, test]) {
      expect(plan.filter((p) => p.kind === 'healthy').length).toBe(Math.round(plan.length * 0.3));
      expect(plan.filter((p) => p.kind === 'sudden' || p.kind === 'stop').length).toBe(Math.round(plan.length * 0.2));
      for (const m of MACHINE_IDS) expect(plan.some((p) => p.kind === 'fault' && p.machine === m)).toBe(true);
    }
  });

  it('covers every fault type in both splits, with sudden faults only in cascade runs', () => {
    for (const f of FAULT_TYPES) {
      expect(train.some((p) => p.faultType === f)).toBe(true);
      expect(test.some((p) => p.faultType === f)).toBe(true);
    }
    for (const p of [...train, ...test]) {
      if (p.faultType) expect(p.kind === 'sudden').toBe(faultMode(p.faultType) === 'sudden');
      if (p.kind === 'stop') expect(p.faultType).toBeNull();
    }
    expect(train.some((p) => p.kind === 'stop')).toBe(true);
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
    expect(CSV_HEADER).toBe(
      'run_id,seed,t,machine,temp,vib,press,energy,load,state,fault_type,ttf,run_state,throughput,buffer_in_pct,cause_machine',
    );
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
      expect(['', 'induced', ...FAULT_TYPES]).toContain(f[10]);
      expect(f[11] === '' || Number.isInteger(Number(f[11]))).toBe(true);
      expect(RUN_STATES).toContain(f[12]);
      expect(Number(f[13])).toBeGreaterThanOrEqual(0);
      expect(Number(f[13])).toBeLessThanOrEqual(1);
      if (f[14] !== '') expect(Number(f[14])).toBeGreaterThanOrEqual(0);
      if (f[14] !== '') expect(Number(f[14])).toBeLessThanOrEqual(100);
      expect(['', ...MACHINE_IDS]).toContain(f[15]);
      if (f[10] === 'induced') expect(f[15]).not.toBe('');
    }
    const anyNan = samples.some((s) => Number.isNaN(s.temp));
    expect(sawEmpty).toBe(anyNan);
  });

  it('cascade rows carry run_state, buffer level and cause_machine', () => {
    const plan = planRuns('train', seedRange(SEEDS.train)).find((p) => p.kind === 'sudden' && p.machine === 'M5')!;
    const rows = run(plan.seed, scenarioFor(plan)).map((s) => sampleToCsvRow(plan.runId, plan.seed, s).split(','));
    const induced = rows.filter((f) => f[10] === 'induced');
    expect(induced.length).toBeGreaterThan(0);
    expect(induced.every((f) => f[15] === 'M5' && ['starved', 'blocked'].includes(f[12]!))).toBe(true);
    expect(rows.filter((f) => f[3] === 'M1').every((f) => f[14] === '')).toBe(true);
    expect(rows.filter((f) => f[3] === 'M4').every((f) => f[14] !== '')).toBe(true);
  });

  it('formats NaN and null as empty, and never writes -0', () => {
    expect(fmt(NaN, 2)).toBe('');
    expect(fmt(null, 2)).toBe('');
    expect(fmt(-0.0001, 2)).toBe('0.00');
    expect(fmt(1.23456, 3)).toBe('1.235');
  });
});
