import { describe, expect, it } from 'vitest';
import { flushLab, tickLab, useLab } from './labStore';

const run = (samples: number) => { for (let i = 0; i < samples; i++) tickLab(1000); flushLab(); };

describe('What-If Lab store', () => {
  it('a healthy plant counts nothing lost and has no cascade', () => {
    run(5);
    const s = useLab.getState();
    expect(s.origin).toBeNull();
    expect(s.lostBottles).toBe(0);
    expect(s.timeline).toEqual([]);
  });

  it('stopping the filler spreads through the plant and counts bottles not produced against the fault-free copy', () => {
    useLab.getState().breakMachine('M4', 'stop', 0);
    run(40);
    const s = useLab.getState();
    expect(s.origin).not.toBeNull();
    expect(s.roots).toEqual(['M4']);
    const m = (id: string) => s.timeline.find((e) => e.machine === id);
    expect(m('M4')?.state).toBe('tripped');
    expect(m('M5')?.state).toBe('starved');
    expect(s.lostBottles).toBeGreaterThan(0);
    expect(s.output.faultFree).not.toBeNull();
    expect(s.output.actual).toBeLessThan(s.output.faultFree!);
  });

  it('compares actions from the current state with real forward runs', () => {
    useLab.getState().compare('M4', 1);
    const c = useLab.getState().comparison!;
    expect(c.outcomes.map((o) => o.action)).toEqual(['carry-on', 'slow', 'maintain']);
    const by = Object.fromEntries(c.outcomes.map((o) => [o.action, o]));
    expect(by.maintain!.lostBottles).toBeLessThan(by['carry-on']!.lostBottles);
  });

  it('loading a named scenario resets the counters and starts the cascade at the fault', () => {
    useLab.getState().load('capper-jam');
    const s = useLab.getState();
    expect(s.name).toBe('capper-jam');
    expect(s.roots).toEqual(['M5']);
    expect(s.lostBottles).toBe(0);
    expect(s.comparison).toBeNull();
  });
});
