// npm run qa:seq: runs demo scenarios on the real simulator in the built app and screenshots them
// at fixed simulated times (1 sample = 1 sim-minute = 1 real second at 1x), then checks the
// cascade from the simulator snapshot the demo exposes on window.__foretwin.
//   filler-stop: 0, 2, 10, 30, 40 s; the capper starves and the mixer tank fills.
//   capper-jam:  0, 2, 10, 30 s; bottles pile up behind the capper and the filler is blocked.
//   chiller-failure, conveyor-drive-pitting, compressor-air-loss: one shot each.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { IGNORED, build, launch, startPreview } from './lib/preview.mjs';

const OUT = resolve('qa');
const PORT = 4181;
const SEQUENCES = [
  {
    name: 'filler-stop', view: 'line', times: [0, 2, 10, 30, 40],
    checks: [
      [0, 'filler (M4) failed', (s) => s.runState.M4 === 'failed'],
      [10, 'capper (M5) starved', (s) => s.runState.M5 === 'starved'],
      [10, 'filler-to-capper conveyor empty', (s) => s.fill['M4-M5'] === 0],
      [40, 'mixer tank full (M1-M2 fill >= 0.95) or mixer blocked', (s) => s.fill['M1-M2'] >= 0.95 || s.runState.M1 === 'blocked'],
    ],
  },
  {
    name: 'capper-jam', view: 'line', times: [0, 2, 10, 30],
    checks: [
      [0, 'capper (M5) failed', (s) => s.runState.M5 === 'failed'],
      [10, 'filler-to-capper conveyor full (M4-M5 fill = 1)', (s) => s.fill['M4-M5'] >= 0.999],
      [10, 'filler (M4) blocked', (s) => s.runState.M4 === 'blocked'],
    ],
  },
  { name: 'chiller-failure', view: 'prep', times: [5], checks: [] },
  { name: 'conveyor-drive-pitting', view: 'line', times: [5], checks: [] },
  { name: 'compressor-air-loss', view: 'utilities', times: [5], checks: [] },
];
const only = process.argv.slice(2);

console.log('qa:seq: building...');
build();
const { url, stop } = await startPreview(PORT);
let failures = 0;
const saved = [];
try {
  mkdirSync(OUT, { recursive: true });
  const browser = await launch();
  for (const seq of SEQUENCES.filter((s) => !only.length || only.includes(s.name))) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const problems = [];
    page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !IGNORED.test(m.text()) && problems.push(`${m.type()}: ${m.text()}`));
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    await page.goto(`${url}#/?demo=${seq.name}&view=${seq.view}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-scene-ready]', { timeout: 60000 });
    const snap = () => page.evaluate(() => window.__foretwin);
    const t0 = (await snap()).t;
    console.log(`\n${seq.name}: starts at sample ${t0}`);
    const results = new Map();
    for (const target of seq.times) {
      await page.waitForFunction((t) => window.__foretwin && window.__foretwin.t >= t, t0 + target, { timeout: 120000, polling: 50 });
      const s = await snap();
      const file = resolve(OUT, `seq-${seq.name}-${String(target).padStart(2, '0')}s.png`);
      await page.screenshot({ path: file });
      saved.push(file);
      const rs = Object.entries(s.runState).filter(([, v]) => v !== 'running').map(([k, v]) => `${k} ${v}`).join(', ') || 'all running';
      const fills = Object.entries(s.fill).filter(([k]) => /^M\d-M\d$/.test(k)).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' ');
      console.log(`  ${String(target).padStart(2)} s (sample ${s.t}): ${rs} | ${fills}`);
      for (const [at, label, fn] of seq.checks) if (at === target) results.set(label, fn(s));
    }
    for (const [label, ok] of results) {
      console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`);
      if (!ok) failures++;
    }
    for (const p of problems) console.log(`  console ${p}`);
    failures += problems.length;
    await page.close();
  }
  await browser.close();
} finally {
  stop();
}
console.log(`\nSaved:\n${saved.map((f) => `  ${f}`).join('\n')}`);
console.log(`\nqa:seq: ${failures ? `${failures} problem(s)` : 'all checks passed'}`);
process.exit(failures ? 1 : 0);
