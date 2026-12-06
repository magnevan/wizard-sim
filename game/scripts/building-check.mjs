// usage: node scripts/building-check.mjs [--url http://localhost:5187] [--shot out.png]
// Checks the map editor's building mode by hand, as a user would: on a scratch copy of the library building it selects
// a volume by clicking it, raises its top by the blue handle, drags a corner, draws a box, and undoes. Needs a running
// dev server (npm run dev). The scratch file (tools/kit/buildings/zz-check.building.json) is removed at the end.
import { existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { findChrome } from './serve.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const url = opt('url', process.env.MAP_EDITOR_URL ?? 'http://localhost:5187'), shot = opt('shot', null);
const scratch = join(dirname(fileURLToPath(import.meta.url)), '../../tools/kit/buildings/zz-check.building.json');
const fails = [];
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) fails.push(what); };
const post = (path, body) => fetch(`${url}/__map/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

if (existsSync(scratch)) rmSync(scratch);
const made = await post('building-new', { name: 'zz-check', from: 'library' });
if (!made.ok) { console.error(`could not make the scratch building: ${await made.text()}`); process.exit(1); }
const browser = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width: 1600, height: 1000 });
  await page.goto(`${url}/editor.html?building=zz-check&cam=game`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__ready === true', { timeout: 180000 });
  const B = (js) => page.evaluate(`(() => { const b = window.__building; return ${js}; })()`);
  const settle = () => new Promise((r) => setTimeout(r, 500));
  const drag = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 }); await page.mouse.move(...to, { steps: 4 }); await page.mouse.up(); await settle(); };
  const volume = (id) => B(`b.doc().volumes.find((v) => v.id === ${JSON.stringify(id)})`);

  const count = await B('b.state().volumes');
  ok(count >= 3, `the copy opens with its volumes (${count})`);

  // the right wing's front wall, half way up
  await page.mouse.click(...await B('b.screen(12.5, 5, 6)')); await settle();
  ok((await B('b.state().sel')) === 'v2', 'a click on the right wing selects it');

  const top0 = (await volume('v2')).top;
  const blue = (await B('b.handles()')).find((h) => h.h.type === 'top');
  await drag(blue.s, [blue.s[0], blue.s[1] - 80]);
  const top1 = (await volume('v2')).top;
  ok(top1 > top0, `dragging the blue handle up raises the top (${top0} -> ${top1} m)`);

  const corner = (await B('b.handles()')).find((h) => h.h.type === 'v' && h.h.i === 0), before = (await volume('v2')).poly[0];
  await drag(corner.s, [corner.s[0] - 60, corner.s[1]]);
  const after = (await volume('v2')).poly[0];
  ok(after[0] !== before[0] || after[1] !== before[1], `dragging a corner moves it (${before} -> ${after})`);
  ok(after.every((n) => Number.isInteger(n * 2)), 'and it lands on a half cell');

  await page.keyboard.press('b');
  await drag(await B('b.screen(-8, 10)'), await B('b.screen(-4, 13)'));
  const made2 = await B('b.doc().volumes.at(-1)');
  ok((await B('b.state().volumes')) === count + 1, 'the box tool adds a volume');
  ok(JSON.stringify(made2.poly) === JSON.stringify([[-8, 10], [-4, 10], [-4, 13], [-8, 13]]), `where it was dragged (${JSON.stringify(made2.poly)})`);
  if (shot) { await page.screenshot({ path: resolve(shot) }); console.log(`shot -> ${resolve(shot)}`); }

  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await settle();
  ok((await B('b.state().volumes')) === count, 'Ctrl+Z takes it away again');
  ok(errors.length === 0, `no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
} finally {
  await browser.close();
  if (existsSync(scratch)) rmSync(scratch);
}
console.log(fails.length ? `${fails.length} failed` : 'building mode: all checks passed');
process.exit(fails.length ? 1 : 0);
