// usage: node scripts/building-shot.mjs [out.png] [--building library] [--cam concept|game|top|front] [--yaw -28 --pitch 38 [--zoom 2] [--at x,y,h]] [--clay 0|1] [--tex 0|1] [--light day|sunset] [--ao 0|1] [--ui [--sel "right wing" [--moulding 1]]] [--url http://127.0.0.1:5187]
// A picture of a building in the map editor's building mode (editor.html?building=<name>), from a running dev server
// (npm run dev), at 1600 x 1000 with the software renderer, so it works headless. Without --ui the panels are hidden.
// Prints the page's console errors, if any.
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { findChrome } from './serve.mjs';

const args = process.argv.slice(2);
const flag = (k) => { const i = args.indexOf(`--${k}`); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = (k, d) => { const i = args.indexOf(`--${k}`); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const ui = flag('ui');
const url = opt('url', process.env.MAP_EDITOR_URL ?? 'http://127.0.0.1:5187');
const query = new URLSearchParams({ building: opt('building', 'library') });
for (const k of ['cam', 'yaw', 'pitch', 'zoom', 'at', 'clay', 'tex', 'light', 'ao', 'sel', 'moulding']) { const v = opt(k, null); if (v != null) query.set(k, v); }
if (!ui) query.set('viewer', '1');
const out = resolve(args[0] ?? 'shots/building.png');
const browser = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width: 1600, height: 1000 });
  await page.goto(`${url}/editor.html?${query}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__ready === true', { timeout: 180000 });
  await new Promise((r) => setTimeout(r, 1500));
  await page.screenshot({ path: out });
  console.log(`building -> ${out}`);
  if (errors.length) console.log(`console errors:\n  ${errors.join('\n  ')}`);
} finally {
  await browser.close();
}
