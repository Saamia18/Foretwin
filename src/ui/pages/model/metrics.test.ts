import { describe, expect, it } from 'vitest';
import { dec, isExternal, isMetrics, leadText, mins, pct } from './metrics';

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
  it('reads the external check only when it has the expected shape', () => {
    expect(isExternal(undefined)).toBe(false);
    expect(isExternal({ test: {} })).toBe(false);
    expect(isExternal({ test: { model: {}, baseline: {} }, events: [], limits: [] })).toBe(true);
  });
  it('describes external lead times in words', () => {
    expect(leadText(null)).toBe('No alert');
    expect(leadText({ first_alert: '', lead_hours: 2.25, at_lookback_limit: false })).toBe('2.3 h before start');
    expect(leadText({ first_alert: '', lead_hours: -1, at_lookback_limit: false })).toBe('1.0 h after start');
    expect(leadText({ first_alert: '', lead_hours: 168, at_lookback_limit: true })).toBe('168.0 h before start (look-back limit)');
  });
});
