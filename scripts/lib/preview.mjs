// Build, serve with `vite preview` and launch headless Chromium (software WebGL) for the QA scripts.
import { spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { chromium } from 'playwright';

const VITE = join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
// Driver notice from headless software WebGL when Playwright reads pixels; not app output.
export const IGNORED = /GL Driver Message .*GPU stall due to ReadPixels/;

export function build() {
  const res = spawnSync(process.execPath, [VITE, 'build'], { stdio: 'inherit' });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

export async function startPreview(port) {
  const server = spawn(process.execPath, [VITE, 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
  const url = `http://localhost:${port}/`;
  const start = Date.now();
  while (Date.now() - start < 20000) {
    try {
      if ((await fetch(url)).ok) return { url, stop: () => server.kill() };
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  server.kill();
  throw new Error(`Preview server did not start at ${url}`);
}

export function launch() {
  return chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
}
