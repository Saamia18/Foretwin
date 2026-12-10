/**
 * The Learn, Energy and Lab tours: their timelines are well formed, the Demo button picks the
 * right one, and the Energy and Lab tours run headlessly against the real stores with captions
 * that match what the run produced.
 */
import { describe, expect, it } from 'vitest';
import { MACHINES } from '../sim/config';
import { useSceneStore } from '../three/sceneStore';
import { useEnergy } from '../ui/pages/energy/energyStore';
import { flushLab, tickLab, useLab } from '../ui/pages/lab/labStore';
import { runDue, type DemoEnv } from './engine';
import { pageCaption, performPage, setup, sweepAt, teardown } from './pageActions';
import { topFlag } from './pageCaptions';
import { DEMO_SCRIPTS, demoFor, ENERGY_DEMO, LAB_DEMO } from './pageScripts';
import type { DemoAction, DemoScript } from './script';

describe('page tour timelines', () => {
  for (const s of Object.values(DEMO_SCRIPTS)) {
    it(`${s.id}: ordered, within its length, starts at a baseline and ends`, () => {
      const at = s.steps.map((x) => x.at);
      expect(at).toEqual([...at].sort((a, b) => a - b));
      expect(Math.max(...at)).toBeLessThanOrEqual(s.seconds);
      expect(s.steps[0]!.run.do).toBe('baseline');
      expect(s.steps[s.steps.length - 1]!.run.do).toBe('end');
    });
  }

  it('the Demo button plays the page tour, or the twin tour where a page has none', () => {
    expect(demoFor('energy', false)).toBe('energy');
    expect(demoFor('lab', false)).toBe('lab');
    expect(demoFor('learn', false)).toBe('learn');
    expect(demoFor('learn', true)).toBe('twin');
    expect(demoFor('twin', false)).toBe('twin');
    expect(demoFor('model', false)).toBe('twin');
    expect(demoFor('about', false)).toBe('twin');
  });

  it('the energy sweep moves linearly and ends', () => {
    const a = { do: 'energySweep', from: 0, to: 300, seconds: 10 } as const;
    expect(sweepAt(a, 4, 4)).toBe(0);
    expect(sweepAt(a, 4, 9)).toBe(150);
    expect(sweepAt(a, 4, 14)).toBe(300);
    expect(sweepAt(a, 4, 14.1)).toBeNull();
  });
});

/** Plays a tour headlessly: page actions on the real stores, clicks applied as their effect. */
function play(script: DemoScript, tick: (dt: number) => void) {
  const captions: { at: number; gen?: string; text: string }[] = [];
  let t = -1e-6;
  const perform = (a: DemoAction): void => {
    if (performPage(a)) return;
    if (a.do === 'baseline') setup(script);
    else if (a.do === 'click') perform(a.effect);
    else if (a.do === 'select') useSceneStore.getState().select(a.machine);
    else if (a.do === 'caption') captions.push({ at: t, text: a.text });
    else if (a.do === 'captionFrom') captions.push({ at: t, gen: a.gen, text: pageCaption(a.gen)! });
  };
  const env: DemoEnv = { perform };
  const dt = 0.1;
  while (t < script.seconds) {
    const next = t + dt;
    runDue(script.steps, t, next, env);
    t = next;
    tick(dt);
  }
  if (process.env.DEMO_CAPTIONS) for (const c of captions) console.log(`${c.at.toFixed(1)} ${c.text}`);
  return captions;
}

describe('Energy tour against the real energy store', () => {
  it('captions quote the analysis and the schedule rerun, and stopping restores the page', () => {
    useEnergy.getState().load('healthy');
    useEnergy.setState({ at: 42 });
    const captions = play(ENERGY_DEMO, () => {});
    const e = useEnergy.getState();
    expect(e.name).toBe('mixer-overload-filler-stop');
    const top = topFlag(e.analysis.flags)!;
    expect(top).not.toBeNull();
    expect(useSceneStore.getState().selected).toBe(top.machine);
    const by = (g: string) => captions.find((c) => c.gen === g)!.text;
    expect(by('energy-flags')).toMatch(new RegExp(`^${e.analysis.flags.length} flags`));
    expect(by('energy-flag')).toContain(`${top.excessKwh.toFixed(2)} kWh`);
    const s = e.schedule!;
    expect(e.delays).toEqual({ M1: 30 });
    expect(by('energy-schedule')).toContain(s.base.peakKw.toFixed(1));
    expect(by('energy-schedule')).toContain(`${s.shifted.kwh.toFixed(0)} kWh`);
    teardown(ENERGY_DEMO);
    expect(useEnergy.getState().name).toBe('healthy');
    expect(useEnergy.getState().at).toBe(42);
    expect(useEnergy.getState().schedule).toBeNull();
  });
});

describe('Lab tour against the real lab store', () => {
  it('stops the capper, captions the cascade it caused, compares, repairs, and resets on stop', () => {
    const captions = play(LAB_DEMO, (dt) => { tickLab(dt * 1000); flushLab(); });
    const l = useLab.getState();
    const by = (g: string) => captions.find((c) => c.gen === g)!.text;
    expect(l.roots).toEqual(['M5']);
    const cascade = by('lab-cascade');
    expect(cascade).toMatch(new RegExp(`^The ${MACHINES.M5.short.toLowerCase()} stopped\\. Then `));
    for (const id of ['M4', 'M6'] as const) expect(cascade).toContain(MACHINES[id].short.toLowerCase());
    expect(by('lab-output')).toMatch(/^By \d\d:\d\d, [\d,]+ bottles not produced/);
    expect(by('lab-compare')).toMatch(/^Bottles lost over the next 4 h: carry on [\d,]+, slow the line [\d,]+, stop for maintenance now [\d,]+\./);
    expect(by('lab-recovery')).toMatch(/machines are running again/);
    teardown(LAB_DEMO);
    expect(useLab.getState().name).toBe('healthy');
    expect(useLab.getState().roots).toEqual([]);
    expect(useLab.getState().speed).toBe(1);
  });
});
