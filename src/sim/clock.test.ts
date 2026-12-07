import { describe, expect, it } from 'vitest';
import { advance, createClock, setPaused, setSpeed } from './clock';

describe('clock', () => {
  it('1x gives one step per second, carrying the remainder', () => {
    let c = createClock(1);
    let r = advance(c, 600);
    expect(r.steps).toBe(0);
    c = r.clock;
    r = advance(c, 600);
    expect(r.steps).toBe(1);
    expect(r.clock.acc).toBeCloseTo(200, 9);
  });

  it('5x and 30x scale the step rate', () => {
    expect(advance(createClock(5), 1000).steps).toBe(5);
    expect(advance(createClock(30), 1000).steps).toBe(30);
    expect(advance(setSpeed(createClock(1), 30), 100).steps).toBe(3);
  });

  it('pause yields no steps and drops the backlog', () => {
    const c = setPaused({ ...createClock(5), acc: 150 }, true);
    expect(c.acc).toBe(0);
    expect(advance(c, 5000).steps).toBe(0);
  });

  it('caps a huge gap (background tab) instead of catching up', () => {
    const r = advance(createClock(30), 60_000);
    expect(r.steps).toBe(120);
    expect(r.clock.acc).toBe(0);
  });

  it('ignores negative or invalid elapsed time', () => {
    expect(advance(createClock(1), -50).steps).toBe(0);
    expect(advance(createClock(1), NaN).steps).toBe(0);
  });
});
