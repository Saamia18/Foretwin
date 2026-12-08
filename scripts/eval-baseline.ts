/**
 * Runs the fixed-threshold baseline alarm (src/sim/baseline-alarm.ts) over the held-out test
 * runs and writes ml/out/baseline_test.csv (run_id, machine, t, alarm), so ml/evaluate.py can
 * score it without re-implementing it in Python. Part of `npm run ml`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALARM_LIMITS, runAlarm } from '../src/sim/baseline-alarm';
import { MACHINE_IDS } from '../src/sim/types';
import { readRuns } from './lib/rawData';

const OUT = join('ml', 'out');
mkdirSync(OUT, { recursive: true });
const rows = ['run_id,machine,t,alarm'];
for (const run of readRuns('test')) {
  for (const m of MACHINE_IDS) {
    const series = run.series[m];
    runAlarm(series, ALARM_LIMITS[m]).forEach((a, i) => rows.push(`${run.runId},${m},${series[i]!.t},${a ? 1 : 0}`));
  }
}
writeFileSync(join(OUT, 'baseline_test.csv'), rows.join('\n') + '\n');
console.log(`wrote ${join(OUT, 'baseline_test.csv')}: ${rows.length - 1} samples`);
