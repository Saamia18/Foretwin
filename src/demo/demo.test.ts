/**
 * Runs the Demo Mode timeline headlessly against the real live store and simulator (no camera,
 * cursor or DOM) and checks that the story's state transitions happen in order, and that the
 * generated captions match what the run produced.
 */
import { describe, expect, it } from 'vitest';
import { loadModelsForTest } from '../ml/models.testutil';
import { MACHINE_IDS, type MachineId, type RunState } from '../sim/types';
import { simClock } from '../ui/live/labels';
import { attachModels, tickLive, useLiveSim } from '../ui/liveSim';
import { caption } from './captions';
import { dueSteps, runDue, type DemoEnv } from './engine';
import { DEMO_SECONDS, DEMO_STEPS, type DemoAction } from './script';

const models = loadModelsForTest();

describe('demo timeline', () => {
  it('is ordered, fits in 60 seconds and ends', () => {
    const at = DEMO_STEPS.map((s) => s.at);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(Math.max(...at)).toBeLessThanOrEqual(DEMO_SECONDS);
    expect(DEMO_STEPS[DEMO_STEPS.length - 1]!.run.do).toBe('end');
    expect(dueSteps(DEMO_STEPS, -1e-6, 0).length).toBeGreaterThan(0);
  });
});

describe.skipIf(!models)('demo against the headless simulator', () => {
  it('runs the story in order with captions from the real run', () => {
    attachModels(models);
    const captions: Array<{ t: number; text: string; gen?: string }> = [];
    let ended = false;
    const perform = (a: DemoAction): void => {
      const sim = useLiveSim.getState();
      if (a.do === 'baseline' || a.do === 'end') {
        sim.setSpeed(1);
        sim.start('healthy');
        sim.resume();
        if (a.do === 'end') ended = true;
      } else if (a.do === 'scenario') {
        sim.start(a.name);
        sim.resume();
      } else if (a.do === 'speed') sim.setSpeed(a.speed);
      else if (a.do === 'click') perform(a.effect);
      else if (a.do === 'caption') captions.push({ t, text: a.text });
      else if (a.do === 'captionFrom') captions.push({ t, gen: a.gen, text: caption(a.gen, { events: sim.events, ml: sim.ml }) });
    };
    const env: DemoEnv = { perform };

    // First time (demo seconds) each machine entered each run state, per scenario.
    const seen = new Map<string, number>();
    let t = -1e-6;
    const dt = 0.05;
    let now = 0;
    let chillerTimeline = useLiveSim.getState().ml.timeline;
    while (t < DEMO_SECONDS) {
      const next = t + dt;
      runDue(DEMO_STEPS, t, next, env);
      t = next;
      now += dt * 1000;
      tickLive(dt * 1000, now);
      const s = useLiveSim.getState();
      for (const id of MACHINE_IDS) {
        const key = `${s.name}:${id}:${s.snap.byMachine[id].runState}`;
        if (!seen.has(key)) seen.set(key, t);
      }
      if (s.name === 'chiller-failure') chillerTimeline = s.ml.timeline;
    }
    const when = (sc: string, id: MachineId, rs: RunState) => seen.get(`${sc}:${id}:${rs}`) ?? Infinity;

    // Gradual fault: the chiller fails during its segment (15 s to 31 s).
    expect(when('chiller-failure', 'M3', 'failed')).toBeGreaterThan(15);
    expect(when('chiller-failure', 'M3', 'failed')).toBeLessThan(31);
    // Cascade: filler stops, then capper, labeller and packer starve, then the mixer tank fills.
    const fillerStop = when('filler-stop', 'M4', 'failed');
    expect(fillerStop).toBeGreaterThan(31);
    for (const id of ['M5', 'M6', 'M7'] as MachineId[]) {
      expect(when('filler-stop', id, 'starved')).toBeGreaterThan(fillerStop);
      expect(when('filler-stop', id, 'starved')).toBeLessThan(38.5);
    }
    expect(when('filler-stop', 'M1', 'blocked')).toBeGreaterThan(when('filler-stop', 'M5', 'starved'));
    expect(when('filler-stop', 'M1', 'blocked')).toBeLessThan(44);

    // Captions come from the run: the chiller caption quotes the real alert times.
    const ca = captions.find((c) => c.gen === 'chiller-alert')!.text;
    const tl = chillerTimeline!;
    if (tl.alert !== null) expect(ca).toContain(simClock(tl.alert));
    if (tl.plain !== null) expect(ca).toContain(simClock(tl.plain));
    if (tl.plain !== null && (tl.alert === null || tl.plain < tl.alert)) expect(ca).toMatch(/plain alarm fired first/);
    if (tl.plain === null) expect(ca).toMatch(/plain alarm has not fired/);
    expect(captions.find((c) => c.gen === 'chiller-effect')!.text).toMatch(/^The chiller stopped at/);
    expect(captions.find((c) => c.gen === 'cascade')!.text).toMatch(/^The filler stopped at .* Then the capper, labeller and packer starved/);
    expect(captions.find((c) => c.gen === 'rootcause')!.text).toMatch(/^Likely root cause: M4 rotary filler\. Filler stopped/);

    // Stop returns to the clean baseline.
    expect(ended).toBe(true);
    expect(useLiveSim.getState().name).toBe('healthy');
    expect(useLiveSim.getState().speed).toBe(1);
  });
});
