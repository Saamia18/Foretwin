import { describe, expect, it } from 'vitest';
import { dec, isExternal, isExternalV2, isMetrics, leadText, mins, pct, v2Verdict } from './metrics';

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
  it('compares external v2 with v1 in plain words', () => {
    const side = (precision: number, recall: number, fa: number, share: number) => ({
      precision, recall, f1: 0, confusion: { tp: 0, fp: 0, fn: 0, tn: 0 }, false_alarms_per_day: fa, alert_share_healthy: share,
    });
    expect(isExternalV2({ test: { model: {}, baseline: {} }, events: [] })).toBe(false);
    expect(v2Verdict(side(0.05, 0.99, 8, 0.5), side(0.15, 0.99, 2, 0.2))).toEqual({ better: true, text: 'v2 is better than v1 on precision, false alarms per day, share of healthy time in alert, and no worse on the rest.' });
    expect(v2Verdict(side(0.05, 0.99, 8, 0.5), side(0.15, 0.9, 2, 0.2)).better).toBe(false);
    expect(v2Verdict(side(0.05, 0.99, 8, 0.5), side(0.05, 0.99, 8, 0.5)).better).toBe(false);
  });
});
