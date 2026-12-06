// usage: node scripts/building-check.mjs [--url http://localhost:5187] [--shot out.png] [--drag-shot mid-drag.png]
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
const url = opt('url', process.env.MAP_EDITOR_URL ?? 'http://localhost:5187'), shot = opt('shot', null), dragShot = opt('drag-shot', null);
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
  ok(JSON.stringify(await B('b.state().sel')) === '["v2"]', 'a click on the right wing selects it');

  // its east wall (corner 1 to corner 2), pulled out by its green block: both corners go, the same way
  const wall = (await B('b.handles()')).find((h) => h.h.type === 'f' && h.h.i === 1), p0 = (await volume('v2')).poly;
  await drag(wall.s, [wall.s[0] + 70, wall.s[1]]);
  const p1 = (await volume('v2')).poly, dx = p1[1][0] - p0[1][0];
  ok(dx > 0 && p1[2][0] - p0[2][0] === dx && p1[1][1] === p0[1][1] && p1[0][0] === p0[0][0], `dragging a wall's block moves the whole wall (${dx} cells out, the other walls stay)`);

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

  // Shift+click the hall's front wall as well, then drag it: both go
  const hall = await B('b.screen(-8, 3, 4)'), h0 = (await volume('v1')).poly[0], w0 = (await volume('v2')).poly[1];
  await page.keyboard.down('Shift'); await page.mouse.click(...hall); await page.keyboard.up('Shift'); await settle();
  ok(JSON.stringify(await B('b.state().sel')) === '["v2","v1"]', 'Shift+click adds the hall to the selection');
  await page.mouse.move(...hall); await page.mouse.down(); await page.mouse.move(hall[0] + 45, hall[1], { steps: 4 }); await page.mouse.move(hall[0] + 90, hall[1], { steps: 4 });
  await settle();
  ok((await B('b.state().aligning')) === true, 'while dragging, the volumes turn see-through with their edges and middles drawn');
  if (dragShot) { await page.screenshot({ path: resolve(dragShot) }); console.log(`shot -> ${resolve(dragShot)}`); }
  await page.mouse.up(); await settle();
  ok((await B('b.state().aligning')) === false, 'and solid again on release');
  const h1 = (await volume('v1')).poly[0], w1 = (await volume('v2')).poly[1];
  ok(h1[0] - h0[0] > 0 && h1[0] - h0[0] === w1[0] - w0[0] && h1[1] - h0[1] === w1[1] - w0[1], `dragging one moves both (${h1[0] - h0[0]}, ${h1[1] - h0[1]} cells)`);
  await page.keyboard.down('Shift'); await page.mouse.click(...await B('b.screen(-8, 3, 4)')); await page.keyboard.up('Shift'); await settle();
  ok(JSON.stringify(await B('b.state().sel')) === '["v2"]', 'Shift+click again takes it out');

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
