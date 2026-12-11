import { describe, expect, it } from 'vitest';
import { delayText, isSkab, isSkabV2 } from './skab';

describe('SKAB block helpers', () => {
  it('reads the SKAB block only when it has the expected shape', () => {
    expect(isSkab(undefined)).toBe(false);
    expect(isSkab({ test: {} })).toBe(false);
    expect(isSkabV2({ test: { model: {}, baseline: {} }, files: [], limits: [], setup: {} })).toBe(true);
    expect(isSkabV2(null)).toBe(false);
    expect(isSkab({ test: { model: {}, baseline: {} }, files: [], limits: [], setup: {} })).toBe(true);
  });
  it('describes detection delay in words, never as a lead time', () => {
    expect(delayText(null)).toBe('not detected');
    expect(delayText({ delay_s: 88.4, alerting_at_start: false })).toBe('88 s after the start');
    expect(delayText({ delay_s: 0, alerting_at_start: true })).toBe('0 s after the start (already alerting before it)');
  });
});
