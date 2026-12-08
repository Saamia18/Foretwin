import { describe, expect, it } from 'vitest';
import { ALARM_LIMITS, runAlarm } from './baseline-alarm';
import { run } from './factory';
import { faultScenario, healthyScenario } from './scenario';
import { of } from './testUtil';
import { MACHINE_IDS } from './types';

const L = { vib: 2, temp: 60 };
const ok = { vib: 1, temp: 40 };
const hi = { vib: 3, temp: 40 };
const mid = { vib: 1.9, temp: 40 }; // under the limit, above the clear level (1.8)

describe('baseline alarm', () => {
  it('needs persistence to raise', () => {
    expect(runAlarm([ok, hi, hi, hi, hi, ok, ok], L).some(Boolean)).toBe(false);
    const a = runAlarm([hi, hi, hi, hi, hi], L);
    expect(a).toEqual([false, false, false, false, true]);
  });

  it('clears only after staying below the hysteresis level', () => {
    const series = [...Array(5).fill(hi), ...Array(15).fill(mid), ...Array(10).fill(ok)];
    const a = runAlarm(series, L);
    expect(a[19]).toBe(true); // mid never clears
    expect(a[28]).toBe(true);
    expect(a[29]).toBe(false); // 10th sample at ok
  });

  it('holds its counters through missing readings', () => {
    const nan = { vib: NaN, temp: NaN };
    expect(runAlarm([hi, hi, nan, hi, hi, hi], L).at(-1)).toBe(true);
  });

  it('does not alarm on healthy runs or on shocks', () => {
    for (const seed of [1, 2, 3]) {
      const s = run(seed, healthyScenario(seed));
      for (const m of MACHINE_IDS) expect(runAlarm(of(s, m), ALARM_LIMITS[m]).some(Boolean)).toBe(false);
    }
    for (const m of MACHINE_IDS) {
      const s = of(run(9, faultScenario(9, 'shock', m)), m);
      expect(runAlarm(s, ALARM_LIMITS[m]).some(Boolean)).toBe(false);
    }
  });

  it('eventually alarms on bearing wear before failure', () => {
    const s = of(run(21, faultScenario(21, 'bearing_wear', 'M8')), 'M8');
    const a = runAlarm(s, ALARM_LIMITS.M8);
    const first = a.indexOf(true);
    const failAt = s.findIndex((x) => x.state === 'failed');
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(failAt);
  });
});
