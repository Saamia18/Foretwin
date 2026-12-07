import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { CLAY, desaturate, heatColor, statusHex, tokenHex } from './palette';

describe('palette', () => {
  it('heat ramps cream -> amber -> terracotta, staying cream through normal running', () => {
    expect(heatColor(0).getHexString()).toBe(new Color(CLAY.ivory).getHexString());
    expect(heatColor(0.25).getHexString()).toBe(new Color(CLAY.ivory).getHexString());
    expect(heatColor(0.6).getHexString()).toBe(new Color(CLAY.amber).getHexString());
    expect(heatColor(1).getHexString()).toBe(new Color(CLAY.terracotta).getHexString());
  });

  it('heat clamps and handles NaN', () => {
    expect(heatColor(-2).equals(heatColor(0))).toBe(true);
    expect(heatColor(9).equals(heatColor(1))).toBe(true);
    expect(heatColor(NaN).equals(heatColor(0))).toBe(true);
  });

  it('gets warmer (less blue) as heat rises', () => {
    let prev = heatColor(0).b;
    for (let h = 0.1; h <= 1; h += 0.1) {
      const b = heatColor(h).b;
      expect(b).toBeLessThanOrEqual(prev + 1e-9);
      prev = b;
    }
  });

  it('maps every status to a token colour', () => {
    expect(statusHex('normal')).toBe('#8A9A6B');
    expect(statusHex('critical')).toBe('#C8643B');
    expect(statusHex('stopped')).toBe(tokenHex('faint'));
  });

  it('desaturate moves towards grey', () => {
    const c = new Color('#C8643B');
    const g = desaturate(c, 1);
    expect(g.r).toBeCloseTo(g.g, 6);
    expect(desaturate(c, 0).equals(c)).toBe(true);
  });
});
