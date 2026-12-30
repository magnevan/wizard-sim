// usage: node scripts/frame-cost.mjs [district|opening|court ...] [--check [--base origin/main]] [--write [--why "reason"]] [--soft] [--crop [r]] [--shots] [--by-category] [--cost]
//        [--runs 12] [--frames 30] [--only foliage,props] [--query "kitbatch=0"] [--size 1920x1200] [--part 2/3] [--out dir]
//        [--walks S,A,B --paths paths.json [--skip A-07,A-08] [--cost-at S-03,B-10]]
//        (npm run frame-cost -- ... ; it needs a build: npm run build)
// What a frame costs at fixed spots of a room (STATIONS below), on the built client in headless Chrome. One page a room:
// the wizards are stood at each spot in turn, the view settles, and it prints and writes <out>/<room>.json with, a spot:
//   walked      scene nodes the renderer walks every pass (reachable through visible parents): the batches of the map
//               squares in sight (view3d/kit-batch.ts cull), and everything unbatched on the whole map. Each costs a
//               little processor time in the colour pass and again in the shadow pass
//   updated     scene nodes whose matrices three recomputes every frame (not under a frozen subtree, view3d/kit-batch.ts freeze)
//   calls, tris draw calls and triangles a frame, shadow pass included
//               (all four by category too in the JSON, byCategory: the F7 census tab's count, client census.ts;
//               --by-category prints them)
//   cpuMs       the script time of one render (the median of 30), the GPU not waited on
//   frameMs     frames back to back with the GPU waited on at the end: the least and the median of five runs of 20
//   fps         1000 / frameMs (the least): what the spot could reach with nothing else running
// --cost: what each category costs at each spot, as the F7 panel's Measure cost (client cost-measure.ts): hidden and
// shown in turn (--runs runs of --frames frames, the first frames of each dropped), on minus off, ± two standard errors:
//   cpu         the script time of a render;  frame  the render with the GPU waited on (CPU and GPU together)
// --only limits it to some categories. It takes about a minute a spot on a real GPU; on SwiftShader the times mean nothing.
// The counts are the same on any machine and any GPU, so they are what --check holds to scripts/frame-cost.budget.json:
// a spot fails when a count is over its budget, when one category's count is over that category's budget (so a change
// that adds foliage nodes says so by name), or when over 2% of its walked nodes have no category. --write sets the
// budgets to what was measured plus a fifth (a category's: plus a fifth or 20, whichever is more). The times are
// this machine's, now: say what else was running when quoting one. --soft draws with SwiftShader (the counts only: CI).
// work   counters of what passes touch (sim/src/work.ts; decisions code/2026-12-21-perf-work-gate), at each spot: ten sim
//        steps with no input (per tick) and ten drawn frames each asking for the ground under the screen's middle (per
//        frame): 'ray tris <aim|height|fader|other>' (triangles raycasts test), 'surface cells', ... They are exact and
//        the same on every run, so --check fails any over budget[room][spot].work by name, a counter the budget lacks
//        counts as 0, and --write sets them to the count plus a tenth (or 10).
// shaders the shader programs a room's load makes, the effects' included, and their source in KB: what the loading screen
//        waits for (decisions code/2026-12-25-shader-budget). --check holds them to budget.shaders[room], and over it lists
//        the largest with what wears them; --write sets the count plus a twentieth. Only with --soft: a page with full
//        shadows makes other programs, so without it they are printed and nothing more.
// Raising a budget takes a reason (decisions code/2026-12-21-perf-work-gate): --write keeps a budget the count still fits,
// lowers one with over half again what it would set, and raises one only for a count over it, and only with --why "<reason>",
// which it logs under `raises` in the budget file with the date and what it raised (without --why it writes nothing
// and lists them). --check --base <git ref> fails when a budget in the file is higher than in that ref's file with no
// new `raises` entry (CI gives the PR's base). --check also notes a budget over half again what --write would set (SLACK).
// --crop [r] (default 200 u; npm run check:frame-cost-crop): what grows with the map. Per room, the first spot is measured on
// the full map and again on a page that builds only the kit within r u of it (?kitnear: the sim and its floors stay whole),
// and every count (walked, updated, calls, tris, work) is printed full, crop and gap. A count that is more on the full map
// than on the crop grows with the map. --check fails a gap over budget.crop[room][count] (a missing one is 0) by name:
// "GROWS WITH THE MAP"; --write sets the gaps (rounded up to tens; triangles at least CROP_TRIS) under the same raise rule and --why as the budgets.
// A crop smaller than the view would show as calls and tris gaps. It is a run of its own, without the other budgets, and CI's own job.
// --part i/n measures only that share of each room's spots, in their order, so CI can share a room between machines.
// --shots saves each spot's picture beside the numbers (<room>-<spot>.png), to compare before and after a change.
// --walks: the spots are instead the points of those walks (sim u, named <walk>-<nn>), from a paths file that
// tools/opening-paper-map/walk_check.py --paths wrote (scripts/walk-film.mjs keeps one in its out dir); --skip leaves
// some out, --cost-at measures --cost at only those. They have no budgets:
// --check, --write and names the paths file lacks are refused.
// Serves dist/ with vite preview on PREVIEW_PORT (default 4197).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.PREVIEW_PORT ??= '4197';
const { ROOT, launchChrome, startPreview } = await import('./serve.mjs');

/** A room's spots: the shot that loads it (client shots.ts), then scene points (u) the party is stood at; the first is where the shot stands seat 0. */
const STATIONS = {
  district: { shot: 'district', at: { 'start court': [342, 168], court: [310, 310], gorge: [520, 108], cliff: [90, 262], 'infirmary bend': [570, 244], 'harbor stair': [162, 291] } },
  opening: { shot: 'opening-start', at: { 'start court': [342, 168], 'main gate': [412, 252], 'guards yard': [426, 243], road: [572, 262], battery: [605, 114], 'drill yard': [226, 182], 'gorge bridge': [531.4, 108.8] } },
  trip: { shot: 'trip', sim: true, at: { village: [-264, -9], 'dark town': [-7, -54], camp: [176, 20], wood: [-190, -38] } },   // (a generated road: no budget, for comparing two looks of it with --query)
  trip2: { shot: 'land', sim: true, at: { 'old wood': [217, -42] } },   // (where bench/old-wood.json fights; no budget)
  landb1600073: { shot: 'landb1600073', sim: true, at: { start: [-29, 193], 'dark town': [-137, -18], village: [408, 218], camp: [201, 128] } },   // (a wide one, dealt: its files must be in public/lands)
  court: { shot: 'plaza', at: { plaza: [141.5, 135.5], hall: [147, 44] } },
};
const COUNTS = ['walked', 'updated', 'calls', 'tris'];
/** --crop: the box's half-side round the first spot, u (the default r). */
const CROP_R = 200;
/** --crop: the least triangle gap --write allows: far ground adds a few wide triangles to the tiles in view. why: code/2026-12-24-ground-in-tiles */
const CROP_TRIS = 2000;
/** A budget over a measured count: a fifth more, rounded up to tens; a category's at least 20 more, so small ones don't flap. */
/** A work budget over a measured counter (exact counts): a tenth more, or 10 more, whichever is more. */
const workRoom = (v) => Math.ceil(Math.max(v * 1.1, v + 10));
const headroom = (v, floor = 0) => Math.ceil(Math.max(v * 1.2, v + floor) / 10) * 10;
/** The most of the walked nodes that may have no category (--check). */
const OTHER_SHARE = 0.02;
/** A budget over this many times the one --write would set from the count is slack (--check notes it, --write lowers it). */
const SLACK = 1.5;

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf('--' + n); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = (n, d) => { const i = args.indexOf('--' + n); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const why = opt('why', ''), base = opt('base', '');
const check = flag('check'), write = flag('write'), soft = flag('soft'), shots = flag('shots'), byCat = flag('by-category'), cost = flag('cost');
// --crop [r]: the crop check (below); r in u, default CROP_R
const ci = args.indexOf('--crop');
const crop = ci < 0 ? 0 : Number(/^\d+(\.\d+)?$/.test(args[ci + 1] ?? '') ? args.splice(ci, 2)[1] : (args.splice(ci, 1), CROP_R));
const runs = Number(opt('runs', 0)) || undefined, frames = Number(opt('frames', 0)) || undefined, only = opt('only', '').split(',').filter(Boolean);
if (cost && soft) console.log('--cost with --soft: SwiftShader\'s times mean nothing (a test of the script only)');
// SwiftShader draws a third of the size with a small shadow map and no MSAA: the same view, so the same counts, in a
// fraction of the time
const query = [opt('query', ''), soft ? 'shadows=low&msaa=0' : ''].filter(Boolean).join('&');
const size = opt('size', soft ? '640x400' : '1920x1200').split('x').map(Number), out = resolve(opt('out', 'shots/frame-cost'));
const walks = opt('walks', '').split(',').filter(Boolean), pathsFile = opt('paths', ''), skip = new Set(opt('skip', '').split(',').filter(Boolean));
const costAt = new Set(opt('cost-at', '').split(',').filter(Boolean));
const part = opt('part', '1/1').split('/').map(Number);
if (!(part.length === 2 && part.every(Number.isInteger) && part[0] >= 1 && part[0] <= part[1])) { console.log('--part takes i/n, as 2/3'); process.exit(1); }
const rooms = args.length ? args : ['district'];
if (crop && part[1] > 1) { console.log('--crop measures one spot a room: leave out --part'); process.exit(1); }
if (crop && (walks.length || cost || shots)) { console.log('--crop goes with --check or --write only (no --walks, --cost, --shots)'); process.exit(1); }
if (walks.length) {
  if (rooms.length !== 1 || !pathsFile) { console.log('--walks takes one room and --paths <walk_check.py --paths output>'); process.exit(1); }
  if (check || write) { console.log('--walks has no budgets: leave out --check and --write'); process.exit(1); }
  if (costAt.size && !cost) { console.log('--cost-at needs --cost'); process.exit(1); }
  const paths = JSON.parse(readFileSync(pathsFile, 'utf8')), at = {};
  for (const id of walks) (paths[id]?.points ?? []).forEach((p, k) => { at[`${id}-${String(k).padStart(2, '0')}`] = p; });
  const missing = [...walks.filter((id) => !paths[id]?.points?.length), ...[...skip, ...costAt].filter((n) => !at[n])];
  if (missing.length) { console.log(`not in ${pathsFile}: ${missing.join(', ')}`); process.exit(1); }
  for (const n of skip) delete at[n];
  STATIONS[rooms[0]] = { ...STATIONS[rooms[0]], at, sim: true };
}
for (const r of rooms) if (!STATIONS[r]) { console.log(`no stations for ${r}: one of ${Object.keys(STATIONS).join(', ')}`); process.exit(1); }
const BUDGET = join(here, 'frame-cost.budget.json');
const budget = existsSync(BUDGET) ? JSON.parse(readFileSync(BUDGET, 'utf8')) : {};
budget.raises ??= [];
if (why && !write) { console.log('--why goes with --write'); process.exit(1); }
if (base && !check) { console.log('--base goes with --check'); process.exit(1); }
// raised against the base branch's budgets with no reason logged: fails before any page loads
if (base) {
  let old;
  try { old = JSON.parse(execFileSync('git', ['show', `${base}:game/scripts/frame-cost.budget.json`], { cwd: join(here, '..', '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })); } catch (e) {
    // a base without the file has nothing to compare; any other failure (no such ref: a fetch that didn't happen) fails
    if (!/does not exist in|exists on disk, but not in/.test(String(e.stderr))) { console.log(`can't read the budgets at ${base}: ${String(e.stderr || e.message).trim()}`); process.exit(1); }
    old = null;
  }
  if (!old) console.log(`(no budget file at ${base}: nothing to compare)`);
  else {
    const up = raised(old, budget);
    if (up.length && budget.raises.length <= (old.raises ?? []).length) {
      console.log(`budgets raised since ${base} with no reason logged (npm run frame-cost -- <rooms> --soft --write --why "<reason>"):`);
      for (const r of up) console.log(`  ${r}`);
      process.exit(1);
    }
    if (up.length) console.log(`${up.length} budget(s) raised since ${base}: ${budget.raises.slice((old.raises ?? []).length).map((x) => `"${x.why}"`).join('; ')}`);
  }
}
mkdirSync(out, { recursive: true });

const stop = await startPreview();
let failed = 0;
const raises = [];
try {
  const gl = soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
  const browser = await launchChrome({ headless: true, protocolTimeout: 1800000, args: gl });
  if (crop) await cropRun(browser);
  else for (const room of rooms) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log('page error:', e.message));
    await page.setViewport({ width: size[0], height: size[1] });
    const t0 = Date.now();
    await page.goto(`${ROOT}index.html?shot=${STATIONS[room].shot}${soft ? '' : '&perf=1'}${query ? '&' + query : ''}`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 1200000, polling: 500 });
    const err = await page.evaluate(() => window.__error);
    if (err) throw new Error(err);
    const loadS = (Date.now() - t0) / 1000;
    const shaders = await page.evaluate(shadersOf);   // (before a spot adds its own)
    const spots = Object.entries(STATIONS[room].at), rows = {}, first = spots[0][1], cut = (i) => Math.round((i * spots.length) / part[1]);
    for (const [k, [name, at]] of spots.slice(cut(part[0] - 1), cut(part[0])).entries()) {
      rows[name] = await page.evaluate(measure, at, first, !soft, k === 0, !!STATIONS[room].sim);
      if (cost && (!costAt.size || costAt.has(name))) rows[name].cost = await page.evaluate(measureCost, { runs, frames, only });
      if (shots) await page.screenshot({ path: join(out, `${room}-${name.replace(/\W+/g, '-')}.png`) });
    }
    const gpu = await page.evaluate(() => { const g = window.wizardSim.view.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'unknown'; });
    const textures = await page.evaluate(texturesOf);
    await page.close();
    writeFileSync(join(out, `${room}.json`), `${JSON.stringify({ room, made: new Date().toISOString(), gpu, size, query, loadS, shaders, textures, spots: rows }, null, 2)}\n`);
    printTextures(textures);
    failed += checkShaders(room, shaders);
    console.log(`\n${room}: ${gpu}, ${size.join('x')}${query ? ', ' + query : ''}, ready in ${loadS.toFixed(0)} s`);
    console.log(`${'spot'.padEnd(16)}${'walked'.padStart(8)}${'updated'.padStart(9)}${'calls'.padStart(7)}${'tris'.padStart(10)}${soft ? '' : `${'cpuMs'.padStart(8)}${'frameMs'.padStart(9)}${'(median)'.padStart(9)}${'fps'.padStart(6)}`}`);
    for (const [name, r] of Object.entries(rows)) {
      console.log(`${name.padEnd(16)}${String(r.walked).padStart(8)}${String(r.updated).padStart(9)}${String(r.calls).padStart(7)}${String(r.tris).padStart(10)}${soft ? '' : `${r.cpuMs.toFixed(1).padStart(8)}${r.frameMs.toFixed(1).padStart(9)}${r.frameMsMedian.toFixed(1).padStart(9)}${(1000 / r.frameMs).toFixed(0).padStart(6)}`}`);
      const b = budget[room]?.[name];
      if (check && b) for (const k of COUNTS) if (r[k] > b[k]) { failed++; console.log(`  OVER BUDGET: ${k} ${r[k]} > ${b[k]}`); }
      if (check && !b) console.log('  (no budget for this spot: --write sets one)');
      if (check && b && !b.byCategory) console.log('  (no category budgets for this spot: --write sets them)');
      printWork(r.work);
      if (check && b && !b.work) console.log('  (no work budgets for this spot: --write sets them)');
      if (check && b?.work) {
        for (const [k, v] of Object.entries(r.work)) if (v > (b.work[k] ?? 0)) { failed++; console.log(`  OVER BUDGET: work '${k}' ${v} > ${b.work[k] ?? 0}`); }
      }
      if (check && b?.byCategory) for (const [cat, row] of Object.entries(r.byCategory)) {
        const bc = b.byCategory[cat] ?? { walked: 0, updated: 0, calls: 0, tris: 0 };
        for (const k of COUNTS) if (row[k] > bc[k]) { failed++; console.log(`  OVER BUDGET: ${cat} ${k} ${row[k]} > ${bc[k]}`); }
      }
      if (byCat || cost) printCategories(r);
      // everything drawn has a category (client census.ts): an untagged builder shows up here
      const other = r.byCategory.other.walked;
      if (check && other > OTHER_SHARE * r.walked) { failed++; console.log(`  UNTAGGED: ${other} of ${r.walked} walked nodes are 'other' (over ${OTHER_SHARE * 100}%): tag their builder (census.ts tag)`); }
      const next = {
        work: Object.fromEntries(Object.entries(r.work).map(([k, v]) => [k, workRoom(v)])),
        ...Object.fromEntries(COUNTS.map((k) => [k, headroom(r[k])])),
        byCategory: Object.fromEntries(Object.entries(r.byCategory).map(([cat, row]) => [cat, Object.fromEntries(COUNTS.map((k) => [k, headroom(row[k], 20)]))])),
      };
      if (check && b) for (const [path, v, cap, fresh] of leaves(r, b, next)) if (cap > SLACK * fresh) console.log(`  SLACK: ${path} budget ${cap} for ${v} (--write lowers it to ${fresh})`);
      if (write) (budget[room] ??= {})[name] = settle(r, b, next, `${room}/${name}`, raises);
    }
  }
  await browser.close();
} finally { stop(); }
if (write && raises.length && !why) {
  console.log(`\n${raises.length} budget(s) would go up; nothing written. Say why with --why "<reason>" (it is logged in the budget file):`);
  for (const r of raises) console.log(`  ${r}`);
  process.exit(1);
}
if (write) {
  if (raises.length) budget.raises.push({ date: new Date().toISOString().slice(0, 10), why, raised: raises });
  writeFileSync(BUDGET, `${JSON.stringify(budget, null, 2)}\n`); console.log(`\nbudgets written: ${BUDGET}${raises.length ? ` (${raises.length} raised: "${why}")` : ''}`);
}
if (failed) { console.log(`\n${failed} count(s) over budget (scripts/frame-cost.budget.json; docs/decisions/code/2026-12-16-frame-cost-by-map-size.md says what each count means and what to do)`); process.exit(1); }

/**
 * In the page: each painted texture the client loaded (world/tex-ktx2.ts): its format, and bytes downloaded and held in
 * video memory, mips included. Headless Chrome with SwiftShader reports BC7, so the sizes there are the packed ones;
 * a GPU with no compressed format gets RGBA8 (scripts/textures-ktx2.mjs --report gives the packed sizes without a page).
 */
function texturesOf() { return window.wizardSim.textures(); }
/** The table of texturesOf, and its totals. */
function printTextures(t) {
  if (!t.length) return;
  const mb = (n) => (n / 1048576).toFixed(1);
  console.log(`\ntextures: ${t.length} painted, ${mb(t.reduce((n, x) => n + x.download, 0))} MB downloaded, ${mb(t.reduce((n, x) => n + x.gpu, 0))} MB in video memory here (${[...new Set(t.map((x) => x.format))].join(', ')})`);
  for (const x of t.sort((a, b) => b.gpu - a.gpu)) console.log(`  ${x.name.padEnd(18)}${x.format.padEnd(10)}${`${x.width}x${x.height}`.padEnd(11)}${`${(x.download / 1024).toFixed(0)} KB`.padStart(9)}${`${mb(x.gpu)} MB`.padStart(10)}`);
}

/** Loads a room's shot in a new page (with extra query), ready to measure; returns [page, seconds]. */
async function openRoom(browser, room, extra) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.setViewport({ width: size[0], height: size[1] });
  const t0 = Date.now(), q = [query, extra].filter(Boolean).join('&');
  await page.goto(`${ROOT}index.html?shot=${STATIONS[room].shot}${soft ? '' : '&perf=1'}${q ? '&' + q : ''}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 1200000, polling: 500 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error(err);
  return [page, (Date.now() - t0) / 1000];
}

/** A row's countable numbers flat: the four counts, the work counters, and each category's walked and updated. */
function flat(r) {
  const o = Object.fromEntries(COUNTS.map((k) => [k, r[k]]));
  for (const [k, v] of Object.entries(r.work)) o[`work.${k}`] = v;
  return o;
}

/**
 * --crop: each room's first spot measured on the full map and again on a page that builds only the kit within CROP r u of
 * it (?kitnear, a box in sim u: the spot plus the page's scene-to-sim offset). Whatever a count is more on the full map
 * than on the crop grows with the map. The gaps are held to budget.crop[room][count] (a missing one is 0): --check fails
 * a count over it, --write sets them (rounded up to tens, triangles at least 2,000) under settle's raise rule.
 */
async function cropRun(browser) {
  for (const room of rooms) {
    const [name, at] = Object.entries(STATIONS[room].at)[0];
    const t0 = Date.now();
    const [full, , off] = await (async () => {
      const [page] = await openRoom(browser, room, '');
      const row = await page.evaluate(measure, at, at, !soft, true, false);
      const off = await page.evaluate(() => window.__frameCostOff);
      await page.close();
      return [row, 0, off];
    })();
    const box = [at[0] + off[0] - crop, at[1] + off[1] - crop, at[0] + off[0] + crop, at[1] + off[1] + crop].map((v) => Math.round(v)).join(',');
    const [page] = await openRoom(browser, room, `kitnear=${box}`);
    const cropped = await page.evaluate(measure, at, at, !soft, true, false);
    await page.close();
    const a = flat(full), b = flat(cropped), keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    console.log(`\n${room} '${name}' scene (${at.join(', ')}), box ${box} (r ${crop}), ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    console.log(`${'count'.padEnd(28)}${'full'.padStart(10)}${'crop'.padStart(10)}${'gap'.padStart(10)}${'allowed'.padStart(9)}`);
    const allowed = budget.crop?.[room] ?? {}, gaps = {};
    for (const k of keys) {
      const gap = (a[k] ?? 0) - (b[k] ?? 0);
      if (gap > 0) gaps[k] = gap;
      console.log(`${k.padEnd(28)}${String(a[k] ?? 0).padStart(10)}${String(b[k] ?? 0).padStart(10)}${String(gap).padStart(10)}${String(allowed[k] ?? 0).padStart(9)}`);
      if (check && gap > (allowed[k] ?? 0)) { failed++; console.log(`  GROWS WITH THE MAP: ${k} full ${a[k] ?? 0}, cropped ${b[k] ?? 0}, gap ${gap} > allowed ${allowed[k] ?? 0}`); }
      if (check && (allowed[k] ?? 0) > 0 && gap < allowed[k] * 0.5 && allowed[k] > (k === 'tris' ? CROP_TRIS : 20)) console.log(`  SLACK: ${k} allowed gap ${allowed[k]} for ${gap}`);
    }
    // where the walked gap is: the categories
    for (const k of COUNTS) {
      const cats = Object.keys(full.byCategory).map((c) => [c, full.byCategory[c][k] - (cropped.byCategory[c]?.[k] ?? 0), full.byCategory[c][k], cropped.byCategory[c]?.[k] ?? 0]).filter((x) => x[1] !== 0);
      if (cats.length) console.log(`  ${k} gap by category (gap, full, crop): ${cats.map(([c, g, f, p]) => `${c} ${g} (${f}, ${p})`).join(', ')}`);
    }
    if (write) {
      const fresh = Object.fromEntries(Object.entries(gaps).map(([k, g]) => [k, Math.ceil(g / 10) * 10]));
      fresh.tris = Math.max(fresh.tris ?? 0, CROP_TRIS);
      const old = budget.crop?.[room], out = {};
      for (const [k, v] of Object.entries(fresh)) {
        const was = old?.[k];
        if (was === undefined) { raises.push(`crop/${room} ${k}: new, allowed gap ${v}`); out[k] = v; }
        else if ((gaps[k] ?? 0) > was) { raises.push(`crop/${room} ${k}: ${was} -> ${v} (gap ${gaps[k]})`); out[k] = v; }
        else out[k] = was > SLACK * v ? v : was;
      }
      (budget.crop ??= {})[room] = out;
    }
  }
}

/** In the page: how many programs the load made, their source (KB, both stages), and the largest with what wears each. */
function shadersOf() {
  const { view } = window.wizardSim, { stage } = view.spells, gl = view.renderer.getContext(), who = new Map();
  for (const scene of [view.scene, stage.scene, stage.distort]) scene.traverse((o) => {
    for (const m of [o.material ?? []].flat()) {
      const q = view.renderer.properties.get(m).currentProgram;
      if (q && !who.has(q)) who.set(q, `${m.name || m.type} on ${o.name || o.parent?.name || o.type}`);
    }
  });
  const all = view.renderer.info.programs.map((q) => ({ kb: [q.vertexShader, q.fragmentShader].reduce((n, x) => n + (gl.getShaderSource(x) ?? '').length, 0) / 1024, who: who.get(q) ?? 'a pass, a shadow or a stand-in' }));
  return { programs: all.length, kb: Math.round(all.reduce((n, x) => n + x.kb, 0)), largest: all.sort((a, b) => b.kb - a.kb).slice(0, 15).map((x) => ({ ...x, kb: Math.round(x.kb) })) };
}

/** Prints a room's shaders and holds them to their budget (--check) or sets it (--write); how many are over. */
function checkShaders(room, now) {
  const was = budget.shaders?.[room], set = {};
  let over = 0;
  console.log(`shaders: ${now.programs} programs, ${now.kb} KB of source${soft ? '' : ' (their budget is for --soft)'}`);
  if (!soft) return 0;
  if (check && !was) console.log('  (no shader budget for this room: --write sets one)');
  for (const k of ['programs', 'kb']) {
    const fresh = Math.ceil(now[k] * 1.05), up = was?.[k] === undefined || now[k] > was[k];
    if (check && was && up) { over++; console.log(`  OVER: shaders.${k} ${now[k]}, budget ${was[k] ?? 'none'}`); }
    if (write && up) raises.push(`${room} shaders.${k}: ${was?.[k] ?? 'new'} -> ${fresh} (count ${now[k]})`);
    set[k] = up || was[k] > 1.15 * fresh ? fresh : was[k];
  }
  if (write) (budget.shaders ??= {})[room] = set;
  if (over) {
    console.log('  every load compiles all of these, about a second of the driver\'s work for a large one: share a program, or drop a variant, before raising it. The largest:');
    for (const x of now.largest) console.log(`    ${String(x.kb).padStart(4)} KB  ${x.who}`);
  }
  return over;
}

/** Each count of a spot's row with its budget and the budget --write would set now: [path, count, budget, fresh]. */
function leaves(r, b, next) {
  const out = [];
  for (const k of COUNTS) if (b[k] !== undefined) out.push([k, r[k], b[k], next[k]]);
  for (const [k, v] of Object.entries(r.work ?? {})) if (b.work?.[k] !== undefined) out.push([`work.${k}`, v, b.work[k], next.work[k]]);
  for (const [cat, row] of Object.entries(r.byCategory ?? {})) for (const k of COUNTS) if (b.byCategory?.[cat]?.[k] !== undefined) out.push([`byCategory.${cat}.${k}`, row[k], b.byCategory[cat][k], next.byCategory[cat][k]]);
  return out;
}

/**
 * The budget --write leaves for a spot: the old budget where the count still fits it and it isn't slack, the new one
 * (count plus headroom) where it is slack or missing, and the new one where the count is over the old, noted in `raises`.
 */
function settle(r, old, next, at, raises) {
  if (!old) { raises.push(`${at}: new spot`); return next; }
  const pick = (count, was, now, path) => {
    if (was === undefined) { raises.push(`${at} ${path}: new, ${now} (count ${count})`); return now; }
    if (count > was) { raises.push(`${at} ${path}: ${was} -> ${now} (count ${count})`); return now; }
    return was > SLACK * now ? now : was;
  };
  const out = { work: {}, byCategory: {} };
  for (const [k, v] of Object.entries(next.work)) out.work[k] = pick(r.work[k], old.work?.[k], v, `work.${k}`);
  for (const k of COUNTS) out[k] = pick(r[k], old[k], next[k], k);
  for (const [cat, row] of Object.entries(next.byCategory)) {
    out.byCategory[cat] = {};
    for (const k of COUNTS) out.byCategory[cat][k] = pick(r.byCategory[cat][k], old.byCategory?.[cat]?.[k], row[k], `byCategory.${cat}.${k}`);
  }
  return out;
}

/** Every budget number higher in `now` than in `old` (both budget files), as 'room/spot path: old -> new'. */
function raised(old, now) {
  const out = [];
  const walk = (a, b, path) => {
    for (const [k, v] of Object.entries(b ?? {})) {
      if (k === 'raises') continue;
      const p = path ? `${path}.${k}` : k;
      if (typeof v === 'number') { if (typeof a?.[k] === 'number' ? v > a[k] : true) out.push(`${p}: ${a?.[k] ?? 'none'} -> ${v}`); }
      else if (v && typeof v === 'object') walk(a?.[k], v, p);
    }
  };
  walk(old, now, '');
  return out;
}

/** A spot's work counters on one line each way: per frame (client) or per tick (sim; '/tick' ones too). */
function printWork(work) {
  console.log(`  work: ${Object.entries(work).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
}

/** A spot's categories: the counts, and the costs when measured. */
function printCategories(r) {
  const n = (v) => String(v).padStart(8);
  // pm is null when it isn't known (one pair of runs: no spread)
  const pm = (d) => (d && d.mean !== null ? `${d.mean.toFixed(2)}±${d.pm === null ? '?' : d.pm.toFixed(2)}`.padStart(13) : ''.padStart(13));
  console.log(`  ${'category'.padEnd(12)}${'walked'.padStart(8)}${'updated'.padStart(8)}${'calls'.padStart(8)}${'tris'.padStart(8)}${r.cost ? `${'cpu ms'.padStart(13)}${'frame ms'.padStart(13)}` : ''}`);
  const cats = Object.entries(r.byCategory).filter(([, x]) => x.walked || x.updated || x.calls).sort((a, b) => b[1].walked - a[1].walked);
  for (const [cat, x] of cats) console.log(`  ${cat.padEnd(12)}${n(x.walked)}${n(x.updated)}${n(x.calls)}${n(x.tris)}${r.cost ? `${pm(r.cost[cat]?.cpu)}${pm(r.cost[cat]?.frame)}` : ''}`);
}

/**
 * In the page, at a spot measure() stood the party in: each category's cost, by hiding it (View3D.switches) in turn
 * with the F7 panel's order of runs and statistics (client cost-measure.ts, through window.wizardSim.costMeasure).
 */
function measureCost({ runs, frames, only }) {
  const W = window.wizardSim, v = W.view, sw = v.switches, M = W.costMeasure, g = v.renderer.getContext(), px = new Uint8Array(4);
  const sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
  const RUNS = runs ?? M.RUNS, N = frames ?? M.RUN_FRAMES, SKIP = Math.min(M.SKIP, Math.max(1, N >> 2));
  const c = v.census(), out = {};
  const cats = Object.keys(c.by).filter((k) => c.by[k].walked > 0 && k !== 'other' && (!only.length || only.includes(k)));
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
  sw.clear();
  try { for (const cat of cats) {
    const per = [];
    for (let k = 0; k < RUNS; k++) {
      const on = M.onInRun(k);
      sw.hide(cat, !on); sw.hold = false;
      for (let i = 0; i < SKIP; i++) { v.render(); sync(); }
      sw.hold = true;
      const cpu = [], fr = [];
      for (let i = 0; i < N; i++) { const s = performance.now(); v.render(); const m = performance.now(); sync(); cpu.push(m - s); fr.push(performance.now() - s); }
      per.push({ on, cpu: mean(cpu), frame: mean(fr) });
    }
    sw.hold = false; sw.hide(cat, false);
    const dc = [], df = [];
    for (let k = 0; k + 1 < per.length; k += 2) {
      const a = per[k], b = per[k + 1], onR = a.on ? a : b, offR = a.on ? b : a;
      dc.push(onR.cpu - offR.cpu); df.push(onR.frame - offR.frame);
    }
    const r = (d) => ({ mean: +d.mean.toFixed(3), pm: Number.isFinite(d.pm) ? +d.pm.toFixed(3) : null });
    out[cat] = { cpu: r(M.meanPm(dc)), frame: r(M.meanPm(df)), runs: RUNS, frames: N };
  } } finally { sw.hold = false; sw.clear(); }
  v.render();
  return out;
}

/** In the page: stand the party at a spot (scene u, or sim u with `sim`), let the view settle, count and time. `first`: the shot's own spot. */
function measure([x, y], shotAt, timed, first, sim) {
  const W = window.wizardSim, v = W.view, w = W.world, R = v.renderer, g = R.getContext(), px = new Uint8Array(4);
  const sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);   // can't return before the GPU is done
  // the shot stood seat 0 at shotAt (scene u): the sim's offset from the scene follows
  const off = sim ? [0, 0] : (window.__frameCostOff ??= first ? [w.bodies.x[0] - shotAt[0], w.bodies.y[0] - shotAt[1]] : null), [ox, oy] = off;
  const seats = []; for (let s = 0; s < w.seats.active.length; s++) if (w.seats.active[s]) seats.push(s);
  // the same count as the F7 census tab (client census.ts)
  // and one frame's draws by category (census.ts DrawCount), merged into the census's rows
  const nodes = () => {
    const c = v.census(), d = v.drawCount;
    d.start(); v.render(); sync();
    const dr = d.stop(), by = {};
    for (const k of new Set([...Object.keys(c.by), ...Object.keys(dr)])) by[k] = { walked: c.by[k]?.walked ?? 0, updated: c.by[k]?.updated ?? 0, calls: dr[k]?.calls ?? 0, tris: dr[k]?.tris ?? 0 };
    return { walked: c.walked, updated: c.updated, byCategory: by };
  };
  {
    seats.forEach((s, k) => { w.bodies.x[s] = x + ox + 2 * k; w.bodies.y[s] = y + oy + k; });
    v.beforeStep(w);
    v.camera.reset();
    for (let i = 0; i < (timed ? 40 : 6); i++) v.draw(w, 0, performance.now());
    sync();
    const r = { ...nodes(), calls: v.info.calls, tris: v.info.triangles };
    if (timed) {
      const cpu = [];
      for (let i = 0; i < 30; i++) { const s = performance.now(); v.render(); cpu.push(performance.now() - s); sync(); }
      const runs = [];
      for (let k = 0; k < 5; k++) { const s = performance.now(); for (let i = 0; i < 20; i++) v.render(); sync(); runs.push((performance.now() - s) / 20); }
      cpu.sort((a, b) => a - b); runs.sort((a, b) => a - b);
      Object.assign(r, { cpuMs: +cpu[15].toFixed(2), frameMs: +runs[0].toFixed(2), frameMsMedian: +runs[2].toFixed(2) });
    }
    r.work = workOf(W, v, w);
    v.draw(w, 0, performance.now());
    return r;
  }

  /**
   * In the page, at a spot: the work counters (sim/src/work.ts) of ten sim steps with nobody pressing anything
   * (per tick) and of ten drawn frames, each asking for the ground under the screen's middle once (per frame). The
   * cursor moves a little each frame so the ground lookup's memo doesn't skip its ray. A counter both phases add to (the sim
   * steps' own aim ray) keeps its name for the frames and is '<name> /tick' for the ticks. Counts are exact: the same on every run.
   */
  function workOf(W, v, w) {
    const N = 10, out = {};
    W.measureWork(true);
    W.workTake();
    W.step(N);
    const ticks = W.workTake();
    delete ticks['sim steps'];
    const cx = v.canvas.clientWidth / 2, cy = v.canvas.clientHeight / 2;
    for (let i = 0; i < N; i++) { v.camera.screenToWorld(cx + 0.37 * (i + 1), cy + 0.21 * (i + 1)); v.draw(w, 0, performance.now()); }
    const frames = W.workTake();
    W.measureWork(false);
    for (const [k, n] of Object.entries(frames)) out[k] = Math.round(n / N);
    for (const [k, n] of Object.entries(ticks)) out[k in frames ? k + ' /tick' : k] = Math.round(n / N);
    return out;
  }
}
