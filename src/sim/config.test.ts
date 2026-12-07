import { describe, expect, it } from 'vitest';
import { FAULT_PROFILES, LABELS, MACHINES, SEEDS, SIM } from './config';
import { FAULT_TYPES } from './types';

describe('config invariants', () => {
  it.each(Object.entries(FAULT_PROFILES))('%s fails inside the run and degrades for longer than the risk horizon', (_t, p) => {
    expect(p.onset[1] + p.duration[1]).toBeLessThan(SIM.runLength);
    expect(p.duration[0]).toBeGreaterThan(LABELS.riskHorizon);
  });

  it('every fault type applies to at least one machine', () => {
    for (const f of FAULT_TYPES) expect(Object.values(MACHINES).some((m) => m.faults.includes(f))).toBe(true);
  });

  it('training and test seeds do not overlap', () => {
    expect(SEEDS.train[1]).toBeLessThan(SEEDS.test[0]);
  });
});
