// Builds the app, serves it with `vite preview`, and screenshots each hash route
// at desktop and phone sizes into qa/. Prints console errors and warnings per route.
// Usage: npm run qa:shots [-- learn model ...]   (or "#/learn" from PowerShell)
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const DEFAULT_ROUTES = ['#/', '#/learn', '#/energy', '#/lab', '#/model', '#/about', '#/kit'];
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
];
const PORT = 4179;
// Driver notice from headless software WebGL when Playwright reads pixels for a screenshot; not app output.
const IGNORED = /GL Driver Message .*GPU stall due to ReadPixels/;
const BASE = `http://localhost:${PORT}/`;
const OUT = resolve('qa');

// Accepts '#/learn', '/learn' or 'learn' (bare names avoid Git Bash rewriting '#/' as a path),
// and a query before the hash such as '?fps#/' (query flags the app reads from location.search).
const toHash = (arg) => (arg.startsWith('#') || arg.startsWith('?') ? arg : '#/' + arg.replace(/^\/+/, ''));
// --reduced emulates prefers-reduced-motion: reduce (shots get a -reduced suffix).
const REDUCED = process.argv.includes('--reduced');
const args = process.argv.slice(2).filter((a) => a !== '--reduced');
const routes = args.length ? args.map(toHash) : DEFAULT_ROUTES;
const VITE = join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');

function slug(route) {
  const s = route.replace(/^\?/, '').replace(/#\/?/, '-').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  return (s || 'twin') + (REDUCED ? '-reduced' : '');
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not start at ${url}`);
}

console.log('qa:shots: building...');
const build = spawnSync(process.execPath, [VITE, 'build'], { stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

const server = spawn(process.execPath, [VITE, 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
});
const stopServer = () => server.kill();

let problems = 0;
try {
  await waitForServer(BASE);
  mkdirSync(OUT, { recursive: true });
  // Software WebGL in headless Chromium, opted in explicitly so no deprecation warning is logged.
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const route of routes) {
    const messages = [];
    for (const vp of VIEWPORTS) {
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, reducedMotion: REDUCED ? 'reduce' : 'no-preference' });
      if (!process.env.QA_TOUR) await page.addInitScript(() => { try { localStorage.setItem('foretwin.tour', 'done'); } catch {} });
      page.on('console', (msg) => {
        if (IGNORED.test(msg.text())) return;
        if (msg.type() === 'error' || msg.type() === 'warning') {
          messages.push(`[${vp.name}] ${msg.type()}: ${msg.text()}`);
        }
      });
      page.on('pageerror', (err) => messages.push(`[${vp.name}] pageerror: ${err.message}`));
      await page.goto(BASE + route, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      // Pages with the 3D scene: wait until it has rendered a few frames.
      if (await page.$('[data-scene]')) await page.waitForSelector('[data-scene-ready]', { timeout: 30000 });
      await page.waitForTimeout(500);
      const calls = await page.evaluate(() => document.querySelector('[data-fps]')?.getAttribute('data-calls'));
      if (calls) console.log(`[${vp.name}] ${route}: ${calls} draw calls (all passes)`);
      const file = resolve(OUT, `${slug(route)}-${vp.name}.png`);
      await page.screenshot({ path: file });
      console.log(`saved ${file}`);
      const tall = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 4);
      if (tall) {
        const full = resolve(OUT, `${slug(route)}-${vp.name}-full.png`);
        await page.screenshot({ path: full, fullPage: true });
        console.log(`saved ${full}`);
      }
      await page.close();
    }
    if (messages.length) {
      problems += messages.length;
      console.log(`\n${route}: ${messages.length} console message(s)`);
      for (const m of messages) console.log(`  ${m}`);
    } else {
      console.log(`${route}: no console errors or warnings`);
    }
  }
  // Navigation pass: hop between every route in one page, as a user would.
  // Catches effect-cleanup and unmount errors that a fresh load never triggers.
  const nav = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await nav.addInitScript(() => { try { localStorage.setItem('foretwin.tour', 'done'); } catch {} });
  const navErrors = [];
  nav.on('console', (msg) => {
    if (IGNORED.test(msg.text())) return;
    if (msg.type() === 'error' || msg.type() === 'warning') navErrors.push(`${msg.type()}: ${msg.text()}`);
  });
  nav.on('pageerror', (err) => navErrors.push(`pageerror: ${err.message}`));
  await nav.goto(BASE + DEFAULT_ROUTES[0], { waitUntil: 'networkidle' });
  for (const route of [...DEFAULT_ROUTES.slice(1), DEFAULT_ROUTES[0]]) {
    await nav.evaluate((h) => (window.location.hash = h), route);
    await nav.waitForTimeout(200);
    const empty = await nav.evaluate(() => (document.getElementById('root')?.childElementCount ?? 0) === 0);
    if (empty) navErrors.push(`app unmounted after navigating to ${route}`);
  }
  await nav.close();
  if (navErrors.length) {
    problems += navErrors.length;
    console.log(`\nnavigation pass: ${navErrors.length} problem(s)`);
    for (const m of navErrors) console.log(`  ${m}`);
  } else {
    console.log('navigation pass: no errors across route changes');
  }
  await browser.close();
} finally {
  stopServer();
}

console.log(`\nqa:shots: done, ${problems} console error(s)/warning(s) in total.`);
process.exit(problems ? 1 : 0);
