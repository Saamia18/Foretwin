import { describe, expect, it } from 'vitest';
import { BELT_SPEED, BOTTLES_PER_MINUTE, stepSpin, windSpeed } from './motion';
import { BOTTLE_PITCH } from '../queueLayout';

describe('wind-down', () => {
  it('eases to a stop over about a second, never instantly', () => {
    let s = { speed: 1, phase: 0 };
    s = stepSpin(s, 0, 1 / 60);
    expect(s.speed).toBeGreaterThan(0.9);
    for (let i = 0; i < 90; i++) s = stepSpin(s, 0, 1 / 60);
    expect(s.speed).toBeLessThan(0.05);
    expect(s.phase).toBeGreaterThan(0.2);
  });

  it('stops under reduced motion', () => {
    expect(windSpeed(1, 1, 0.016, true)).toBe(0);
  });

  it('moves bottles at the simulator flow rate at 1x (one pitch per bottle)', () => {
    expect(BELT_SPEED / BOTTLE_PITCH).toBeCloseTo(BOTTLES_PER_MINUTE, 9);
  });
});
