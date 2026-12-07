import { describe, expect, it } from 'vitest';
import { Rng, clamp, deriveSeed } from './rng';

describe('Rng', () => {
  it('is deterministic for a seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect(Array.from({ length: 50 }, () => a.next())).toEqual(Array.from({ length: 50 }, () => b.next()));
  });

  it('differs across seeds and stays in [0, 1)', () => {
    const a = new Rng(1);
    const b = new Rng(2);
    const xs = Array.from({ length: 10000 }, () => a.next());
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(a.next()).not.toBe(b.next());
  });

  it('resumes exactly from a saved state', () => {
    const a = new Rng(7);
    a.next();
    const saved = a.state;
    const expected = [a.next(), a.gauss()];
    const b = new Rng(saved);
    expect([b.next(), b.gauss()]).toEqual(expected);
  });

  it('gauss has mean ~0 and sd ~1', () => {
    const r = new Rng(3);
    const xs = Array.from({ length: 20000 }, () => r.gauss());
    const m = xs.reduce((s, x) => s + x, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length);
    expect(Math.abs(m)).toBeLessThan(0.03);
    expect(Math.abs(sd - 1)).toBeLessThan(0.03);
  });

  it('int is inclusive and in range', () => {
    const r = new Rng(9);
    const xs = new Set(Array.from({ length: 2000 }, () => r.int(3, 6)));
    expect([...xs].sort()).toEqual([3, 4, 5, 6]);
  });

  it('deriveSeed separates streams', () => {
    expect(deriveSeed(1, 'a')).toBe(deriveSeed(1, 'a'));
    expect(deriveSeed(1, 'a')).not.toBe(deriveSeed(1, 'b'));
    expect(deriveSeed(1, 'a')).not.toBe(deriveSeed(2, 'a'));
  });

  it('clamp', () => {
    expect([clamp(-1, 0, 1), clamp(0.5, 0, 1), clamp(2, 0, 1)]).toEqual([0, 0.5, 1]);
  });
});
