// Headless Chromium against the dev server. Start it first: npx vite --port 5174 --strictPort (SPIRE_URL sets another)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('playwright-core'); }

export const BASE = process.env.SPIRE_URL || 'http://localhost:5174/';
export const SHOTS = process.env.SHOTS_DIR || '';

/** Open the game in a fresh page. Console errors are collected in page.errors. */
export async function open({ width = 1280, height = 720, query = '' } = {}) {
  const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width, height } });
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push(String((e && e.stack) || e)));
  await page.goto(BASE + query);
  await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
  // the dev server may still reload the page once just after a file changed: settle, then wait for the game again
  await page.waitForTimeout(800);
  await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
  page.browser = browser;
  return page;
}
export async function close(page) { await page.browser.close(); }

let fails = 0;
export function check(ok, what) {
  console.log((ok ? 'ok   ' : 'FAIL ') + what);
  if (!ok) fails++;
}
export function done() {
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exitCode = fails ? 1 : 0;
}
