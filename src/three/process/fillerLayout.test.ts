import { describe, expect, it } from 'vitest';
import { FILL_FROM, FILL_TO, STATIONS, fillFor, starAngle, stationStates } from './fillerLayout';

describe('filler carousel', () => {
  it('has 16 stations, bottles only on the front arc (z > 0), filled more the further round they are', () => {
    const s = stationStates(0.13);
    expect(s).toHaveLength(STATIONS);
    const withBottle = s.filter((x) => x.bottle);
    expect(withBottle.length).toBeGreaterThanOrEqual(7);
    expect(withBottle.length).toBeLessThanOrEqual(8);
    for (const b of withBottle) expect(b.z).toBeGreaterThan(0);
    const byProgress = [...withBottle].sort((a, b) => a.progress - b.progress);
    for (let i = 1; i < byProgress.length; i++) expect(byProgress[i]!.fill).toBeGreaterThanOrEqual(byProgress[i - 1]!.fill);
  });

  it('a stopped carousel keeps part-filled bottles part-filled (state depends only on the angle)', () => {
    expect(stationStates(0.7)).toEqual(stationStates(0.7));
    expect(stationStates(0.7).some((x) => x.fill > 0.05 && x.fill < 0.95)).toBe(true);
  });

  it('turning moves a bottle from infeed towards outfeed and fills it', () => {
    const a = stationStates(0.2)[7]!;
    const b = stationStates(0.4)[7]!;
    expect(b.progress).toBeGreaterThan(a.progress);
    expect(b.fill).toBeGreaterThanOrEqual(a.fill);
  });

  it('fill curve: empty before the valve, full after, valve open only in between', () => {
    expect(fillFor(FILL_FROM - 0.01)).toBe(0);
    expect(fillFor(FILL_TO + 0.01)).toBe(1);
    const s = stationStates(0.31);
    for (const x of s) expect(x.filling).toBe(x.bottle && x.progress > FILL_FROM && x.progress < FILL_TO);
  });

  it('star-wheels turn the other way at matching surface speed', () => {
    expect(starAngle(1, 0.86, 0.27)).toBeCloseTo(-0.86 / 0.27, 12);
  });
});
