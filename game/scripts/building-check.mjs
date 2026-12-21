// usage: node scripts/building-check.mjs [--url http://localhost:5187] [--shot out.png] [--drag-shot mid-drag.png]
// Checks the map editor's building mode by hand, as a user would: on a scratch building of its own it selects
// a volume by clicking it, raises its top by the blue handle, drags a corner, moves and groups volumes, adds stonework, reshapes a moulding, draws a box, and undoes. Needs a running
// dev server (npm run dev). The scratch file (tools/kit/buildings/zz-check.building.json) is removed at the end.
import { existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome } from './serve.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const url = opt('url', process.env.MAP_EDITOR_URL ?? 'http://localhost:5187'), shot = opt('shot', null), dragShot = opt('drag-shot', null);
const scratch = join(dirname(fileURLToPath(import.meta.url)), '../../tools/kit/buildings/zz-check.building.json');
const fails = [];
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) fails.push(what); };
const post = (path, body) => fetch(`${url}/__map/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

if (existsSync(scratch)) rmSync(scratch);
const roof = (kind, axis) => ({ kind, pitch: 45, axis, edge: 0, eave: 0.4, verge: 0.2, thick: 0.25 });
const FIXTURE = { schema: 1, name: 'zz-check', cell: 1.2, notes: '', volumes: [
  { id: 'v1', name: 'hall', poly: [[-14, -5], [8, -5], [8, 3], [-14, 3]], base: 0, top: 9, roof: roof('gable', 'x') },
  { id: 'v2', name: 'right wing', poly: [[8, -6], [17, -6], [17, 5], [8, 5]], base: 0, top: 12.5, roof: roof('gable', 'y') },
  { id: 'v3', name: 'landing', group: 'porch', poly: [[-6.5, 3], [1.5, 3], [1.5, 7.5], [-6.5, 7.5]], base: 0, top: 0.6, roof: roof('flat', 'x') },
  { id: 'v4', name: 'pediment', group: 'porch', poly: [[-5.5, 3], [0.5, 3], [0.5, 6.5], [-5.5, 6.5]], base: 5, top: 5.6, roof: roof('gable', 'y') },
] };
const made = await post('building-new', { name: 'zz-check' });
if (made.ok) await post('building', { name: 'zz-check', doc: FIXTURE });
if (!made.ok) { console.error(`could not make the scratch building: ${await made.text()}`); process.exit(1); }
const browser = await launchChrome({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width: 1600, height: 1000 });
  // every card open, as the steps below reach straight into them; folding has its own steps at the end
  await page.evaluateOnNewDocument(() => localStorage.setItem('building.fold', 'off'));
  await page.goto(`${url}/editor.html?building=zz-check&cam=game&tex=0`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__ready === true', { timeout: 180000 });
  const B = (js) => page.evaluate(`(() => { const b = window.__building; return ${js}; })()`);
  const settle = () => new Promise((r) => setTimeout(r, 800));
  // a click inside the inspector panel: its sticky bottom bar (Duplicate / Delete) covers buttons scrolled near the bottom, and puppeteer then presses the bar without an error, so centre the target first; the panel also redraws, which can swap the node between finding and pressing it ("Node is detached"), so wait for the redraw and press once more
  const click = async (sel) => {
    for (let tries = 0; ; tries++) {
      try { await page.waitForSelector(sel, { timeout: 10000 }); await page.$eval(sel, (el) => el.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.click(sel); return; }
      catch (e) { if (tries >= 2 || !/detached|not clickable|not visible/i.test(String(e))) throw e; await settle(); }
    }
  };
  const drag = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 }); await page.mouse.move(...to, { steps: 4 }); await page.mouse.up(); await settle(); };
  const volume = (id) => B(`b.doc().volumes.find((v) => v.id === ${JSON.stringify(id)})`);

  const count = await B('b.state().volumes');
  ok(count === 4, `the scratch building opens with its volumes (${count})`);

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
  ok(JSON.stringify(await B('b.state().sel')) === '["v2","v1"]', `Shift+click adds the hall to the selection (${JSON.stringify(await B('b.state().sel'))})`);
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

  // groups: the two grouped, then a click on one selects both, Alt+click the one, and ungrouping parts them
  const hallAt = async () => B('b.screen(-8, 3, 4)'), chord = async (keys, k) => { for (const m of keys) await page.keyboard.down(m); await page.keyboard.press(k); for (const m of keys) await page.keyboard.up(m); await settle(); };
  await page.keyboard.down('Shift'); await page.mouse.click(...await hallAt()); await page.keyboard.up('Shift'); await settle();
  await chord(['Control'], 'g');
  const gname = (await volume('v1')).group;
  ok(!!gname && (await volume('v2')).group === gname, `Ctrl+G groups the selection (${gname})`);
  await page.keyboard.press('Escape'); await settle();
  await page.mouse.click(...await hallAt()); await settle();
  ok(JSON.stringify((await B('b.state().sel')).sort()) === '["v1","v2"]', 'a click on one of a group selects the group');
  await page.keyboard.down('Alt'); await page.mouse.click(...await hallAt()); await page.keyboard.up('Alt'); await settle();
  ok(JSON.stringify(await B('b.state().sel')) === '["v1"]', 'Alt+click reaches the one volume');
  await page.keyboard.press('Escape'); await settle();
  await page.mouse.click(...await hallAt()); await settle();
  await chord(['Control', 'Shift'], 'g');
  ok(!(await volume('v1')).group && !(await volume('v2')).group, 'Ctrl+Shift+G ungroups');
  await page.mouse.click(...await B('b.screen(-2.5, 7.2, 0.6)')); await settle();
  ok((await B('b.state().sel')).length === 2, `a group read from the file holds: a click on the porch's landing selects both its volumes (${(await B('b.state().sel')).length})`);
  await page.keyboard.press('Escape'); await settle();
  await page.mouse.click(...await B('b.screen(12.5, 5, 6)')); await settle();

  // stonework on the right wing: a plinth, pilasters, and the moulding editor
  await page.click('[data-addc="plinth"]'); await settle();
  await page.click('[data-addp="pilaster"]'); await settle();
  const stone = await volume('v2');
  ok(stone.courses?.length === 1 && stone.courses[0].profile === 'plinth', 'the Plinth button adds a plinth course');
  ok(stone.piers?.length === 1 && stone.piers[0].kind === 'pilaster', 'the Pilasters button adds a set of pilasters');
  // stonework's own controls: its block in the view, rows, walls, hiding
  // from the left, so the wall nearest the camera (where the blocks sit) is clear of the side panel
  await B('b.lookFrom(-60, 30)'); await page.click('#lists [data-id="v2"]'); await settle();
  ok((await B('b.handles()')).every((h) => ['v', 'm', 'f', 'top'].includes(h.h.type)), 'a selected volume shows its own handles and none of its features\'');
  // a press on the course's card selects the course: its block shows, and the volume's handles make way
  await page.$eval('.stone[data-c]', (el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await settle();
  ok((await B('b.handles()')).every((h) => h.h.type === 'course') && (await B('b.state().focus'))?.key === 'c:c1', 'a press on a course\'s card selects it: only its own handles show');
  const purple = (await B('b.handles()')).find((h) => h.h.type === 'course');
  await drag(purple.s, [purple.s[0], purple.s[1] - 60]);
  // beside the block the pointer is on the course itself: it lights up, and a click marks its card
  const onCourse = (await B('b.handles()')).find((h) => h.h.type === 'course').s;
  await page.mouse.move(onCourse[0] + 40, onCourse[1]); await settle();
  ok((await B('b.state().hover'))?.key === 'c:c1', `a course under the pointer lights up (${JSON.stringify(await B('b.state().hover'))})`);
  await page.mouse.down(); await page.mouse.up(); await settle();
  ok((await B('b.state().focus'))?.key === 'c:c1' && !!(await page.$('.stone.focus[data-c="c1"]')), 'a click on it marks its card in the panel');
  await B('b.view("game")'); await page.click('#lists [data-id="v2"]'); await settle();
  const raised = (await volume('v2')).courses[0].at;
  ok(raised > 0 && Math.abs(raised * 20 - Math.round(raised * 20)) < 1e-6, `dragging a course's purple block moves it up the wall in 5 cm steps (${raised} m, ${JSON.stringify(purple)})`);
  const setField = (sel, value) => page.$eval(sel, (el, v) => { el.value = v; el.dispatchEvent(new Event('change')); }, value);
  await setField('.stone[data-c] [data-f="repeat"]', '3'); await settle();
  ok((await volume('v2')).courses[0].repeat === 3 && !!(await page.$('.stone[data-c] [data-f="every"]')), 'Rows repeats a course and shows the gap between rows');
  await page.click('.stone[data-c] [data-wall="0"]'); await settle();
  ok(JSON.stringify((await volume('v2')).courses[0].walls) === '[0]', 'a wall button keeps the course to that wall');
  await page.click('.stone[data-c] [data-wall="all"]'); await settle();
  ok((await volume('v2')).courses[0].walls === undefined, 'All puts it back on every wall');
  await page.click('.stone[data-p] [data-act="hide"]'); await settle();
  ok((await volume('v2')).piers[0].hidden === true && !(await B('b.handles()')).some((h) => h.h.type === 'pier'), 'the eye hides a pier set, and its block');
  await page.click('.stone[data-p] [data-act="hide"]'); await settle();
  await page.select('.stone[data-p] [data-f="by"]', 'count'); await settle();
  await setField('.stone[data-p] [data-f="count"]', '2'); await settle();
  await page.select('.stone[data-p] [data-f="toFrom"]', 'base'); await settle();
  const pier = (await volume('v2')).piers[0];
  ok(pier.by === 'count' && pier.count === 2 && pier.toFrom === 'base' && pier.to === 17, `pilasters take a count, and a stop measured from the base at the same height (${JSON.stringify(pier)})`);
  await page.click('.stone [data-act="edit"]'); await settle();
  ok(await page.evaluate(() => document.getElementById('profed').style.display === 'block' && document.querySelectorAll('#pf-svg circle').length >= 3), 'the pencil opens the moulding editor with its points');
  const dot = await page.evaluate(() => { const r = document.querySelector('#pf-svg circle[data-i="1"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await drag(dot, [dot[0] + 30, dot[1]]);
  const own = await B('b.doc().profiles?.plinth?.pts');
  ok(!!own && own[1][0] > 0.16, `dragging a point reshapes the moulding in the building's own copy (${own?.[1]})`);
  const edge = await page.evaluate(() => { const r = document.querySelector('#pf-svg line[data-e="0"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await drag(edge, [edge[0], edge[1] - 24]);
  const lifted = await B('b.doc().profiles.plinth.pts');
  ok(lifted[0][1] > 0 && lifted[0][1] === lifted[1][1] && lifted[1][0] === own[1][0], `dragging an edge moves both its points (${lifted[0]} and ${lifted[1]})`);
  const dot2 = await page.evaluate(() => { const r = document.querySelector('#pf-svg circle[data-i="2"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.keyboard.down('Shift'); await drag(dot2, [dot2[0] + 30, dot2[1] - 8]); await page.keyboard.up('Shift');
  const locked = await B('b.doc().profiles.plinth.pts[2]');
  ok(locked[0] > lifted[2][0] && locked[1] === lifted[2][1], `with Shift a point keeps to one direction (${lifted[2]} -> ${locked})`);
  if (shot) { await page.screenshot({ path: resolve(shot) }); console.log(`shot -> ${resolve(shot)}`); }
  await page.click('#pf-x'); await settle();
  // a style: the right wing's stonework under a name, worn by the hall too
  page.once('dialog', (d) => void d.accept('wing stone'));
  await page.select('#st-style', '+'); await settle();
  const styled = await B('b.doc()');
  ok(styled.styles?.['wing stone']?.courses?.length === 1 && styled.volumes.find((v) => v.id === 'v2').style === 'wing stone' && !styled.volumes.find((v) => v.id === 'v2').courses, 'Save as a new style moves the stonework into a named style');
  await settle();
  await page.keyboard.down('Shift');
  try { await click('#lists [data-id="v1"]'); } finally { await page.keyboard.up('Shift'); }
  await settle();
  await page.select('#st-style', 'wing stone'); await settle();
  ok((await volume('v1')).style === 'wing stone', 'a second volume wears the style');
  await page.click('[data-addc="cornice"]'); await settle();
  ok((await B('b.doc().styles["wing stone"].courses.length')) === 2, 'a course added with both selected goes into the style once');
  await page.click('#lists [data-id="v2"]'); await settle();
  // the roofline and stairs
  await page.click('[data-addc="modillion"]'); await settle();
  const brackets = (await B('b.doc().styles["wing stone"].courses')).at(-1);
  ok(brackets.profile === 'modillion' && brackets.dash?.every > 0, `the Brackets button adds a course in blocks (${JSON.stringify(brackets.dash)})`);
  await page.click(`.stone[data-c="${brackets.id}"] [data-dash="on"]`); await settle();
  ok(!(await B('b.doc().styles["wing stone"].courses')).at(-1).dash, 'unticking In blocks makes it one run');
  await page.click('[data-swall="0"]'); await settle();
  ok(JSON.stringify((await volume('v2')).steps?.walls) === '[0]', 'a Down from button puts stairs on that wall');
  await page.click('[data-swall="0"]'); await settle();
  ok(!(await volume('v2')).steps, 'and a second click takes them away');
  if (await page.$('#v-dormer')) {
    await page.click('#v-dormer'); await settle();
    ok((await volume('v2')).roof.dormers?.length === 1, 'Add dormers puts a set of dormers on the roof');
    await page.click('.dormer [data-act="del"]'); await settle();
    ok(!(await volume('v2')).roof.dormers?.length, 'and its ✕ removes it');
    await page.$eval('[data-k="roof.cap"]', (i) => { i.value = '0.2'; i.dispatchEvent(new Event('change')); }); await settle();
    ok((await volume('v2')).roof.cap === 0.2, 'Ridge capping takes a width');
  }
  // windows and doors
  await page.click('[data-addo="window"]'); await settle();
  ok((await volume('v2')).openings?.[0]?.kind === 'window', 'Add windows puts a set of windows on the volume');
  await page.select('.opening [data-of="head"]', 'round'); await settle();
  ok((await volume('v2')).openings[0].head === 'round', 'and its Head picks the arch');
  // the windows' own handles: selected by their card, their Height handle dragged up makes them taller
  await page.$eval('.stone.opening', (el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await settle();
  const grips = (await B('b.handles()')).filter((h) => h.h.type === 'feat'), tall = grips.find((h) => h.h.name === 'Height'), tall0 = (await volume('v2')).openings[0].height;
  if (tall) await drag(tall.s, [tall.s[0], tall.s[1] - 40]);
  ok(grips.length === 4 && (await volume('v2')).openings[0].height > tall0, `a selected window set shows its own four handles, and dragging Height up makes it taller (${tall0} -> ${(await volume('v2')).openings?.[0]?.height} m)`);
  await page.click('.opening [data-act="del"]'); await settle();
  ok(!(await volume('v2')).openings?.length, 'and its ✕ removes it');
  await page.click('#v-col'); await settle();
  ok((await volume('v2')).colonnade?.spacing > 0, 'Stands on columns turns the volume into a colonnade');
  await page.click('#v-col'); await settle();
  ok(!(await volume('v2')).colonnade, 'and unticking it makes the walls solid again');
  // copy and paste
  const had = await B('b.doc().styles["wing stone"].courses.length');
  await click('.stone[data-c] [data-act="copy"]'); await settle();
  await page.waitForSelector('.sec:not(.roofsec) [data-paste]', { timeout: 10000 }).catch(async () => { throw new Error(`no [data-paste] after Copy: clip ${await page.evaluate(() => localStorage.getItem('building.clip'))}, sections ${await page.$$eval('#inspect .sec', (s) => s.map((x) => x.querySelector('h4')?.textContent))}`); });
  await click('.sec:not(.roofsec) [data-paste]'); await settle();
  const pasted = await B('b.doc().styles["wing stone"].courses');
  ok(pasted.length === had + 1 && pasted.at(-1).profile === pasted[0].profile && pasted.at(-1).id !== pasted[0].id, 'a copied course pastes as a new course with its own id');
  await page.click('#v-rcopy'); await settle();
  ok(!!(await page.$('.roofsec [data-paste]')), 'Copy roof offers Paste in the roof section');
  if (await page.$('#v-sit')) {
    await page.click('#v-sit'); await settle();
    ok((await volume('v2')).roof.sit === false, 'unticking Sits on the cornice keeps the roof at the wall top');
  }

  await page.keyboard.press('b');
  await drag(await B('b.screen(-8, 10)'), await B('b.screen(-4, 13)'));
  const made2 = await B('b.doc().volumes.at(-1)');
  ok((await B('b.state().volumes')) === count + 1, 'the box tool adds a volume');
  ok(JSON.stringify(made2.poly) === JSON.stringify([[-8, 10], [-4, 10], [-4, 13], [-8, 13]]), `where it was dragged (${JSON.stringify(made2.poly)})`);

  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await settle();
  ok((await B('b.state().volumes')) === count, 'Ctrl+Z takes it away again');

  // the panel folds: cards shut to a header and a summary, and stay as left across a redraw. Only the showing tab's sections count: the others are display:none and cannot be clicked
  await page.keyboard.press('Escape'); await settle();
  const dressed = await B('(() => { const v = b.doc().volumes.find((x) => !x.group && ((x.courses ?? []).length || x.style)); if (!v) return null; const cx = v.poly.reduce((s, p) => s + p[0], 0) / v.poly.length, cy = v.poly.reduce((s, p) => s + p[1], 0) / v.poly.length; return { id: v.id, s: b.screen(cx, cy, v.top + 0.4) }; })()');
  if (dressed) { await page.mouse.click(...dressed.s); await settle(); }
  const cardsOf = () => page.$$eval('#inspect .sec:not(.offtab) .stone', (cs) => cs.map((c) => c.classList.contains('shut')));
  if ((await cardsOf()).length) {
    ok((await cardsOf()).every((s) => !s), 'with folding off every card is open');
    await B('b.fold(true)'); await settle();
    // folding splits the panel into tabs and only the showing tab's cards can be clicked: bring one that has cards forward
    for (const t of await page.$$('#inspect .tabs button')) { if ((await cardsOf()).length) break; await t.click(); await settle(); }
    ok((await cardsOf()).length > 0, 'a tab with cards is showing');
    ok((await cardsOf()).every((s) => s), `with folding on every card starts shut (${(await cardsOf()).length} cards)`);
    ok((await page.$eval('#inspect .sec:not(.offtab) .stone .sum', (e) => e.textContent.length)) > 8, 'a shut card says what it holds');
    await page.click('#inspect .sec:not(.offtab) .stone .twist'); await settle();
    ok((await cardsOf())[0] === false, 'its arrow opens it');
    await B('b.fold(true)'); await settle();
    ok((await cardsOf())[0] === false && (await cardsOf()).slice(1).every((s) => s), 'and it stays open across a redraw, the others shut');
    // a section alone on its tab hides its title and cannot be folded, but its open all / fold all still shows
    const ALL = '#inspect .sec.solo:not(.offtab) h4 .all';
    if ((await cardsOf()).length > 1) {
      ok(await page.$eval(ALL, (a) => !!a.offsetParent && a.textContent === 'open all').catch(() => false), 'a section alone on its tab still offers open all');
      ok(await page.$eval('#inspect .sec.solo:not(.offtab) > h4', (h) => !h.onclick), 'and its hidden title does not fold it');
      await page.click(ALL); await settle();
      ok((await cardsOf()).every((s) => !s) && (await page.$eval(ALL, (a) => a.textContent)) === 'fold all', 'open all opens every card, and turns to fold all');
      await page.click(ALL); await settle();
      ok((await cardsOf()).every((s) => s), 'fold all shuts them again');
    } else console.log('skip open all: the showing tab has one card');
    // a solo section hides its title and cannot be folded; the Shape tab's sections (Walls, columns, stairs) are never solo
    await page.click('#inspect .tabs [data-tab="shape"]'); await settle();
    const SEC = '#inspect .sec:not(.offtab)';
    ok(!!(await page.$(`${SEC} h4.fold`)), 'the Shape tab shows a section with a title');
    await page.click(`${SEC} h4.fold`); await settle();
    ok(await page.$eval(SEC, (s) => s.classList.contains('shut')), 'a section title folds its section');
    await page.click(`${SEC} h4.fold`); await settle();
    ok(!(await page.$eval(SEC, (s) => s.classList.contains('shut'))), 'and opens it again');
    await B('b.fold(false)'); await settle();
  } else console.log('skip folding: no cards on the selected volume');

  // textures: off for this run (software rendering is slow with them); the toggle turns them on and the page draws them without an error
  ok((await B('b.state().textured')) === false, 'tex=0 opens with plain colours');
  await page.click('#b-tex'); await settle(); await settle();
  ok((await B('b.state().textured')) === true && (await B('b.surfaces()')) >= 2, `Texture dresses the walls and roofs in painted surfaces with relief (${await B('b.surfaces()')} kinds drawn)`);
  await page.click('#b-tex'); await settle();
  ok((await B('b.state().textured')) === false && (await B('b.surfaces()')) === 0, 'and off again');
  ok(errors.length === 0, `no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
} finally {
  await browser.close();
  if (existsSync(scratch)) rmSync(scratch);
}
console.log(fails.length ? `${fails.length} failed` : 'building mode: all checks passed');
process.exit(fails.length ? 1 : 0);
