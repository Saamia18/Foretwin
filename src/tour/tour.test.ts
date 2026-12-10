import { describe, expect, it } from 'vitest';
import { firstStep, move, presentSteps, stepFrom, TOUR_STEPS, type TourStep } from './steps';
import { markTourDone, TOUR_KEY, tourDone } from './storage';

const S: TourStep[] = ['a', 'b', 'c', 'd', 'e'].map((target) => ({ target, title: target, body: target }));
const on = (...ids: string[]) => (t: string) => ids.includes(t);

describe('tour steps', () => {
  it('skips steps whose target is not on the page', () => {
    expect(firstStep(S, on('b', 'd'))).toBe(1);
    expect(stepFrom(S, 1, 1, on('b', 'd'))).toBe(3);
    expect(stepFrom(S, 3, -1, on('b', 'd'))).toBe(1);
    expect(presentSteps(S, on('b', 'd'))).toEqual([1, 3]);
  });
  it('has no tour on a page with none of the targets', () => {
    expect(firstStep(S, on())).toBeNull();
  });
  it('finishes on next at the last present step and stays on back at the first', () => {
    const has = on('b', 'c', 'd');
    expect(move(S, 3, 1, has)).toEqual({ kind: 'finish' });
    expect(move(S, 1, -1, has)).toEqual({ kind: 'stay' });
    expect(move(S, 1, 1, has)).toEqual({ kind: 'go', index: 2 });
    expect(move(S, 2, -1, has)).toEqual({ kind: 'go', index: 1 });
    // The ends of the whole list too.
    expect(move(S, 4, 1, on('a', 'e'))).toEqual({ kind: 'finish' });
    expect(move(S, 0, -1, on('a', 'e'))).toEqual({ kind: 'stay' });
  });
  it('uses unique targets and short copy', () => {
    const t = TOUR_STEPS.map((s) => s.target);
    expect(new Set(t).size).toBe(t.length);
    for (const s of TOUR_STEPS) expect(s.body.length).toBeLessThanOrEqual(140);
  });
});

describe('tour storage', () => {
  it('remembers completion', () => {
    const m = new Map<string, string>();
    const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(tourDone(st)).toBe(false);
    markTourDone(st);
    expect(m.get(TOUR_KEY)).toBe('done');
    expect(tourDone(st)).toBe(true);
  });
  it('survives storage that throws or is missing', () => {
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(tourDone(bad)).toBe(false);
    expect(() => markTourDone(bad)).not.toThrow();
    expect(tourDone(undefined)).toBe(false);
  });
});
