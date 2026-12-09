import { describe, expect, it } from 'vitest';
import { loadModelsForTest } from '../../ml/models.testutil';
import { createCore, tickCore } from '../liveCore';
import { MlBridge, alertEvent, alertToast } from './mlBridge';

const models = loadModelsForTest();

function runLive(name: Parameters<typeof createCore>[0], seconds: number) {
  let core = createCore(name);
  const b = new MlBridge();
  b.load(core.warm, core.scenario);
  b.attach(models, core.scenario);
  for (let i = 0; i < seconds; i++) core = tickCore(core, 1000, (s) => b.observe(s, core.scenario));
  return { b, core };
}

describe('alert lines and toasts', () => {
  it('escalations log a reason and toast only from Warning up', () => {
    const c = { t: 5, machine: 'M3' as const, from: 'watch' as const, to: 'warning' as const };
    expect(alertEvent(c, 'pressure lower than usual').text).toBe('M3 Chiller alert: Watch to Warning (pressure lower than usual)');
    expect(alertToast(c, 'x', 1)!.level).toBe('warning');
    expect(alertToast({ ...c, from: 'normal', to: 'watch' }, '', 2)).toBeNull();
    expect(alertEvent({ ...c, from: 'watch', to: 'normal' }, '').text).toBe('M3 Chiller alert cleared');
  });

  it('without models the bridge reports missing', () => {
    const b = new MlBridge();
    b.attach(null, createCore('healthy').scenario);
    expect(b.snapshot(createCore('healthy').scenario, 0).status).toBe('missing');
  });
});

describe.skipIf(!models)('live twin with the exported models', () => {
  it('chiller-failure: a real timeline for Foretwin and the plain alarm on the chiller', () => {
    const { b, core } = runLive('chiller-failure', 60);
    const tl = b.snapshot(core.scenario, core.last.plant.t).timeline!;
    expect(tl.machine).toBe('M3');
    expect(tl.mode).toBe('gradual');
    expect(tl.stopped).not.toBeNull();
    // Whatever fired, it is recorded at a real sample within the run; neither is assumed to win.
    for (const v of [tl.alert, tl.plain]) if (v !== null) expect(v).toBeLessThanOrEqual(core.last.plant.t);
    expect(tl.alert ?? tl.plain).not.toBeNull();
  });

  it('filler-stop: the root-cause card names the filler, and the sudden timeline has delays', () => {
    const { b, core } = runLive('filler-stop', 40);
    const snap = b.snapshot(core.scenario, core.last.plant.t);
    expect(snap.rc!.root).toBe('M4');
    expect(snap.rc!.chain).toMatch(/^Filler stopped, then capper/);
    expect(snap.timeline!.mode).toBe('sudden');
    expect(snap.timeline!.diagnosed).not.toBeNull();
  });
});
