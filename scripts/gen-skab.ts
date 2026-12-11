/**
 * npm run ml:skab (step 1 of 2)
 * SKAB water-pump testbed, read from ml/external/skab/SKAB-master/data (git-ignored, never downloaded
 * here). Keeps the recorded ~1 s rows (no resampling), splits experiment files deterministically
 * (scripts/lib/skab.ts) and computes windowed features (60 samples, stride 5) with src/ml/features.ts.
 * Writes ml/data/skab_features.csv and ml/out/skab_files.json.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STRIDE, WINDOW } from '../src/ml/features';
import { parseSeconds } from './lib/metropt';
import { describe, firstAnomaly, orderFiles, parseSkab, SKAB_CHANNELS, SKAB_FEATURE_NAMES, skabWindows, splitOf, type Split } from './lib/skab';

const DATA = join('ml', 'external', 'skab', 'SKAB-master', 'data');
if (!existsSync(DATA)) {
  console.error(`Missing ${DATA}. Extract the SKAB repository into ml/external/skab/ first.`);
  process.exit(1);
}

const FREE = 'anomaly-free';
const experiments = orderFiles(
  readdirSync(DATA, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== FREE)
    .flatMap((d) => readdirSync(join(DATA, d.name)).filter((f) => /^\d+\.csv$/.test(f)).map((f) => ({ folder: d.name, name: f.slice(0, -4) }))),
);
const all: Array<{ folder: string; name: string; split: Split; order: number | null }> = experiments.map((f, i) => ({ ...f, split: splitOf(i), order: i }));
const freePath = join(DATA, FREE, `${FREE}.csv`);
if (existsSync(freePath)) all.push({ folder: FREE, name: FREE, split: 'train', order: null });

const f = (v: number) => (Number.isFinite(v) ? String(Number(v.toPrecision(8))) : '');
const out = [['file', 'split', 'end', 't_end_s', 'anomaly_start_s', 'label', 'pre_anomaly', ...SKAB_FEATURE_NAMES].join(',')];
const files: Array<Record<string, unknown> & { split: Split }> = [];
for (const file of all) {
  const id = `${file.folder}/${file.name}`;
  const csv = parseSkab(readFileSync(join(DATA, file.folder, `${file.name}.csv`), 'utf8'), parseSeconds);
  if (file.folder !== FREE && !csv.anomaly) throw new Error(`${id} has no anomaly column`);
  const t0 = csv.seconds[0]!;
  const first = firstAnomaly(csv.anomaly);
  const start = first < 0 ? null : csv.seconds[first]! - t0;
  const gaps = csv.seconds.slice(1).map((s, i) => s - csv.seconds[i]!);
  const windows = skabWindows(csv.values, csv.anomaly);
  for (const w of windows) out.push([id, file.split, w.end, csv.seconds[w.end]! - t0, start ?? '', w.label, w.preAnomaly ? 1 : 0, ...w.features.map(f)].join(','));
  files.push({
    file: id, split: file.split, order: file.order, description: file.folder === FREE ? 'Normal mode (anomaly-free)' : describe(file.folder, file.name),
    rows: csv.seconds.length, skipped_rows: csv.skipped, duration_s: csv.seconds.at(-1)! - t0, anomaly_start_s: start, anomaly_start_row: first < 0 ? null : first,
    first_window_end_s: windows.length ? csv.seconds[windows[0]!.end]! - t0 : null,
    anomaly_rows: csv.anomaly ? csv.anomaly.filter((a) => a >= 0.5).length : 0,
    max_gap_s: gaps.length ? Math.max(...gaps) : null, gaps_over_1s: gaps.filter((g) => g > 1).length, windows: windows.length,
  });
}

mkdirSync(join('ml', 'data'), { recursive: true });
mkdirSync(join('ml', 'out'), { recursive: true });
writeFileSync(join('ml', 'data', 'skab_features.csv'), out.join('\n') + '\n');
writeFileSync(join('ml', 'out', 'skab_files.json'), JSON.stringify({ window: WINDOW, stride: STRIDE, channels: SKAB_CHANNELS, files }, null, 1) + '\n');
const count = (s: Split) => files.filter((x) => x.split === s).length;
console.log(`SKAB: ${files.length} files (train ${count('train')}, validation ${count('validation')}, test ${count('test')}), ${out.length - 1} windows`);
