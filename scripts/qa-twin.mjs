// npm run qa:twin: drives the live Twin page in the built app like a user would.
// Breaks the capper from the side panel, clicks the filler in the 3D scene and stops it from the
// card, repairs both, cuts and restores the data link, and checks the event log and stale badge.
// Screenshots go to qa/twin-*.png. Exits non-zero on a failed check or any console warning.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { IGNORED, build, launch, startPreview } from './lib/preview.mjs';

const OUT = resolve('qa');
const PORT = 4183;
let failures = 0;
const check = (ok, label) => {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};

console.log('qa:twin: building...');
build();
const { url, stop } = await startPreview(PORT);
try {
  mkdirSync(OUT, { recursive: true });
  const browser = await launch();
  for (const vp of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'phone', width: 390, height: 844 }]) {
    console.log(`\n${vp.name}`);
    const page = await browser.newPage({ viewport: vp });
    const problems = [];
    page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !IGNORED.test(m.text()) && problems.push(`${m.type()}: ${m.text()}`));
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    await page.goto(`${url}#/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-scene-ready]', { timeout: 60000 });
    const log = () => page.locator('ol[aria-label^="Event log"]').innerText();
    const shot = (n) => page.screenshot({ path: resolve(OUT, `twin-${n}-${vp.name}.png`) });

    await page.getByRole('button', { name: '5x' }).click();

    // 1. Break the capper from the side panel (keyboard-accessible path).
    await page.getByRole('button', { name: /^M5 Capper: / }).click();
    const detail = page.locator('section', { hasText: 'Selected machine' });
    await detail.getByLabel('Fault').selectOption('capper_jam');
    await detail.getByRole('button', { name: 'Inject fault' }).click();
    await page.waitForTimeout(4000);
    let text = await log();
    check(text.includes('Fault injected on M5 Capper: capper jam'), 'fault injection logged');
    check(text.includes('M5 Capper failed: capper jam'), 'capper failed');
    check(/M4 Rotary filler blocked: capper stopped/.test(text), 'filler blocked by the capper');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot('capper-jam');

    // 2. Click the filler in the 3D scene: its action card opens; stop it from there.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'Overview view' }).click();
    await page.waitForTimeout(2500);
    const box = await page.locator('[data-scene] canvas').boundingBox();
    // The filler's carousel in the overview framing.
    const at = vp.name === 'desktop' ? [0.43, 0.52] : [0.37, 0.6];
    await page.mouse.click(box.x + box.width * at[0], box.y + box.height * at[1]);
    const card = page.getByRole('dialog');
    const opened = await card.isVisible().catch(() => false);
    check(opened, 'scene click opens a machine card');
    if (opened) {
      const title = await card.getAttribute('aria-label');
      console.log(`        card: ${title}`);
      check(title.startsWith('M4'), 'the clicked machine is the filler');
      await card.getByRole('button', { name: 'Stop now' }).click();
      await page.waitForTimeout(600);
      check((await log()).includes('Operator stop on'), 'stop from the scene card logged');
      await shot('card');
      await card.getByRole('button', { name: 'Repair' }).click();
      await card.getByRole('button', { name: 'Close' }).click();
    }

    // 3. Repair the capper; the line restarts. (The scene click selected the filler, so reselect.)
    await page.getByRole('button', { name: /^M5 Capper: / }).click();
    await detail.getByRole('button', { name: 'Repair' }).click();
    await page.waitForTimeout(4000);
    text = await log();
    check(text.includes('M5 Capper repaired'), 'repair logged');
    check(text.includes('M5 Capper running again'), 'capper running again');

    // 4. Cut the data link: stale badge counts up, values freeze; restore it.
    await page.getByRole('switch', { name: 'Data link' }).click();
    await page.waitForTimeout(2600);
    const stale = (await page.getByRole('status').filter({ hasText: 'Stale for' }).first().innerText()).replace(/\s+/g, ' ');
    check(/Stale for 00:0[2-3]/.test(stale), `stale badge counts up (${stale})`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot('stale');
    await page.getByRole('switch', { name: 'Data link' }).click();
    await page.waitForTimeout(300);
    check((await log()).includes('Data link restored after'), 'link restore logged');

    for (const p of problems) console.log(`  console ${p}`);
    failures += problems.length;
    await page.close();
  }
  await browser.close();
} finally {
  stop();
}
console.log(`\nqa:twin: ${failures ? `${failures} problem(s)` : 'all checks passed'}`);
process.exit(failures ? 1 : 0);
