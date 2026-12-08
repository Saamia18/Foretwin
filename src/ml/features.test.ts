import { describe, expect, it } from 'vitest';
import { CHANNEL_SPECS } from '../sim/config';
import { FEATURE_NAMES, channelStats, correlation, windowEnds, windowFeatures } from './features';

describe('channelStats (hand-computed)', () => {
  it('matches values worked out by hand for 1, 2, 3, 4', () => {
    const s = channelStats([1, 2, 3, 4]);
    expect(s.mean).toBeCloseTo(2.5, 12);
    expect(s.std).toBeCloseTo(Math.sqrt(1.25), 12); // deviations +-0.5, +-1.5 -> m2 = 1.25
    expect(s.rms).toBeCloseTo(Math.sqrt(7.5), 12); // (1 + 4 + 9 + 16) / 4
    expect(s.peak).toBe(4);
    expect(s.kurt).toBeCloseTo(2.5625 / 1.5625 - 3, 12); // m4 = 2.5625
    expect(s.slope).toBeCloseTo(60, 12); // 1 per sample = 60 per sim-hour
  });

  it('skips NaN but keeps sample positions for the slope', () => {
    const s = channelStats([0, NaN, 2]);
    expect(s.mean).toBe(1);
    expect(s.slope).toBeCloseTo(60, 12);
  });

  it('is flat and neutral where it should be', () => {
    expect(channelStats([3, 3, 3]).kurt).toBe(0);
    expect(channelStats([NaN, NaN])).toEqual({ mean: 1, std: 0, rms: 1, peak: 1, kurt: 0, slope: 0 });
  });
});

describe('correlation', () => {
  it('is +1, -1 and 0 for simple cases', () => {
    expect(correlation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 12);
    expect(correlation([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1, 12);
    expect(correlation([1, 2, 3], [5, 5, 5])).toBe(0);
  });
});

describe('windowFeatures', () => {
  it('normalises by the nominal value so a nominal machine sits at 1', () => {
    const spec = CHANNEL_SPECS.M4;
    const w = Array.from({ length: 60 }, () => ({
      temp: spec.temp.nominal, vib: spec.vib.nominal, press: spec.press.nominal, energy: spec.energy.nominal, load: 0.75,
    }));
    const f = windowFeatures(w, 'M4');
    expect(f).toHaveLength(FEATURE_NAMES.length);
    const get = (name: string) => f[FEATURE_NAMES.indexOf(name)]!;
    for (const c of ['temp', 'vib', 'press', 'energy']) {
      expect(get(`${c}_mean`)).toBeCloseTo(1, 12);
      expect(get(`${c}_std`)).toBeCloseTo(0, 12);
      expect(get(`${c}_slope`)).toBeCloseTo(0, 12);
    }
    expect(get('load_mean')).toBeCloseTo(0.75, 12);
  });

  it('windows end every 5 samples once 60 are available', () => {
    expect(windowEnds(70)).toEqual([59, 64, 69]);
    expect(windowEnds(59)).toEqual([]);
  });
});
