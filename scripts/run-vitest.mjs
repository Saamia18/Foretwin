// Runs `vitest run` with a normalised working directory. On Windows, a lowercase
// drive letter in the cwd (e.g. "c:\" from some editor terminals) makes Vitest
// load two copies of itself and every suite fails with "reading 'config'".
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
const bin = join(cwd, 'node_modules', 'vitest', 'vitest.mjs');
const res = spawnSync(process.execPath, [bin, 'run', ...process.argv.slice(2)], {
  cwd,
  stdio: 'inherit',
});
process.exit(res.status ?? 1);
