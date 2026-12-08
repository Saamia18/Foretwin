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

const steps = [
  ['data', node('scripts/gen-dataset.ts')],
  ['features', node('scripts/gen-features.ts')],
  ['baseline', node('scripts/eval-baseline.ts')],
  ['train anomaly', py('train_anomaly.py')],
  ['train risk', py('train_risk.py')],
  ['evaluate', py('evaluate.py')],
  ['root-cause evaluation', node('scripts/eval-rootcause.ts')],
  ['export', py('export_models.py')],
];

for (const [name, [cmd, args]] of steps) {
  if (name === 'root-cause evaluation' && !existsSync(args[1])) {
    console.log(`\n== ${name}: skipped (${args[1]} not written yet)`);
    continue;
  }
  console.log(`\n== ${name}`);
  const t = Date.now();
  const res = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (res.status !== 0) {
    console.error(`\nnpm run ml stopped: step "${name}" failed${res.error ? ` (${res.error.message})` : ''}`);
    process.exit(res.status ?? 1);
  }
  console.log(`   (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
console.log('\nnpm run ml: done. Models and metrics are in public/models/.');
