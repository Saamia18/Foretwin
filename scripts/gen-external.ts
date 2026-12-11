/**
 * npm run ml:external (step 1 of 2)
 * MetroPT-3 air compressor (UCI dataset 791), read from ml/external/ (git-ignored, never downloaded
 * here). Measures the real sampling interval from timestamp gaps, resamples to 1 minute (mean of the
 * raw samples in each minute) so one sample is one minute like the simulator, and computes windowed
 * features (60 samples, stride 5) with channelStats from src/ml/features.ts.
 * Also computes compressor duty features from COMP (for the v2 adaptive-baseline check).
 * Writes ml/data/external_features.csv, ml/data/external_duty.csv and ml/out/external_sampling.json.
 */
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { STRIDE, WINDOW } from '../src/ml/features';
import { COMP_COLUMN, DUTY_FEATURE_NAMES, dutyWindows, EXT_CHANNELS, EXT_FEATURE_NAMES, externalWindows, histogramMedian, isLoadStart, isoMinute, MinuteBinner, parseMinute, parseSeconds } from './lib/metropt';

const CSV = join('ml', 'external', 'MetroPT3(AirCompressor).csv');
if (!existsSync(CSV)) {
  console.error(`Missing ${CSV}. Place the MetroPT-3 CSV from UCI (dataset 791) in ml/external/ first.`);
  process.exit(1);
}

const rl = createInterface({ input: createReadStream(CSV), crlfDelay: Infinity });
const binner = new MinuteBinner(EXT_CHANNELS.length);
const duty = new MinuteBinner(1);
const loadStarts = new Map<number, number>();
let prevComp: { sec: number; comp: number } | null = null;
let compCol = -1;
const gaps = new Map<number, number>();
let cols: number[] = [];
let tsCol = -1;
let rows = 0;
let skipped = 0;
let prev: number | null = null;
let first = '';
let last = '';
for await (const line of rl) {
  const parts = line.split(',');
  if (tsCol < 0) {
    tsCol = parts.indexOf('timestamp');
    cols = EXT_CHANNELS.map((c) => parts.indexOf(c.column));
    compCol = parts.indexOf(COMP_COLUMN);
    if (tsCol < 0 || compCol < 0 || cols.some((i) => i < 0)) throw new Error(`Unexpected header: ${line}`);
    continue;
  }
  const ts = parts[tsCol]!;
  const values = cols.map((i) => Number(parts[i]));
  if (!ts || values.some((v) => !Number.isFinite(v))) {
    skipped++;
    continue;
  }
  const sec = parseSeconds(ts);
  if (prev !== null) {
    const d = Math.round(sec - prev);
    gaps.set(d, (gaps.get(d) ?? 0) + 1);
  }
  prev = sec;
  if (!first) first = ts;
  last = ts;
  const minute = parseMinute(ts);
  binner.add(minute, values);
  const comp = Number(parts[compCol]);
  if (Number.isFinite(comp)) {
    duty.add(minute, [comp < 0.5 ? 1 : 0]);
    if (isLoadStart(prevComp, sec, comp)) loadStarts.set(minute, (loadStarts.get(minute) ?? 0) + 1);
    prevComp = { sec, comp };
  }
  rows++;
}

const { start, series, covered } = binner.grid();
const windows = externalWindows(start, series, covered);
const f = (v: number) => (Number.isFinite(v) ? String(Number(v.toPrecision(8))) : '');
const out = [['t_end', 'coverage', ...EXT_FEATURE_NAMES].join(',')];
for (const w of windows) out.push([isoMinute(w.endMinute), w.coverage, ...w.features.map(f)].join(','));

mkdirSync(join('ml', 'data'), { recursive: true });
mkdirSync(join('ml', 'out'), { recursive: true });
writeFileSync(join('ml', 'data', 'external_features.csv'), out.join('\n') + '\n');

const dg = duty.grid();
if (dg.start !== start) throw new Error('COMP grid does not line up with the channel grid');
const starts = dg.series.map((_, i) => loadStarts.get(start + i) ?? 0);
const dutyOut = [['t_end', ...DUTY_FEATURE_NAMES].join(',')];
for (const w of dutyWindows(start, dg.series.map((r) => r[0]!), starts, dg.covered)) dutyOut.push([isoMinute(w.endMinute), ...w.features.map(f)].join(','));
writeFileSync(join('ml', 'data', 'external_duty.csv'), dutyOut.join('\n') + '\n');

const total = [...gaps.values()].reduce((a, b) => a + b, 0);
const top = [...gaps.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([seconds, count]) => ({ seconds, share: count / total }));
const sampling = {
  rows, skipped_rows: skipped, first_timestamp: first, last_timestamp: last,
  median_interval_s: histogramMedian(gaps), common_intervals: top,
  gaps_over_1h: [...gaps.entries()].filter(([d]) => d > 3600).reduce((a, [, c]) => a + c, 0),
  minutes_in_span: series.length, minutes_with_data: covered.filter(Boolean).length,
  resample: 'mean of the raw samples in each 1-minute bin; minutes with no samples are left empty (skipped by the feature code)',
  window: WINDOW, stride: STRIDE, windows_written: windows.length,
};
writeFileSync(join('ml', 'out', 'external_sampling.json'), JSON.stringify(sampling, null, 1) + '\n');
console.log(`read ${rows} rows (${skipped} skipped), ${first} to ${last}; median interval ${sampling.median_interval_s} s; ` +
  `${sampling.minutes_with_data} of ${series.length} minutes have data; wrote ${windows.length} windows`);
