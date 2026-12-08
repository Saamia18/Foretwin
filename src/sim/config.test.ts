import { describe, expect, it } from 'vitest';
import { BUFFERS, CHANNEL_SPECS, FAULT_PROFILES, LABELS, MACHINES, SEEDS, SIM, TYPE_FAULTS, faultMode } from './config';
import { FAULT_TYPES, MACHINE_IDS, MACHINE_TYPES } from './types';

const progressive = Object.entries(FAULT_PROFILES);

describe('config invariants', () => {
  it.each(progressive.filter(([, p]) => p.mode === 'gradual'))(
    '%s (gradual) fails inside the run and degrades for longer than the risk horizon',
    (_t, p) => {
      expect(p.onset[1] + p.duration[1]).toBeLessThan(SIM.runLength);
      expect(p.duration[0]).toBeGreaterThan(LABELS.riskHorizon);
    },
  );

  it.each(progressive.filter(([, p]) => p.mode === 'sudden'))('%s (sudden) stops within a few samples and inside the run', (_t, p) => {
    expect(p.duration[1]).toBeLessThanOrEqual(5);
    expect(p.onset[1] + p.duration[1]).toBeLessThan(SIM.runLength);
  });

  it('every fault type applies to at least one machine', () => {
    for (const f of FAULT_TYPES) expect(Object.values(MACHINES).some((m) => m.faults.includes(f))).toBe(true);
  });

  it('nine machines, one of each type, every type with its own gradual fault and both episodic faults', () => {
    expect(MACHINE_IDS).toHaveLength(9);
    expect(new Set(MACHINE_IDS.map((m) => MACHINES[m].type))).toEqual(new Set(MACHINE_TYPES));
    for (const t of MACHINE_TYPES) expect(TYPE_FAULTS[t].some((f) => faultMode(f) === 'gradual')).toBe(true);
    for (const m of MACHINE_IDS) expect(MACHINES[m].faults).toEqual(expect.arrayContaining(['sensor_dropout', 'shock']));
  });

  it('marks the stops named in the spec as sudden', () => {
    for (const f of ['bearing_seizure', 'capper_jam', 'packer_jam', 'belt_snap'] as const) expect(faultMode(f)).toBe('sudden');
    expect(faultMode('shock')).toBe('episodic');
  });

  it('channel limits sit beyond the nominal value', () => {
    for (const m of MACHINE_IDS) {
      const c = CHANNEL_SPECS[m];
      expect(c.temp.limit).toBeGreaterThan(c.temp.nominal);
      expect(c.vib.limit).toBeGreaterThan(c.vib.nominal);
      expect(c.energy.limit).toBeGreaterThan(c.energy.nominal);
      expect(c.press.limit).toBeLessThan(c.press.nominal);
    }
  });

  it('buffers have positive size and a target inside (0, 1)', () => {
    for (const b of Object.values(BUFFERS)) {
      expect(b.minutes).toBeGreaterThan(0);
      expect(b.bottles).toBeGreaterThan(0);
      expect(b.target).toBeGreaterThan(0);
      expect(b.target).toBeLessThan(1);
    }
  });

  it('training and test seeds do not overlap', () => {
    expect(SEEDS.train[1]).toBeLessThan(SEEDS.test[0]);
  });
});
