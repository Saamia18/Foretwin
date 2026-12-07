/**
 * npm run gen:data
 * Runs the simulator headless over the training and test seeds and writes
 *   ml/data/train.csv, ml/data/test.csv            one row per machine per sample
 *   ml/data/train_runs.csv, ml/data/test_runs.csv  one row per run (fault, onset, failure time)
 * then prints runs per fault type.
 */
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CSV_HEADER, FAULT_TYPES, SEEDS, failureTime, planRuns, run, sampleToCsvRow, scenarioFor, seedRange,
  type FaultSpec, type RunPlan,
} from '../src/sim/index';

const OUT = join('ml', 'data');
const MAX_MB = 25;

function describeFault(f: FaultSpec | undefined): { onset: string; failAt: string; detail: string } {
  if (!f) return { onset: '', failAt: '', detail: '' };
  if (f.kind === 'progressive') return { onset: String(f.onset), failAt: String(failureTime(f)), detail: `shape=${f.shape}` };
  const ev = f.events.map((e) => `${e.start}+${e.length}${'mode' in e ? `:${e.mode}` : `:${e.amplitude}`}`).join(' ');
  return { onset: String(f.events[0]?.start ?? ''), failAt: '', detail: ev };
}

function writeSplit(split: 'train' | 'test', seeds: readonly [number, number]): RunPlan[] {
  const plans = planRuns(split, seedRange(seeds));
  const rows: string[] = [CSV_HEADER];
  const runRows: string[] = ['run_id,seed,machine,fault_type,ambient,onset,fail_at,detail'];
  for (const plan of plans) {
    const scenario = scenarioFor(plan);
    for (const s of run(plan.seed, scenario)) rows.push(sampleToCsvRow(plan.runId, plan.seed, s));
    const d = describeFault(scenario.faults[0]);
    runRows.push([plan.runId, plan.seed, plan.machine ?? '', plan.faultType ?? '', scenario.ambient, d.onset, d.failAt, d.detail].join(','));
  }
  const file = join(OUT, `${split}.csv`);
  writeFileSync(file, rows.join('\n') + '\n');
  writeFileSync(join(OUT, `${split}_runs.csv`), runRows.join('\n') + '\n');
  const mb = statSync(file).size / 1e6;
  console.log(`wrote ${file}: ${rows.length - 1} rows, ${mb.toFixed(1)} MB${mb > MAX_MB ? `  WARNING: over ${MAX_MB} MB` : ''}`);
  return plans;
}

mkdirSync(OUT, { recursive: true });
const train = writeSplit('train', SEEDS.train);
const test = writeSplit('test', SEEDS.test);

const count = (plans: RunPlan[], f: string | null) => plans.filter((p) => p.faultType === f).length;
const machines = (plans: RunPlan[], f: string) =>
  [...new Set(plans.filter((p) => p.faultType === f).map((p) => p.machine))].sort().join(' ');
const pad = (s: string | number, n: number) => String(s).padEnd(n);

console.log('\nRuns per fault type');
console.log(`${pad('fault_type', 18)}${pad('train', 8)}${pad('test', 8)}machines`);
console.log('-'.repeat(48));
console.log(`${pad('healthy', 18)}${pad(count(train, null), 8)}${pad(count(test, null), 8)}`);
for (const f of FAULT_TYPES) {
  console.log(`${pad(f, 18)}${pad(count(train, f), 8)}${pad(count(test, f), 8)}${machines([...train, ...test], f)}`);
}
console.log('-'.repeat(48));
console.log(`${pad('total', 18)}${pad(train.length, 8)}${pad(test.length, 8)}`);
console.log(`seeds: train ${SEEDS.train.join('-')}, test ${SEEDS.test.join('-')} (no overlap)`);
