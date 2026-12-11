// npm run ml: the whole ML chain in order, stopping at the first error.
// Python runs from ml/.venv if it exists, otherwise from PATH (see ml/README.md).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const venv = process.platform === 'win32' ? join('ml', '.venv', 'Scripts', 'python.exe') : join('ml', '.venv', 'bin', 'python');
const python = existsSync(venv) ? venv : process.platform === 'win32' ? 'python' : 'python3';
const tsx = join('node_modules', 'tsx', 'dist', 'cli.mjs');
const node = (script) => [process.execPath, [tsx, script]];
const py = (script) => [python, [join('ml', script)]];

const external = [
  ['external features (MetroPT-3)', node('scripts/gen-external.ts')],
  ['external check v1 (fixed baseline)', py('external_check.py')],
  ['external check v2 (adaptive baseline)', py('external_v2.py')],
];
const skab = [
  ['external features (SKAB)', node('scripts/gen-skab.ts')],
  ['external check (SKAB pump testbed)', py('skab_check.py')],
  ['external check v2 (SKAB, per-file calibration)', py('skab_v2.py')],
];
const chain = [
  ['data', node('scripts/gen-dataset.ts')],
  ['features', node('scripts/gen-features.ts')],
  ['baseline', node('scripts/eval-baseline.ts')],
  ['train anomaly', py('train_anomaly.py')],
  ['train risk', py('train_risk.py')],
  ['evaluate', py('evaluate.py')],
  ['root-cause evaluation', node('scripts/eval-rootcause.ts')],
  ['export', py('export_models.py')],
];
// npm run ml:external runs only the MetroPT-3 check; it needs public/models/metrics.json from npm run ml.
// npm run ml:skab runs only the SKAB check; it also needs public/models/metrics.json.
const steps = process.argv.includes('--external') ? external : process.argv.includes('--skab') ? skab : chain;
const label = steps === external ? 'ml:external' : steps === skab ? 'ml:skab' : 'ml';

for (const [name, [cmd, args]] of steps) {
  console.log(`\n== ${name}`);
  const t = Date.now();
  const res = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (res.status !== 0) {
    console.error(`\nnpm run ml stopped: step "${name}" failed${res.error ? ` (${res.error.message})` : ''}`);
    process.exit(res.status ?? 1);
  }
  console.log(`   (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
console.log(`\nnpm run ${label}: done. Metrics are in public/models/metrics.json.`);
