/**
 * Runs the fixed-threshold baseline alarm (src/sim/baseline-alarm.ts) over the training runs (to
 * choose the persistence on validation seeds) and the held-out test runs, and writes
 * ml/out/baseline_<split>.csv (run_id, machine, t, alarm), so the Python evaluation can score it
 * without re-implementing it. Part of `npm run ml`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALARM_LIMITS, runAlarm } from '../src/sim/baseline-alarm';
import { MACHINE_IDS } from '../src/sim/types';
import { readRuns } from './lib/rawData';

const OUT = join('ml', 'out');
mkdirSync(OUT, { recursive: true });
for (const split of ['train', 'test'] as const) {
  const rows = ['run_id,machine,t,alarm'];
  for (const run of readRuns(split)) {
    for (const m of MACHINE_IDS) {
      const series = run.series[m];
      runAlarm(series, ALARM_LIMITS[m]).forEach((a, i) => rows.push(`${run.runId},${m},${series[i]!.t},${a ? 1 : 0}`));
    }
  }
  const file = join(OUT, `baseline_${split}.csv`);
  writeFileSync(file, rows.join('\n') + '\n');
  console.log(`wrote ${file}: ${rows.length - 1} samples`);
}
