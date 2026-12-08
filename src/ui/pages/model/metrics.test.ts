import { describe, expect, it } from 'vitest';
import { dec, isMetrics, mins, pct } from './metrics';

describe('model report metrics helpers', () => {
  it('treats anything without the expected shape as missing', () => {
    expect(isMetrics(null)).toBe(false);
    expect(isMetrics('<!doctype html>')).toBe(false);
    expect(isMetrics({ gradual: {} })).toBe(false);
    expect(isMetrics({ gradual: { events: {}, window_level: {} }, feature_importances: [] })).toBe(true);
  });
  it('formats without inventing values', () => {
    expect(pct(0.15)).toBe('15.0%');
    expect(pct(null)).toBe('—');
    expect(dec(0.99649, 3)).toBe('0.996');
    expect(mins(null)).toBe('—');
  });
});
