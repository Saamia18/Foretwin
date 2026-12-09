import { describe, expect, it } from 'vitest';
import { initFactory, stepFactory } from '../sim/factory';
import { faultScenario } from '../sim/scenario';
import type { MachineId, Reading, Scenario } from '../sim/types';
import { ALERT_IDLE, ALERT_RULE, rawLevel, stepAlert, type AlertLevel, type AlertState } from './alerts';
import { Monitor, observationsOf, withoutTransient } from './monitor';
import { loadModelsForTest } from './models.testutil';

const models = loadModelsForTest();

function feed(n: number, ratio: number, risk: number, s: AlertState = ALERT_IDLE, runState: 'running' | 'starved' = 'running') {
  for (let i = 0; i < n; i++) s = stepAlert(s, ratio, risk, runState);
  return s;
}

describe('alert state machine', () => {
  it('maps scores to levels', () => {
    expect(rawLevel(0.5, 0)).toBe('normal');
    expect(rawLevel(0.96, 0)).toBe('watch');
    expect(rawLevel(0.5, 0.3)).toBe('watch');
    expect(rawLevel(1.1, 0.1)).toBe('warning');
    expect(rawLevel(1.1, 0.8)).toBe('critical');
    expect(rawLevel(NaN, 1)).toBe('normal');
  });

  it('needs persistence to escalate, and climbs one level at a time', () => {
    expect(feed(ALERT_RULE.raise - 1, 2, 1).level).toBe('normal');
    const s = feed(ALERT_RULE.raise, 2, 1);
    expect(s.level).toBe('watch');
    expect(feed(ALERT_RULE.raise, 2, 1, s).level).toBe('warning');
  });

  it('ignores a flicker and steps down only after a sustained clear', () => {
    let s = feed(ALERT_RULE.raise * 2, 1.2, 0);
    expect(s.level).toBe('warning');
    s = feed(5, 0.5, 0, s);
    s = feed(5, 1.2, 0, s);
    expect(s.level).toBe('warning');
    // Just under the warning limit but inside the hysteresis band: holds.
    expect(feed(ALERT_RULE.clear * 2, 0.95, 0, s).level).toBe('warning');
    expect(feed(ALERT_RULE.clear, 0.5, 0, s).level).toBe('watch');
  });

  it('a starved or blocked machine holds its state', () => {
    expect(feed(100, 3, 1, ALERT_IDLE, 'starved').level).toBe('normal');
  });
});

describe('shock guard', () => {
  const base: Reading = { temp: 40, vib: 1.5, press: 1, energy: 3, load: 0.7 };
  const w = Array.from({ length: 60 }, (_, i) => ({ ...base, vib: 1.5 + 0.02 * Math.sin(i) }));
  it('drops one short transient', () => {
    const shocked = w.map((r, i) => (i === 30 || i === 31 ? { ...r, vib: 8 } : r));
    const out = withoutTransient(shocked);
    expect(out[30]!.vib).toBeNaN();
    expect(out[29]!.vib).toBe(shocked[29]!.vib);
  });
  it('keeps repeated impulses', () => {
    const pitted = w.map((r, i) => (i % 12 === 3 ? { ...r, vib: 6 } : r));
    expect(withoutTransient(pitted)).toBe(pitted);
  });
});

function levels(seed: number, sc: Scenario, id: MachineId) {
  const m = new Monitor(models!);
  let st = initFactory(seed, sc);
  const seen: AlertLevel[] = [];
  let stoppedAt: number | null = null;
  for (let t = 0; t < sc.length; t++) {
    const s = stepFactory(st, sc);
    st = s.state;
    m.observe(t, observationsOf(s.samples));
    const out = m.get(id);
    if (out.alert !== seen[seen.length - 1]) seen.push(out.alert);
    if (stoppedAt === null && out.runState === 'failed') stoppedAt = t;
  }
  return { seen, first: m.get(id).first, stoppedAt };
}

describe.skipIf(!models)('alerts on the simulator with the exported models', () => {
  it('a shock stays Normal', () => {
    for (const id of ['M1', 'M4', 'M5', 'M8', 'M9'] as MachineId[]) {
      const { seen } = levels(3, faultScenario(3, 'shock', id), id);
      expect(seen, id).toEqual(['normal']);
    }
  }, 20_000);

  it('progressive bearing wear goes Watch, Warning, Critical in order, before the failure', () => {
    const { seen, first, stoppedAt } = levels(3, faultScenario(3, 'bearing_wear', 'M6'), 'M6');
    expect(seen.slice(0, 4)).toEqual(['normal', 'watch', 'warning', 'critical']);
    expect(first.watch!).toBeLessThan(first.warning!);
    expect(first.warning!).toBeLessThan(first.critical!);
    expect(first.critical!).toBeLessThan(stoppedAt!);
  });
});
