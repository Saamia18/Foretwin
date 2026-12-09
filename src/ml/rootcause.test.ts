import { describe, expect, it } from 'vitest';
import { initFactory, stepFactory } from '../sim/factory';
import { NAMED_SCENARIOS, namedScenario, type ScenarioName } from '../sim/scenario';
import { MACHINE_IDS, type MachineId, type RunState } from '../sim/types';
import type { AlertLevel } from './alerts';
import { Monitor, observationsOf } from './monitor';
import { rankRootCause, type RcInput } from './rootcause';
import { loadModelsForTest } from './models.testutil';

const models = loadModelsForTest();

function plant(over: Partial<Record<MachineId, Partial<RcInput>>>): RcInput[] {
  return MACHINE_IDS.map((id) => ({ id, runState: 'running' as RunState, alert: 'normal' as AlertLevel, alertSince: null, stateSince: 0, ...over[id] }));
}

describe('root-cause ranking (synthetic)', () => {
  it('no incident when everything runs normally', () => {
    expect(rankRootCause(plant({})).incident).toBe(false);
  });

  it('a stopped filler outranks the machines it starved and blocked, and the chain says so', () => {
    const r = rankRootCause(plant({
      M4: { runState: 'failed', stateSince: 10 },
      M5: { runState: 'starved', stateSince: 13 }, M6: { runState: 'starved', stateSince: 14 }, M7: { runState: 'starved', stateSince: 15 },
      M2: { runState: 'blocked', stateSince: 18 }, M1: { runState: 'blocked', stateSince: 40 },
    }));
    expect(r.root).toBe('M4');
    expect(r.chain).toBe('Filler stopped, then capper, labeller and packer starved, while the pump blocked and the mixer tank filled.');
    expect(r.ranked.find((c) => c.id === 'M5')!.score).toBeLessThan(1);
  });

  it('an earlier alerting supplier outranks the machine it tripped', () => {
    const r = rankRootCause(plant({
      M3: { alert: 'warning', alertSince: 100 },
      M4: { runState: 'tripped', stateSince: 150 },
      M5: { runState: 'starved', stateSince: 155 },
    }));
    expect(r.root).toBe('M3');
  });

  it('infers a common supply when two of its users trip and nothing else explains them', () => {
    const r = rankRootCause(plant({ M5: { runState: 'tripped', stateSince: 50 }, M7: { runState: 'tripped', stateSince: 51 } }));
    expect(r.root).toBe('M9');
  });

  it('an alert on its own is an incident with no effects yet', () => {
    const r = rankRootCause(plant({ M8: { alert: 'watch', alertSince: 5 } }));
    expect(r.root).toBe('M8');
    expect(r.chain).toBe('Conveyor alerting; no other machine affected yet.');
  });
});

describe.skipIf(!models)('root cause on the named scenarios (live monitor, observed data only)', () => {
  const cases = (Object.keys(NAMED_SCENARIOS) as ScenarioName[]).filter((n) => NAMED_SCENARIOS[n].fault);
  it.each(cases)('%s names the faulty machine once the cascade is visible', (name) => {
    const sc = namedScenario(name, 7);
    const truth = NAMED_SCENARIOS[name].fault!.machine;
    const mon = new Monitor(models!);
    let st = initFactory(7, sc);
    const roots: MachineId[] = [];
    for (let t = 0; t < sc.length; t++) {
      const s = stepFactory(st, sc);
      st = s.state;
      mon.observe(t, observationsOf(s.samples));
      const snap = mon.snapshot();
      const r = rankRootCause(MACHINE_IDS.map((id) => ({ id, runState: snap[id].runState, alert: snap[id].alert, alertSince: snap[id].alertSince, stateSince: snap[id].stateSince })));
      if (r.incident && r.affected.length >= 2 && r.root) roots.push(r.root);
    }
    expect(roots.length).toBeGreaterThan(0);
    expect(roots[0]).toBe(truth);
    expect(roots[roots.length - 1]).toBe(truth);
  });
});
