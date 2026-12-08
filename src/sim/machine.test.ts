import { describe, expect, it } from 'vitest';
import { MACHINES } from './config';
import { NO_EFFECTS, effectsAt, failureTime } from './faults';
import { initMachine, stepMachine } from './machine';
import { run } from './factory';
import { faultScenario, healthyScenario } from './scenario';
import { kurtosis, mean, of, std, window } from './testUtil';
import { FAULT_TYPES, MACHINE_IDS, type FaultType, type MachineId, type Scenario } from './types';

const BOUNDS = { temp: [10, 160], vib: [0, 60], press: [0, 20], energy: [0, 40], load: [0, 1], throughput: [0, 1] } as const;

describe('stepMachine', () => {
  it('is pure: same input, same output, input untouched', () => {
    const s0 = initMachine(MACHINES.M3, 24, 0.7, 123);
    const input = { mode: 'produce', work: 0.7, ambient: 24, health: 1, effects: NO_EFFECTS } as const;
    const copy = JSON.stringify(s0);
    expect(stepMachine(MACHINES.M3, s0, input)).toEqual(stepMachine(MACHINES.M3, s0, input));
    expect(JSON.stringify(s0)).toBe(copy);
  });

  it('temperature lags towards its load target', () => {
    let s = initMachine(MACHINES.M1, 24, 0.3, 1);
    const start = s.T;
    for (let i = 0; i < 200; i++) {
      s = stepMachine(MACHINES.M1, s, { mode: 'produce', work: 0.9, ambient: 24, health: 1, effects: NO_EFFECTS }).state;
    }
    expect(s.T).toBeGreaterThan(start + 15);
  });

  it('idles at idleLoad when starved or blocked, and draws nothing when off', () => {
    const s0 = initMachine(MACHINES.M1, 24, 0.7, 5);
    const idle = stepMachine(MACHINES.M1, s0, { mode: 'idle', work: 0, ambient: 24, health: 1, effects: NO_EFFECTS });
    expect(idle.reading.load).toBe(MACHINES.M1.idleLoad);
    expect(idle.reading.energy).toBeGreaterThan(0);
    const off = stepMachine(MACHINES.M1, s0, { mode: 'off', work: 0.7, ambient: 24, health: 1, effects: NO_EFFECTS });
    expect(off.on).toBe(false);
    expect(off.reading.energy).toBe(0);
    expect(off.reading.load).toBe(0);
  });

  it('a plant-set pressure is read like a gauge, even when off', () => {
    const s0 = initMachine(MACHINES.M5, 24, 0.7, 5);
    const r = stepMachine(MACHINES.M5, s0, { mode: 'off', work: 0, ambient: 24, health: 1, effects: NO_EFFECTS, pressure: 3.2 });
    expect(Math.abs(r.reading.press - 3.2)).toBeLessThan(0.5);
  });
});

describe('sane bounds', () => {
  const scenarios: Array<[string, number, Scenario]> = [['healthy', 5, healthyScenario(5)]];
  for (const m of MACHINE_IDS) {
    for (const f of MACHINES[m].faults) scenarios.push([`${f}@${m}`, 11, faultScenario(11, f, m)]);
  }
  it.each(scenarios)('%s stays within physical bounds', (_n, seed, sc) => {
    for (const s of run(seed, sc)) {
      for (const k of ['temp', 'vib', 'press', 'energy', 'load', 'throughput'] as const) {
        const v = s[k];
        if (Number.isNaN(v)) continue;
        expect(v, `${k} at t=${s.t} ${s.machine}`).toBeGreaterThanOrEqual(BOUNDS[k][0]);
        expect(v, `${k} at t=${s.t} ${s.machine}`).toBeLessThanOrEqual(BOUNDS[k][1]);
      }
      expect(s.health).toBeGreaterThanOrEqual(0);
      expect(s.health).toBeLessThanOrEqual(1);
      if (s.bufferIn !== null) {
        expect(s.bufferIn).toBeGreaterThanOrEqual(0);
        expect(s.bufferIn).toBeLessThanOrEqual(1);
      }
    }
  });
  it('covers every fault type', () => {
    const covered = new Set(scenarios.map(([n]) => n.split('@')[0]));
    for (const f of FAULT_TYPES) expect(covered.has(f)).toBe(true);
  });
});

describe('bearing wear', () => {
  const sc = faultScenario(21, 'bearing_wear', 'M8');
  const spec = sc.faults[0]!;
  const m3 = of(run(21, sc), 'M8');

  it('health index is monotonic non-increasing and reaches 0, then the machine fails', () => {
    for (let i = 1; i < m3.length; i++) expect(m3[i]!.health).toBeLessThanOrEqual(m3[i - 1]!.health);
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    const fa = failureTime(spec);
    expect(fa).toBeLessThan(sc.length);
    expect(m3[fa]!.health).toBe(0);
    expect(m3[fa]!.state).toBe('failed');
    expect(m3[fa - 1]!.state).toBe('degrading');
    expect(m3[spec.onset - 1]!.state).toBe('healthy');
    expect(m3.slice(fa).every((s) => s.energy === 0 && s.load === 0)).toBe(true);
  });

  it('vibration grows as health falls', () => {
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    const healthy = of(run(21, healthyScenario(21)), 'M8');
    const fa = failureTime(spec);
    const late = (s: typeof m3) => mean(window(s, fa - 30, fa).map((x) => x.vib));
    expect(late(m3) / late(healthy)).toBeGreaterThan(2.5);
  });
});

describe('shock', () => {
  const sc = faultScenario(33, 'shock', 'M4');
  const spec = sc.faults[0]!;
  const m4 = of(run(33, sc), 'M4');
  const base = of(run(33, healthyScenario(33)), 'M4');

  it('spikes vibration but never changes the health index or state', () => {
    if (spec.kind !== 'shock') throw new Error('expected shock');
    expect(m4.every((s) => s.health === 1 && s.state === 'healthy')).toBe(true);
    for (const ev of spec.events) {
      const s = m4[ev.start]!;
      expect(s.vib - base[ev.start]!.vib).toBeCloseTo(ev.amplitude, 6);
      expect(s.faultType).toBe('shock');
      expect(m4[ev.start + ev.length]!.vib).toBeCloseTo(base[ev.start + ev.length]!.vib, 9);
    }
  });
});

describe('sensor dropout', () => {
  it('produces NaN in nan mode and a frozen value in flatline mode, only during the event', () => {
    let sawNan = false;
    let sawFlat = false;
    for (let seed = 40; seed < 60 && !(sawNan && sawFlat); seed++) {
      const sc = faultScenario(seed, 'sensor_dropout', 'M2');
      const spec = sc.faults[0]!;
      if (spec.kind !== 'dropout') throw new Error('expected dropout');
      const m2 = of(run(seed, sc), 'M2');
      for (const ev of spec.events) {
        const during = m2.slice(ev.start, ev.start + ev.length);
        expect(during.every((s) => s.faultType === 'sensor_dropout' && s.state === 'healthy')).toBe(true);
        expect(Number.isFinite(m2[ev.start + ev.length]!.temp)).toBe(true);
        if (ev.mode === 'nan') {
          sawNan = true;
          expect(during.every((s) => Number.isNaN(s.temp) && Number.isNaN(s.vib))).toBe(true);
        } else {
          sawFlat = true;
          const before = m2[ev.start - 1]!;
          expect(during.every((s) => s.temp === before.temp && s.vib === before.vib && s.press === before.press)).toBe(true);
        }
        expect(during.every((s) => Number.isFinite(s.load))).toBe(true);
      }
    }
    expect(sawNan && sawFlat).toBe(true);
  });
});

describe('signature faults have distinct footprints', () => {
  // Same seed => same demand and noise streams, so fault vs healthy isolates the fault. The window is the
  // 60 samples before the faulty machine fails or another machine stops, whichever comes first.
  function compare(type: FaultType, m: MachineId, seed = 7) {
    const sc = faultScenario(seed, type, m);
    const spec = sc.faults[0]!;
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    const all = run(seed, sc);
    const firstOtherStop = all.find((x) => x.machine !== m && x.runState !== 'running')?.t ?? sc.length;
    const end = Math.min(failureTime(spec), firstOtherStop, sc.length);
    const F = window(of(all, m), end - 60, end);
    const H = window(of(run(seed, healthyScenario(seed)), m), end - 60, end);
    const r = (k: 'temp' | 'vib' | 'press' | 'energy') => mean(F.map((x) => x[k])) / mean(H.map((x) => x[k]));
    const vib = (a: typeof F) => a.map((x) => x.vib);
    return {
      temp: r('temp'), vib: r('vib'), press: r('press'), energy: r('energy'),
      vibStd: std(vib(F)) / std(vib(H)),
      kurtF: kurtosis(vib(F)), kurtH: kurtosis(vib(H)),
      peak: Math.max(...vib(F)) / Math.max(...vib(H)),
    };
  }

  it('agitator unbalance (mixer): vibration up, little else', () => {
    const c = compare('agitator_unbalance', 'M1');
    expect(c.vib).toBeGreaterThan(2);
    for (const k of ['temp', 'press', 'energy'] as const) expect(Math.abs(c[k] - 1)).toBeLessThan(0.03);
  });

  it('cavitation (pump): pressure down, vibration std and kurtosis up, energy down', () => {
    const c = compare('cavitation', 'M2');
    expect(c.press).toBeLessThan(0.85);
    expect(c.vibStd).toBeGreaterThan(2);
    expect(c.kurtF).toBeGreaterThan(c.kurtH + 1);
    expect(c.energy).toBeLessThan(0.85);
  });

  it('filter clog (pump): pressure and energy down smoothly, without impulses', () => {
    const c = compare('filter_clog', 'M2');
    expect(c.press).toBeLessThan(0.85);
    expect(c.energy).toBeLessThan(0.95);
    expect(c.kurtF).toBeLessThan(c.kurtH + 1);
  });

  it('refrigerant leak (chiller): pressure down, temperature up', () => {
    const c = compare('refrigerant_leak', 'M3');
    expect(c.press).toBeLessThan(0.85);
    expect(c.temp).toBeGreaterThan(1.1);
  });

  it('pinion pitting (conveyor gearbox): vibration peak and kurtosis up, temperature slowly up', () => {
    const c = compare('pinion_pitting', 'M8');
    expect(c.peak).toBeGreaterThan(2);
    expect(c.kurtF).toBeGreaterThan(c.kurtH + 2);
    expect(c.temp).toBeGreaterThan(1.03);
  });

  it('air leak (compressor): pressure down while energy rises', () => {
    const c = compare('air_leak', 'M9');
    expect(c.press).toBeLessThan(0.8);
    expect(c.energy).toBeGreaterThan(1.2);
    expect(Math.abs(c.vib - 1)).toBeLessThan(0.05);
  });

  it('only eligible faults can be assigned', () => {
    expect(() => faultScenario(1, 'cavitation', 'M3')).toThrow();
    expect(() => faultScenario(1, 'air_leak', 'M4')).toThrow();
    expect(() => faultScenario(1, 'capper_jam', 'M7')).toThrow();
  });

  it('effects are neutral before onset', () => {
    const sc = faultScenario(5, 'overheating', 'M1');
    const spec = sc.faults[0]!;
    if (spec.kind !== 'progressive') throw new Error('expected progressive');
    expect(effectsAt(sc.faults, 'M1', spec.onset - 1)).toEqual(NO_EFFECTS);
    expect(effectsAt(sc.faults, 'M2', spec.onset + 10)).toEqual(NO_EFFECTS);
  });
});
