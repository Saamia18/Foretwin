/**
 * npm run gen:data
 * Runs the simulator headless over the training and test seeds and writes to ml/data/:
 *   <split>.csv, or <split>.part1.csv, <split>.part2.csv ... when one file would pass MAX_MB
 *                                 one row per machine per sample
 *   <split>_runs.csv              one row per run (kind, machine, fault, mode, onset, failure time)
 * then prints runs per machine type and per fault type.
 */
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CSV_HEADER, FAULT_TYPES, MACHINES, MACHINE_TYPES, SEEDS, failureTime, faultMode, planRuns, run, sampleToCsvRow,
  scenarioFor, seedRange, type FaultSpec, type RunPlan, type Scenario,
} from '../src/sim/index';

const OUT = join('ml', 'data');
const MAX_MB = 25;

function describeRun(sc: Scenario): { onset: string; failAt: string; detail: string } {
  const stop = sc.stops[0];
  if (stop) return { onset: String(stop.start), failAt: '', detail: `stop ${stop.start}-${stop.end}` };
  const f: FaultSpec | undefined = sc.faults[0];
  if (!f) return { onset: '', failAt: '', detail: '' };
  if (f.kind === 'progressive') return { onset: String(f.onset), failAt: String(failureTime(f)), detail: `shape=${f.shape}` };
  const ev = f.events.map((e) => `${e.start}+${e.length}${'mode' in e ? `:${e.mode}` : `:${e.amplitude}`}`).join(' ');
  return { onset: String(f.events[0]?.start ?? ''), failAt: '', detail: ev };
}

function writeSplit(split: 'train' | 'test', seeds: readonly [number, number]): RunPlan[] {
  const plans = planRuns(split, seedRange(seeds));
  const runRows: string[] = ['run_id,seed,kind,machine,machine_type,fault_type,mode,ambient,onset,fail_at,detail'];
  const parts: string[][] = [];
  let rows: string[] = [];
  let bytes = 0;
  for (const plan of plans) {
    const scenario = scenarioFor(plan);
    const chunk = run(plan.seed, scenario).map((s) => sampleToCsvRow(plan.runId, plan.seed, s));
    const size = chunk.reduce((n, r) => n + r.length + 1, 0);
    // Start a new part at a run boundary before the file would pass MAX_MB.
    if (bytes + size > MAX_MB * 0.97e6 && rows.length) {
      parts.push(rows);
      rows = [];
      bytes = 0;
    }
    rows.push(...chunk);
    bytes += size;
    const d = describeRun(scenario);
    const type = plan.machine ? MACHINES[plan.machine].type : '';
    const mode = plan.faultType ? faultMode(plan.faultType) : '';
    runRows.push([plan.runId, plan.seed, plan.kind, plan.machine ?? '', type, plan.faultType ?? '', mode, scenario.ambient, d.onset, d.failAt, d.detail].join(','));
  }
  parts.push(rows);

  for (const f of readdirSync(OUT)) if (f === `${split}.csv` || (f.startsWith(`${split}.part`) && f.endsWith('.csv'))) rmSync(join(OUT, f));
  parts.forEach((p, i) => {
    const file = join(OUT, parts.length === 1 ? `${split}.csv` : `${split}.part${i + 1}.csv`);
    writeFileSync(file, [CSV_HEADER, ...p].join('\n') + '\n');
    const mb = statSync(file).size / 1e6;
    console.log(`wrote ${file}: ${p.length} rows, ${mb.toFixed(1)} MB${mb > MAX_MB ? `  WARNING: over ${MAX_MB} MB` : ''}`);
  });
  writeFileSync(join(OUT, `${split}_runs.csv`), runRows.join('\n') + '\n');
  return plans;
}

mkdirSync(OUT, { recursive: true });
const train = writeSplit('train', SEEDS.train);
const test = writeSplit('test', SEEDS.test);

const pad = (s: string | number, n: number) => String(s).padEnd(n);
const typeOf = (p: RunPlan) => (p.machine ? MACHINES[p.machine].type : '');

console.log('\nRuns per machine type (train / test)');
console.log(`${pad('machine_type', 14)}${pad('fault', 10)}${pad('sudden', 10)}${pad('stop', 10)}`);
console.log('-'.repeat(44));
for (const t of MACHINE_TYPES) {
  const cell = (k: RunPlan['kind']) => `${train.filter((p) => p.kind === k && typeOf(p) === t).length} / ${test.filter((p) => p.kind === k && typeOf(p) === t).length}`;
  console.log(`${pad(t, 14)}${pad(cell('fault'), 10)}${pad(cell('sudden'), 10)}${pad(cell('stop'), 10)}`);
}
const kinds = (plans: RunPlan[]) => (['healthy', 'fault', 'sudden', 'stop'] as const).map((k) => `${k} ${plans.filter((p) => p.kind === k).length}`).join(', ');
console.log(`train: ${kinds(train)}\ntest:  ${kinds(test)}`);

console.log('\nRuns per fault type');
console.log(`${pad('fault_type', 20)}${pad('mode', 10)}${pad('train', 7)}${pad('test', 7)}machine types`);
console.log('-'.repeat(70));
console.log(`${pad('(healthy)', 20)}${pad('', 10)}${pad(train.filter((p) => p.kind === 'healthy').length, 7)}${pad(test.filter((p) => p.kind === 'healthy').length, 7)}`);
for (const f of FAULT_TYPES) {
  const n = (plans: RunPlan[]) => plans.filter((p) => p.faultType === f).length;
  const types = [...new Set([...train, ...test].filter((p) => p.faultType === f).map(typeOf))].sort().join(' ');
  console.log(`${pad(f, 20)}${pad(faultMode(f), 10)}${pad(n(train), 7)}${pad(n(test), 7)}${types}`);
}
console.log(`${pad('(operator stop)', 20)}${pad('', 10)}${pad(train.filter((p) => p.kind === 'stop').length, 7)}${pad(test.filter((p) => p.kind === 'stop').length, 7)}`);
console.log('-'.repeat(70));
console.log(`${pad('total', 30)}${pad(train.length, 7)}${pad(test.length, 7)}`);
console.log(`seeds: train ${SEEDS.train.join('-')}, test ${SEEDS.test.join('-')} (no overlap)`);
