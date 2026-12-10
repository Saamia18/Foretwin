import { describe, expect, it } from 'vitest';
import { STATS, WINDOW } from '../../src/ml/features';
import { EXT_CHANNELS, EXT_FEATURE_NAMES, externalWindows, histogramMedian, isoMinute, MinuteBinner, parseMinute } from './metropt';

describe('MetroPT external check helpers', () => {
  it('parses naive timestamps to whole minutes without timezone shifts', () => {
    const m = parseMinute('2020-02-01 00:00:50');
    expect(m).toBe(parseMinute('2020-02-01 00:00:00'));
    expect(parseMinute('2020-02-01 00:01:00')).toBe(m + 1);
    expect(isoMinute(m)).toBe('2020-02-01 00:00');
  });

  it('finds the typical sampling interval from timestamp gaps', () => {
    const h = new Map([[10, 4], [9, 1], [3600, 1]]);
    expect(histogramMedian(h)).toBe(10);
    expect(histogramMedian(new Map())).toBeNull();
  });

  it('averages samples within a minute and leaves empty minutes as NaN', () => {
    const b = new MinuteBinner(2);
    b.add(100, [1, 10]);
    b.add(100, [3, 30]);
    b.add(102, [5, 50]);
    const g = b.grid();
    expect(g.start).toBe(100);
    expect(g.series[0]).toEqual([2, 20]);
    expect(g.series[1]!.every(Number.isNaN)).toBe(true);
    expect(g.covered).toEqual([true, false, true]);
  });

  it('builds 60-minute windows with one feature per channel and stat', () => {
    expect(EXT_FEATURE_NAMES).toHaveLength(EXT_CHANNELS.length * STATS.length);
    const n = WINDOW + 10;
    const series = Array.from({ length: n }, (_, i) => EXT_CHANNELS.map(() => i));
    const covered = series.map((_, i) => i !== 3);
    const w = externalWindows(1000, series, covered);
    expect(w).toHaveLength(3); // ends at 59, 64, 69
    expect(w[0]!.endMinute).toBe(1000 + WINDOW - 1);
    expect(w[0]!.coverage).toBe(WINDOW - 1);
    expect(w[0]!.features[EXT_FEATURE_NAMES.indexOf('temp_oil_peak')]).toBe(WINDOW - 1);
  });
});
