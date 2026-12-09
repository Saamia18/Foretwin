import { describe, expect, it } from 'vitest';
import { Ring } from './ring';

describe('ring buffer', () => {
  it('keeps the last n values, oldest first', () => {
    const r = new Ring(3);
    expect(r.length).toBe(0);
    expect(r.latest()).toBeNaN();
    [1, 2, 3, 4, 5].forEach((v) => r.push(v));
    expect(r.length).toBe(3);
    expect(r.toArray()).toEqual([3, 4, 5]);
    expect(r.at(0)).toBe(3);
  });

  it('latest skips gaps', () => {
    const r = new Ring(4);
    r.push(1);
    r.push(NaN);
    expect(r.latest()).toBe(1);
    r.clear();
    expect(r.toArray()).toEqual([]);
  });
});
