// usage: node scripts/editor-check.mjs [--url http://127.0.0.1:5187] [--out shots/editor-check]
// A smoke test of the map editor (editor.html) against a running dev server (npm run dev): on a throwaway copy of
// patch B (tools/kit/scenes/zz-check.scene.json, removed afterwards) it sets a wall section to a door, paints a bed
// with the brush, drops a pin, undoes, draws a curve and drags its bulge, saves the draft (Ctrl+S), pins a note on a concept image, and asks for Claude's pictures (/__map/view), checking the server after each
// step. Screenshots go to --out. Exits 1 if a step fails or the page logs an error.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome } from './serve.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const URL = opt('url', process.env.MAP_EDITOR_URL ?? 'http://127.0.0.1:5187'), OUT = resolve(opt('out', 'shots/editor-check'));
const SC = `${ROOT}/tools/kit/scenes/zz-check`;
mkdirSync(OUT, { recursive: true });
copyFileSync(`${ROOT}/tools/kit/scenes/patch-b.scene.json`, `${SC}.scene.json`);
const fails = [];
const TOUCH = `${ROOT}/game/packages/client/src/lab/editor/curve.ts`;
let touched = null;
const restore = () => { if (touched !== null) { writeFileSync(TOUCH, touched); touched = null; } };
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { restore(); process.exit(1); });
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const map = (route, params) => `${URL}/__map/${route}?${new URLSearchParams({ name: 'zz-check', ...params })}`;
const api = (route, params = {}) => fetch(map(route, params)).then((r) => r.json());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** The longest a step waits for what it is waiting on (ms) before it goes on and its check says what it found. */
const WAIT = 120000;

const browser = await launchChrome({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width: 1920, height: 1080 });
  await page.goto(`${URL}/editor.html?scene=zz-check`, { waitUntil: 'load' });
  await page.waitForFunction('window.__ready === true', { timeout: 180000 });
  const scr = (x, y, h) => page.evaluate((x, y, h) => window.__editor.screen(x, y, h), x, y, h);
  const state = () => page.evaluate(() => window.__editor.state());
  const rev0 = (await state()).rev;
  // a step that depends on the page or the server waits for that, not a fixed time: under load a compile or a redraw
  // can take tens of seconds
  const until = (fn, arg) => page.waitForFunction(fn, { timeout: WAIT, polling: 100 }, arg).then(() => true, () => false);
  // the page holds the scene at rev n or later: its update has landed and its kit is redrawn (onUpdate does both at once)
  const atRev = (n) => until((n) => window.__editor.state().rev >= n, n);
  const waitRev = (n) => atRev(rev0 + n);
  // the page holds whatever the server holds now: the server takes an edit before its compile, the page after
  const synced = async () => atRev((await api('scene')).rev);
  // a note for a pin: typed only once its box has the focus (keys typed before it land on the editor's shortcuts),
  // and saved once Enter has closed the box (it closes after the server has the pin) and given the focus back, so the
  // next keys reach the editor again
  const note = async (text) => {
    const focused = await until(() => document.activeElement === document.querySelector('#pinbox textarea'));
    if (!focused) return false;
    await page.keyboard.type(text); await page.keyboard.press('Enter');
    return until(() => getComputedStyle(document.getElementById('pinbox')).display === 'none' && document.activeElement !== document.querySelector('#pinbox textarea'));
  };
  await page.screenshot({ path: `${OUT}/0-open.png` });

  // 1. a hall wall section, set to a door in the inspector
  let [sx, sy] = await scr(5.5, 2.5, 5);
  await page.mouse.click(sx, sy); await sleep(300);
  const sel = (await state()).sel;
  check(sel?.type === 'edge' && sel.e[0] === 5.5 && sel.e[1] === 2.5, `clicking the hall wall selects its section (${JSON.stringify(sel)})`);
  const btn = await page.$('#inspect [data-v="door"]');
  check(!!btn, 'the inspector offers plain / window / door');
  if (btn) { await btn.click(); await waitRev(1); }
  let s = await api('scene');
  check(s.scene.objects.some((o) => o.kind === 'edge' && o.at[0] === 5.5 && o.at[1] === 2.5 && o.v === 'door'), 'the door is an edge object in the scene');
  await page.screenshot({ path: `${OUT}/1-door.png` });

  // 2. paint a planted bed with the brush (key 4)
  await page.keyboard.press('b'); await page.keyboard.press('4');
  [sx, sy] = await scr(6.5, 18.5); const [ex, ey] = await scr(9.5, 18.5);
  await page.mouse.move(sx, sy); await page.mouse.down();
  for (let k = 1; k <= 10; k++) await page.mouse.move(sx + ((ex - sx) * k) / 10, sy + ((ey - sy) * k) / 10);
  await page.mouse.up(); await waitRev(2);
  s = await api('scene');
  check(s.scene.corners[18].slice(6, 11) === 'LLLLL' && s.scene.corners[19].slice(6, 11) === 'LLLLL', `a brush stroke paints a two-corner-wide band (rows 18-19: ${s.scene.corners[18].slice(4, 12)} / ${s.scene.corners[19].slice(4, 12)})`);
  await page.screenshot({ path: `${OUT}/2-paint.png` });

  // 3. a pin on a lamp
  await page.keyboard.press('n');
  [sx, sy] = await scr(10, 13.5, 1.5);
  await page.mouse.click(sx, sy);
  check(await note('make the lamp a bench'), 'a click with the Pin tool opens a note box, and Enter saves the note');
  await page.screenshot({ path: `${OUT}/3-pin.png` });
  const pins = (await api('pins', { status: 'new' })).pins;
  check(pins.length === 1 && pins[0].note === 'make the lamp a bench', `a pin is saved with its note (${JSON.stringify(pins.map((p) => [p.anchor.obj, p.anchor.inst?.p]))})`);

  // 4. undo (Ctrl+Z) takes the paint back
  await page.keyboard.press('v');
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await waitRev(3);
  s = await api('scene');
  check(s.scene.corners[18].slice(6, 10) === 'PPPP', `Ctrl+Z undoes the stroke (row 18: ${s.scene.corners[18].slice(4, 12)})`);

  // 4b. a curve: drag along the hall terrace's edge (y = 8.5) from x 3 to 9, move out 2 cells, click; then drag its bulge handle out to a semicircle
  await page.keyboard.press('a');
  const drag = async (from, to, steps = 8) => {
    await page.mouse.move(...from); await page.mouse.down();
    for (let k = 1; k <= steps; k++) await page.mouse.move(from[0] + ((to[0] - from[0]) * k) / steps, from[1] + ((to[1] - from[1]) * k) / steps);
    await page.mouse.up();
  };
  await drag(await scr(3.2, 8.3, 2.1), await scr(8.8, 8.3, 2.1));
  [sx, sy] = await scr(6, 10.5, 2.1); await page.mouse.move(sx, sy); await sleep(100); await page.mouse.click(sx, sy); await waitRev(4);
  s = await api('scene');
  const cv = s.scene.objects.find((o) => o.kind === 'curve' && o.id !== 'c1');
  check(cv && JSON.stringify(cv.ends) === '[[3,8.5],[9,8.5]]' && cv.r === 3.25 && cv.out === 'S' && cv.terrace === 't-hall-terrace',
    `the curve tool adds a curve on the hall terrace's edge, bulging 2 cells (${JSON.stringify(cv)})`);
  await page.screenshot({ path: `${OUT}/4b-curve.png` });
  await drag(await scr(6, 10.5, 2.1), await scr(6, 11.5, 2.1)); await waitRev(5);
  s = await api('scene');
  const cv2 = s.scene.objects.find((o) => o.id === cv?.id);
  check(cv2?.r === 3 && JSON.stringify(cv2.centre) === '[6,8.5]', `dragging the bulge handle makes it a semicircle (${JSON.stringify(cv2)})`);
  const f = await api('findings');
  check(!(f.findings ?? []).some((x) => x.code === 'curve-ends'), `the compiler takes the curve (${(f.findings ?? []).map((x) => x.code).join(', ')})`);
  await page.screenshot({ path: `${OUT}/4c-semicircle.png` });

  // 4d. edits so far are a draft: the scene file is untouched until Ctrl+S
  const onDisk = () => JSON.parse(readFileSync(`${SC}.scene.json`, 'utf8'));
  const chip = () => page.$eval('#status', (e) => e.textContent);
  check(!onDisk().objects.some((o) => o.id === cv?.id) && existsSync(`${SC}.draft.json`), 'edits go to the draft, not the scene file');
  check(/unsaved/.test(await chip()) && !!(await page.$('#lists .unsaved')), `the top bar and the list say what is unsaved (${await chip()})`);
  await page.click('#ch-show'); await sleep(300);
  await page.screenshot({ path: `${OUT}/4d-unsaved.png` });
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
  // the top bar says saved once the server's draft notice has landed, after the file is written
  await until(() => { const t = document.getElementById('status').textContent; return /saved/.test(t) && !/unsaved/.test(t); });
  check(onDisk().objects.some((o) => o.id === cv?.id) && !existsSync(`${SC}.draft.json`), 'Ctrl+S writes the draft to the scene file');
  check(/saved/.test(await chip()) && !/unsaved/.test(await chip()) && !(await page.$('#lists .unsaved')), `after saving the top bar says saved (${await chip()})`);

  // 4e. a round: three clicks on a circle (centre 14, 15, r 4: east, south, west) fit it, arc 0 to 180; then its radius handle
  await page.keyboard.press('Escape'); await page.keyboard.press('o');
  for (const [x, y] of [[18, 15], [14, 19], [10, 15]]) { [sx, sy] = await scr(x, y); await page.mouse.move(sx, sy); await page.mouse.click(sx, sy); await sleep(150); }
  await waitRev(6);
  s = await api('scene');
  const rd = s.scene.objects.find((o) => o.kind === 'round');
  check(rd && JSON.stringify(rd.centre) === '[14,15]' && rd.r === 4 && rd.from === 0 && rd.to === 180, `three clicks fit a round through them (${JSON.stringify(rd)})`);
  await drag(await scr(14, 19), await scr(14, 20, 0.4)); await waitRev(7);
  s = await api('scene');
  check(s.scene.objects.find((o) => o.id === rd?.id)?.r === 5, `dragging its radius handle resizes it (${JSON.stringify(s.scene.objects.find((o) => o.id === rd?.id))})`);
  await page.screenshot({ path: `${OUT}/4e-round.png` });

  // 4f. a set piece (when the kit has any): chosen in the Prop tool's list, placed with a click, drawn at its footprint
  const kit = await fetch(`${URL}/__map/kit`).then((r) => r.json());
  const setp = kit.pieces['setpiece.post'] ? 'setpiece.post' : Object.keys(kit.pieces).find((p) => p.startsWith('setpiece.'));
  if (setp) {
    await page.keyboard.press('Escape'); await page.keyboard.press('p'); await page.select('#piece', setp);
    [sx, sy] = await scr(20, 18); await page.mouse.click(sx, sy); await waitRev(8);
    s = await api('scene');
    const sp = s.scene.objects.find((o) => o.kind === 'setpiece');
    check(sp?.piece === setp && JSON.stringify(sp.at) === '[20,18]', `the Prop tool places a set piece (${JSON.stringify(sp)})`);
    await page.keyboard.press('v'); await sleep(300); await page.mouse.click(sx, sy); await sleep(400);
    check((await state()).sel?.id === sp?.id, `clicking it selects it (${JSON.stringify((await state()).sel)})`);
    await page.screenshot({ path: `${OUT}/4f-setpiece.png` });
  } else console.log('skip set piece: the kit has none');

  const after = (r) => atRev(r + 1);

  // 4g. a stair's end handle: select the grand stair, drag its far end one cell further along the edge
  await page.keyboard.press('Escape'); await page.keyboard.press('v');
  s = await api('scene');
  const f1 = s.scene.objects.find((o) => o.id === 'f1'), [[ax, ay], [bx, by]] = f1.head;
  [sx, sy] = await scr((ax + bx) / 2, ay + 1.5, 1); await page.mouse.click(sx, sy); await sleep(400);
  const hs = await page.evaluate(() => window.__editor.handles());
  const hb = hs.find((h) => h.w === 'b');
  check((await state()).sel?.id === 'f1' && hs.length === 3, `a selected stair shows three handles (${JSON.stringify((await state()).sel)}, ${hs.map((h) => h.w)})`);
  if (hb) {
    let r0 = (await state()).rev;
    const dir = Math.sign(bx - ax), [tx] = await scr(bx + dir, by, 2.1), [ox] = await scr(bx, by, 2.1);
    await drag(hb.s, [hb.s[0] + (tx - ox), hb.s[1]]); await after(r0);
    const f1b = (await api('scene')).scene.objects.find((o) => o.id === 'f1');
    check(f1b.head[1][0] === bx + dir && f1b.head[0][0] === ax, `dragging its end widens it by a cell (${JSON.stringify(f1.head)} -> ${JSON.stringify(f1b.head)})`);
  }

  // 4h. copy and paste: Ctrl+drag with the Rectangle tool over the planted beds, Ctrl+C, then Ctrl+V further east
  await page.keyboard.press('Escape'); await page.keyboard.press('r');
  const src = (await api('scene')).scene.corners;
  const count = (rows, x0, y0, x1, y1) => { let n = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (rows[y][x] === 'L') n++; return n; };
  await page.keyboard.down('Control'); await drag(await scr(10.5, 14.5), await scr(15.5, 17.5)); await page.keyboard.up('Control'); await sleep(200);
  const reg = (await state()).region;
  check(reg && reg.x0 === 10 && reg.y0 === 14 && reg.x1 === 16 && reg.y1 === 18, `Ctrl+drag selects the cells (${JSON.stringify(reg)})`);
  await page.keyboard.down('Control'); await page.keyboard.press('c'); await page.keyboard.up('Control'); await sleep(200);
  [sx, sy] = await scr(20, 14); await page.mouse.move(sx, sy); await sleep(150);
  let r1 = (await state()).rev;
  await page.keyboard.down('Control'); await page.keyboard.press('v'); await page.keyboard.up('Control'); await after(r1);
  const dst = (await api('scene')).scene.corners;
  check(count(dst, 20, 14, 26, 18) === count(src, 10, 14, 16, 18) && count(src, 10, 14, 16, 18) > 0, `Ctrl+C, Ctrl+V copies the beds east (${count(src, 10, 14, 16, 18)} bed corners -> ${count(dst, 20, 14, 26, 18)})`);
  await page.screenshot({ path: `${OUT}/4h-paste.png` });
  await page.keyboard.press('Escape');

  // 4d. a concept image: add one, open the panel (K), click its middle, write a note; then Claude's marked copy
  const img = `${ROOT}/docs/reference/map-editor/patch-b-greybox.jpg`;
  const added = await fetch(`${URL}/__map/refs`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'zz-check', op: 'add', title: 'the greybox', filename: 'greybox.jpg', data: readFileSync(img).toString('base64') }) }).then((r) => r.json());
  check(added.ref?.id, `a concept image is added (${JSON.stringify(added)})`);
  await page.keyboard.press('Escape'); await page.keyboard.press('k');
  await until(() => { const i = document.getElementById('cv-img'); return i.getClientRects().length > 0 && i.complete && i.naturalWidth > 0; });
  const box = await page.evaluate(() => { const r = document.getElementById('cv-view').getBoundingClientRect(); const i = document.getElementById('cv-img'); return { x: r.x + r.width / 2, y: r.y + r.height / 2, loaded: i.naturalWidth > 0 }; });
  check(box.loaded, 'K opens the concept panel with the image');
  await page.mouse.click(box.x, box.y);
  check(await note('the terrace should be this wide'), 'a click on the image opens a note box, and Enter saves the note');
  const cp = (await api('pins', { status: 'open' })).pins.find((p) => p.anchor.ref);
  check(cp && cp.anchor.ref.id === added.ref?.id && Math.abs(cp.anchor.ref.u - 0.5) < 0.02 && Math.abs(cp.anchor.ref.v - 0.5) < 0.02, `a click on the image pins a note there (${JSON.stringify(cp?.anchor)})`);
  await page.screenshot({ path: `${OUT}/4d-concept.png` });
  if (cp) {
    const cli = spawnSync('node', [`${ROOT}/tools/map-editor/cli.mjs`, 'ref', 'zz-check', 'show', cp.anchor.ref.id, '--pin', cp.id, '--out', `${OUT}/4d-marked.png`], { encoding: 'utf8', env: { ...process.env, MAP_EDITOR_URL: URL } });
    check(cli.status === 0 && existsSync(`${OUT}/4d-marked.png`) && existsSync(`${OUT}/4d-marked-crop.png`), `cli ref show draws the pin, with a close-up (${(cli.stdout + cli.stderr).trim().split('\n').join(' | ')})`);
  }
  await page.keyboard.press('k');

  // 5. Claude's pictures
  let r = await fetch(map('view', { cam: 'top' }));
  check(r.ok && r.headers.get('content-type') === 'image/png', `the top-view picture is a PNG (${r.status}${r.ok ? '' : ` ${await r.clone().text()}`})`);
  if (r.ok) writeFileSync(`${OUT}/5-view-top.png`, Buffer.from(await r.arrayBuffer()));
  r = await fetch(map('view', { x: 20, y: 11, r: 6 }));
  check(r.ok, `/__map/view near a spot (${r.status}${r.ok ? '' : ` ${await r.clone().text()}`})`);
  if (r.ok) writeFileSync(`${OUT}/5-view-near.png`, Buffer.from(await r.arrayBuffer()));
  await page.keyboard.press('t'); await sleep(500);
  await page.screenshot({ path: `${OUT}/6-top.png` });
  // 7. a building made in building mode (when there is one): chosen in the Prop tool's list, stood with a click, drawn from its file
  const made = await fetch(`${URL}/__map/buildings`).then((r) => r.json()).catch(() => []);
  const bn = (made.find((b) => b.name === 'stone-demo') ?? made.find((b) => !b.name.startsWith('zz-')))?.name;
  if (bn) {
    const r0 = (await state()).rev, w0 = (await state()).warnings, e0 = (await state()).errors;
    await page.keyboard.press('Escape'); await page.keyboard.press('p'); await page.select('#piece', `building.${bn}`);
    [sx, sy] = await scr(20, 18); await page.mouse.click(sx, sy); await after(r0);
    s = await api('scene'); await synced();
    const b = s.scene.objects.find((o) => o.kind === 'building');
    check(b?.building === bn && JSON.stringify(b.at) === '[20,18]' && b.front === 'S', `the Prop tool stands a building in the scene (${JSON.stringify(b)})`);
    const drawn = await page.evaluate(() => window.__editor.drawn('building.'));
    check(drawn > 5, `it is drawn from its file (${drawn} meshes)`);
    // the compiler checks it (the game stands it) and says nothing else new: here it is off one flat terrace
    const st = await state(), fb = ((await api('findings')).findings ?? []).filter((x) => (x.refs ?? []).includes(b?.id));
    check(st.warnings === w0 && st.errors - e0 === fb.length && fb.every((x) => x.code.startsWith('building')), `the compiler checks only the building (errors ${e0} → ${st.errors}: ${fb.map((x) => x.code).join(', ')})`);
    await page.keyboard.press('v'); await sleep(300); await page.mouse.click(sx, sy); await sleep(400);
    check((await state()).sel?.id === b?.id, `clicking it selects it (${JSON.stringify((await state()).sel)})`);
    check(!!(await page.$(`#inspect a[href="?building=${bn}"]`)), 'its inspector links to building mode');
    await page.keyboard.press('e'); await after(r0 + 1);
    s = await api('scene');
    check(s.scene.objects.find((o) => o.id === b?.id)?.front !== 'S', `E turns it (${s.scene.objects.find((o) => o.id === b?.id)?.front})`);
    // its style: the menu names a look, the scene keeps it and the building is drawn again in it, and the first entry takes it off
    const plain = await page.evaluate(() => window.__editor.drawn('building.')), r1 = (await state()).rev;
    await page.select('#o-look', 'old-wood'); await after(r1);
    s = await api('scene');
    const styled = await page.evaluate(() => window.__editor.drawn('building.'));
    check(s.scene.objects.find((o) => o.id === b?.id)?.look === 'old-wood' && styled !== plain, `the Style menu dresses it (${plain} meshes, then ${styled})`);
    await page.screenshot({ path: `${OUT}/7-building.png` });
    const r2 = (await state()).rev; await page.select('#o-look', ''); await after(r2);
    check(!('look' in ((await api('scene')).scene.objects.find((o) => o.id === b?.id) ?? { look: 1 })), 'and takes the style off again');
  } else console.log('skip building: none made');

  // 8. a marker: drawn with its label; a click on the label with 1 px of jitter selects it and leaves it where it is
  {
    const r0 = (await state()).rev;
    await fetch(`${URL}/__map/apply`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'zz-check', author: 'claude', ops: [{ op: 'add', kind: 'marker', id: 'start-0', at: [6.3, 15.2] }] }) });
    await after(r0); await until(() => !!window.__editor.markLabel('start-0'));
    await page.keyboard.press('Escape'); await page.keyboard.press('v'); await sleep(200);
    const lab = await page.evaluate(() => window.__editor.markLabel('start-0'));
    check(!!lab, 'the marker is drawn with its label');
    if (lab) {
      await page.mouse.move(lab[0], lab[1]); await page.mouse.down(); await sleep(100); await page.mouse.move(lab[0] + 1, lab[1] + 1); await sleep(100); await page.mouse.up(); await sleep(1500);
      const m = (await api('scene')).scene.objects.find((o) => o.id === 'start-0');
      check((await state()).sel?.id === 'start-0' && JSON.stringify(m?.at) === '[6.3,15.2]', `a click on its label selects it and leaves it in place (${JSON.stringify(m?.at)}, ${JSON.stringify((await state()).sel)})`);
      const r1 = (await state()).rev;
      await page.mouse.move(lab[0], lab[1]); await page.mouse.down();
      for (let k = 1; k <= 8; k++) await page.mouse.move(lab[0] + k * 10, lab[1]);
      await page.mouse.up(); await after(r1);
      const m2 = (await api('scene')).scene.objects.find((o) => o.id === 'start-0');
      check(m2 && m2.at[0] > 6.3 && Math.abs(m2.at[1] - 15.2) < 1, `dragging its label moves it by the drag (${JSON.stringify(m2?.at)})`);
      await page.screenshot({ path: `${OUT}/8-marker.png` });
    }
  }

  // 9. the hidden view page (used when no editor page shows the scene) keeps ?viewer=1 and answers again after a source edit
  // reloads it. A big scene (the court) is used: a viewer-less page on the software renderer cannot draw it in time.
  await page.close();
  const touch = () => { touched ??= readFileSync(TOUCH, 'utf8'); writeFileSync(TOUCH, `${touched}\n// editor:check touch ${Date.now()}\n`); };
  // a viewer page of our own: a source edit reloads it, and it must come back as a viewer
  const vp = await browser.newPage();
  await vp.goto(`${URL}/editor.html?scene=zz-check&viewer=1`, { waitUntil: 'load' });
  await vp.waitForFunction('window.__ready === true', { timeout: 180000 });
  const reloaded = vp.waitForNavigation({ waitUntil: 'load', timeout: 60000 }).catch(() => null);
  touch();
  await reloaded;
  await vp.waitForFunction('window.__ready === true', { timeout: 180000 });
  check(await vp.evaluate(() => document.body.classList.contains('viewer') && location.search.includes('viewer=1')), 'a viewer page is still a viewer after a source edit reloads it');
  await vp.close();
  // and the server's own hidden page answers for the court again after a reload
  const big = () => fetch(`${URL}/__map/view?${new URLSearchParams({ name: 'court', cam: 'top' })}`);
  r = await big();
  check(r.ok, `a picture of the court from the hidden page (${r.status}${r.ok ? '' : ` ${await r.clone().text()}`})`);
  touch();
  await sleep(3000);
  r = await big();
  check(r.ok, `the hidden page answers for the court after a source edit reloads it (${r.status}${r.ok ? '' : ` ${await r.clone().text()}`})`);
  check(!errors.length, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
} finally {
  restore();
  await browser.close();
  for (const ext of ['scene.json', 'draft.json', 'pins.json', 'history.jsonl', 'refs.json']) if (existsSync(`${SC}.${ext}`)) rmSync(`${SC}.${ext}`);
  rmSync(`${ROOT}/tools/kit/scenes/refs/zz-check`, { recursive: true, force: true });
}
console.log(fails.length ? `${fails.length} failed` : 'all passed');
process.exit(fails.length ? 1 : 0);
