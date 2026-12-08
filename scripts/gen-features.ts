/**
 * npm run gen:features
 * Reads the raw CSVs from gen:data, computes windowed features with src/ml/features.ts (the same
 * code the browser runs) and writes ml/data/features_train.csv and features_test.csv, one row per
 * machine per window, labelled from the window's last sample.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LABELS, MACHINES } from '../src/sim/config';
import { MACHINE_IDS } from '../src/sim/types';
import { FEATURE_NAMES, WINDOW, windowEnds, windowFeatures } from '../src/ml/features';
import { DATA, readRuns } from './lib/rawData';

const LABEL_COLS = [
  'run_id', 'seed', 'run_kind', 'machine', 'machine_type', 't_end',
  'state', 'fail_120', 'ttf', 'fault_type', 'run_fault', 'mode', 'cause_machine', 'run_state', 'onset', 'fail_at',
  'running_frac',
];

const f = (v: number) => (Number.isFinite(v) ? String(Number(v.toPrecision(8))) : '');

for (const split of ['train', 'test'] as const) {
  const runs = readRuns(split);
  const out = [[...LABEL_COLS, ...FEATURE_NAMES].join(',')];
  for (const run of runs) {
    for (const m of MACHINE_IDS) {
      const series = run.series[m];
      const own = run.machine === m;
      for (const end of windowEnds(series.length)) {
        const last = series[end]!;
        const ttf = last.ttf === '' ? null : Number(last.ttf);
        const fail120 = ttf !== null && ttf <= LABELS.riskHorizon ? 1 : 0;
        const win = series.slice(end - WINDOW + 1, end + 1);
        const feats = windowFeatures(win, m);
        // Share of the window's samples where the machine was running (not starved, blocked, tripped or failed).
        const runningFrac = win.filter((s) => s.runState === 'running').length / win.length;
        out.push([
          run.runId, run.seed, run.kind, m, MACHINES[m].type, last.t,
          last.state, fail120, ttf ?? '', last.faultType, own ? run.faultType : '', own ? run.mode : '', last.cause, last.runState,
          own ? run.onset : '', own ? run.failAt : '', f(runningFrac),
          ...feats.map(f),
        ].join(','));
      }
    }
  }
  const file = join(DATA, `features_${split}.csv`);
  writeFileSync(file, out.join('\n') + '\n');
  console.log(`wrote ${file}: ${out.length - 1} windows from ${runs.length} runs, ${FEATURE_NAMES.length} features`);
}
