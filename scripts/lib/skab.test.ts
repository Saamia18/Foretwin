import { describe as suite, expect, it } from 'vitest';
import { STATS, WINDOW } from '../../src/ml/features';
import { parseSeconds } from './metropt';
import { describe, firstAnomaly, orderFiles, parseSkab, SKAB_CHANNELS, SKAB_FEATURE_NAMES, skabWindows, splitOf } from './skab';

suite('SKAB external check helpers', () => {
  it('orders files by folder then numeric name and splits by index mod 4', () => {
    const files = [{ folder: 'valve1', name: '10' }, { folder: 'other', name: '2' }, { folder: 'valve1', name: '9' }, { folder: 'other', name: '10' }];
    expect(orderFiles(files).map((f) => `${f.folder}/${f.name}`)).toEqual(['other/2', 'other/10', 'valve1/9', 'valve1/10']);
    expect([0, 1, 2, 3, 4, 7].map(splitOf)).toEqual(['train', 'train', 'validation', 'test', 'train', 'test']);
  });

  it('parses semicolon CSVs, keeps label columns out of the values and skips bad rows', () => {
    const header = ['datetime', ...SKAB_CHANNELS.map((c) => c.column), 'anomaly', 'changepoint'].join(';');
    const row = (t: string, a: number) => [t, ...SKAB_CHANNELS.map((_, i) => i + 1), a, 0].join(';');
    const csv = parseSkab([header, row('2020-03-09 10:14:33', 0), 'bad;row', row('2020-03-09 10:14:34', 1)].join('\n'), parseSeconds);
    expect(csv.values).toHaveLength(2);
    expect(csv.values[0]).toHaveLength(SKAB_CHANNELS.length);
    expect(csv.seconds[1]! - csv.seconds[0]!).toBe(1);
    expect(csv.anomaly).toEqual([0, 1]);
    expect(csv.skipped).toBe(1);
    expect(() => parseSkab('datetime;Current\n', parseSeconds)).toThrow();
  });

  it('builds 60-row windows labelled by the last row, normal only before the first anomaly', () => {
    expect(SKAB_FEATURE_NAMES).toHaveLength(SKAB_CHANNELS.length * STATS.length + 1);
    const n = WINDOW + 10;
    const values = Array.from({ length: n }, (_, i) => SKAB_CHANNELS.map(() => i));
    const anomaly = values.map((_, i) => (i >= WINDOW + 2 ? 1 : 0));
    expect(firstAnomaly(anomaly)).toBe(WINDOW + 2);
    const w = skabWindows(values, anomaly);
    expect(w.map((x) => x.end)).toEqual([59, 64, 69]);
    expect(w.map((x) => x.label)).toEqual([0, 1, 1]);
    expect(w.map((x) => x.preAnomaly)).toEqual([true, false, false]);
    expect(w[0]!.features[SKAB_FEATURE_NAMES.indexOf('vib_acc1_peak')]).toBe(WINDOW - 1);
    expect(skabWindows(values, null).every((x) => x.preAnomaly && x.label === 0)).toBe(true);
  });

  it('describes anomalies with the README wording', () => {
    expect(describe('valve2', '3')).toBe('Closing the valve at the outlet of the flow from the pump.');
    expect(describe('other', '13')).toBe('Two-phase flow supply to the pump inlet (cavitation)');
  });
});
