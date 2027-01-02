/**
 * Deals lands nobody has walked, for the scenarios `land` and `wide` (packages/client/src/lands.ts): each a road through generated land, or a
 * wide piece of it with several roads (its id begins with landb1), from a seed that was never used before. .github/workflows/lands.yml runs it every few hours, and a publish takes the newest ones along. They are
 * not in git, but for those in kept-lands/: packages/client/public/lands/<id>.json has the sim's room and the drawn scene, index.json their ids.
 *   npm run deal:lands -- [--count 36] [--wide 0] [--minutes 12] [--jobs 4] [--keep] [--ids a,b]     # --keep adds to those already there; --ids: these instead of fresh ones (`<id>:<story>` for one with that story, or that trouble if it is wide)
 *   npm run fetch:lands      # the public game's lands instead: seconds, no Python, and a copy of the game at the same commit then has the same ones
 *   npm run deal:lands -- --count 0 --wide 4 --story lamps    # wide lands that tell one story (a trouble of tools/wilds/land-story.mjs): .github/workflows/lands.yml deals some of each finished one (packages/client/src/land-stories.json)
 *   npm run deal:lands -- --check    # tries those that lie there by today's rules and takes away what no longer passes, then lists them anew: 3 min for the public game's 52
 *   npm run deal:lands -- --index    # only lists anew what lies there, after several batches were put together
 * Of the seeds about a third give a road at all (tools/wilds/route.mjs). Of those, a land is thrown away if something on it can't be
 * walked up to, or two test wizards don't get to its end. Needs Python with the kit's packages (tools/kit/compile.py).
 * A wide land (tools/wilds/region-scene.mjs) takes about 80 s. Its seed is picked first, since only about one land in four has a good piece (GOOD), and
 * instead of test wizards, who can't choose between roads, a flood fill says that everybody and everything on it can be walked up to.
 * On the long furrow's land one of them also takes the bell and leads the ox home (test/furrow-walk.ts).
 * On the oath's land and the supper bell's two play the story to its end (test/oath-land-walk.ts, bell-land-walk.ts).
 * Any land is also thrown away if a player would walk into a wall there is nothing to see of (land-looks.mjs).
 * why: code/2026-12-26-lands-dealt-at-publish, code/2026-12-30-lands-dealt-on-a-schedule, design/2026-12-29-stories-are-easy-to-find
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pieces } from '../../tools/wilds/region.mjs';
import { TROUBLES, dealTroubles } from '../../tools/wilds/land-story.mjs';
import { landOf } from '../../tools/wilds/lands.mjs';
import { STORIES } from '../../tools/wilds/roads.mjs';
import { Terrain, land } from '../../tools/wilds/route.mjs';
import { pack, settle } from '../../tools/wilds/settle.mjs';
import { lookFaults } from './land-looks.mjs';
import { stopFaults } from './land-stops.mjs';
import { sceneRoom } from '../packages/content/src/scene-room.mjs';

const GAME = join(dirname(fileURLToPath(import.meta.url)), '..'), REPO = join(GAME, '..'), OUT = join(GAME, 'packages/client/public/lands');
const arg = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : or; };
/** s a pair of test wizards gets for a road: over twice what they take on the prepared ones. */
const WALK = 1000;
/** Falls of the two together that make a road too hard. */
const FALLS = 30;
/** ms after which a step of a deal is taken to hang. With four dealers on four cores a wide land compiles for 3 min, and for 6 where others are at work on the machine: good lands were cut off there. */
const HANGS = 600_000;
/** ms a seed may go on after the deal's minutes are up: a job of lands.yml has 25 min in all. */
const OVERTIME = 360_000;
/** ms a land that was dealt earlier may take to be tried again. */
const CHECK_HANGS = 180_000;
/** What a wide land's piece must score (region.mjs pieces): two villages on two circles of roads do. */
const GOOD = 170;
const isWide = (id) => id.startsWith('landb1');
/** The trouble a wide land's seed is dealt first (region-scene.mjs goes to its next one if the ground has no room for it). */
const dealtFirst = (id) => dealTroubles(Terrain.mulberry(Terrain.hashSeed(`${id}/story`)), landOf(id)?.name)[0].name;
/** An id no land had: a road's, or a wide land's with a good piece in it, that would tell `told` if that is given. */
function freshId(wide, told) {
  for (;;) {
    const id = `land${wide ? 'b1' : ''}${randomBytes(wide ? 3 : 4).toString('hex')}`;
    if (told && dealtFirst(id) !== told) continue;
    if (wide ? (pieces(land(id))[0]?.score ?? 0) > GOOD : !isWide(id)) return id;
  }
}
/** A program's end: its exit code and the last lines it wrote. */
const run = (cmd, args, cwd) => new Promise((done) => {
  let said = '';
  const p = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], timeout: HANGS });
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said = (said + d).slice(-4000); });
  p.on('error', (e) => done({ ok: false, said: String(e) })); p.on('close', (code) => done({ ok: code === 0, said: p.killed ? `not done in ${HANGS / 1000} s` : said }));
});
const python = process.platform === 'win32' ? 'python' : 'python3';

/** One land from its seed: what it is about, or why it was thrown away. `step`: called as each step of it begins. `sim` has the game's own rules (worker), and `sim.ground` a room's walls as they stop whoever wades. */
async function deal(id, story, told, sim, step) {
  const files = { scene: join(REPO, `tools/kit/scenes/${id}.scene.json`), kit: join(GAME, `packages/client/src/world/kit-${id}.json`), room: join(GAME, `content/generated/rooms/${id}.room.json`), stones: join(GAME, `content/generated/layouts/${id}-stones.json`) };
  try {
    const laid = await run(process.execPath, isWide(id) ? ['tools/wilds/region-scene.mjs', id, ...(story ? [id, story] : [])] : ['tools/wilds/trip-scene.mjs', id, ...(story ? [id, story] : [])], REPO);
    if (!laid.ok) return { no: /Error: (.*)/.exec(laid.said)?.[1] ?? 'no scene' };
    if (told && JSON.parse(readFileSync(files.scene, 'utf8')).story.name !== told) return { no: `no room for the story ${told}` };
    step();
    const made = await run(python, ['tools/kit/compile.py', id, '--room'], REPO);
    if (!made.ok) return { no: `compile: ${made.said.trim().split('\n').pop()}` };
    step();
    const { room, errors } = sceneRoom({ file: files.room, doc: JSON.parse(readFileSync(files.room, 'utf8')) });
    if (errors.length) return { no: errors[0] };
    const tried = sim(room, step);
    if (tried.no) return tried;
    step();
    const kit = JSON.parse(readFileSync(files.kit, 'utf8')), odd = [...lookFaults({ room, kit }), ...(isWide(id) ? stopFaults({ room, kit }, sim.ground(room)) : [])][0];
    if (odd) return { no: odd };
    const laidStones = existsSync(files.stones) ? JSON.parse(readFileSync(files.stones, 'utf8')) : null;
    // (years of weather on it: 15 s, a wide one 40. A land plays without)
    try { writeFileSync(join(OUT, `${id}.bin`), pack(settle(kit, id))); } catch (e) { console.error(`  ${id}: no weather: ${e.message}`); }
    writeFileSync(join(OUT, `${id}.json`), JSON.stringify({ room, kit, ...(laidStones ? { stones: { mats: laidStones.mats, stones: laidStones.stones } } : {}) }));
    return tried;
  } finally { for (const f of Object.values(files)) rmSync(f, { force: true }); }
}

/** A child of the dealer: deals each seed it is sent, and says how it went. */
async function worker() {
  const { createServer } = await import('vite');
  const server = await createServer({ root: GAME, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  const { registerRoom } = await server.ssrLoadModule('/packages/sim/src/world.ts'), { landFaults, roadFaults } = await server.ssrLoadModule('/packages/sim/test/road-check.ts'), { room: world, walk } = await server.ssrLoadModule('/packages/sim/test/trip-walk.ts');
  const { createTerrain } = await server.ssrLoadModule('/packages/sim/src/terrain.ts');
  const { inBell, inOath, isFurrowLand, stopsNow } = await server.ssrLoadModule('/packages/sim/src/index.ts'), { bringHome } = await server.ssrLoadModule('/packages/sim/test/furrow-walk.ts'), { playOath } = await server.ssrLoadModule('/packages/sim/test/oath-land-walk.ts'), { playBell } = await server.ssrLoadModule('/packages/sim/test/bell-land-walk.ts');
  // (`named`: a land somebody asked for by its id is played by one wizard alone as well, and all of it: a few minutes each)
  const sim = (def, step, named, played = false) => {
    registerRoom(def.id, def);
    const stops = () => stopsNow(world(1, undefined, 3, def.id)).map((s) => s.id);
    if (isWide(def.id)) { const no = landFaults(world(1, undefined, 3, def.id))[0]; if (no) return { no }; const oath = inOath(world(1, undefined, 3, def.id));
      if ((oath || inBell(world(1, undefined, 3, def.id))) && played) return {}; // (its story takes test wizards minutes, and they had it to its end when the land was dealt)
      if (oath) { const walks = []; for (const n of named ? [1, 2] : [2]) { step(); const r = playOath(def.id, n, named ? {} : { skip: ['crossfire', 'hold', 'apiary'] }); if (!r.ended) return { no: `${n} on the land of the oath: ${r.why}` }; const lost = r.places.filter((p) => !p.won).map((p) => p.id); if (lost.length) return { no: `${n} on the land of the oath never won ${lost.join(', ')}` }; walks.push({ n, ...r }); } return { stops: stops(), oath: walks }; }
      if (inBell(world(1, undefined, 3, def.id))) { const walks = []; for (const n of named ? [1, 2] : [2]) { step(); const r = playBell(def.id, n); if (!r.ended) return { no: `${n} on the land of the supper bell: ${r.why}` }; walks.push({ n, ...r }); } return { stops: stops(), oath: walks }; }
      if (!isFurrowLand(world(1, undefined, 3, def.id))) return { stops: stops() }; const r = bringHome(def.id); return r.home ? { stops: stops(), led: r } : { no: `the ox isn't brought home: ${r.why}` }; }
    const faults = roadFaults(world(1, undefined, 3, def.id));
    if (faults.length) return { no: faults[0] };
    const r = walk(2, undefined, WALK, 3, undefined, def.id);
    if (!r.there) return { no: `test wizards stuck at ${r.at} after ${Object.keys(r.over).join(', ')}` };
    if (r.falls > FALLS) return { no: `test wizards fell ${r.falls} times` };
    return { stops: stops(), secs: r.secs, falls: r.falls };
  };
  process.on('message', async (ask) => {
    if (!ask) { await server.close(); process.exit(0); }
    const { id = ask.check, story, told, named } = ask, step = () => process.send({ step: id });
    if (ask.check) { let tried; try { tried = sim(JSON.parse(readFileSync(join(OUT, `${id}.json`), 'utf8')).room, () => {}, false, true); } catch (e) { tried = { no: String(e.message ?? e) }; } return process.send({ id, no: tried.no }); }
    process.send({ id, story, ...(await deal(id, story, told, Object.assign((def, on) => sim(def, on, named), { ground: (def) => createTerrain(def, true) }), step).catch((e) => ({ no: String(e.message ?? e) }))) });
  });
  process.send({ ready: true });
}

/** Writes index.json: the lands that lie there, which of them tell a story (the marker `tale-<trouble>`, region-scene.mjs), which way one walks into each wide one (radians), and when the newest was dealt (a dev server leaves an old list alone: lands.ts isCurrent). */
function list() {
  const lands = readdirSync(OUT).filter((f) => /^land[0-9a-f]{8}\.json$/.test(f)).map((f) => f.slice(0, -5)).sort(), stories = {}, ways = {};
  for (const id of lands.filter(isWide)) { const { room } = JSON.parse(readFileSync(join(OUT, `${id}.json`), 'utf8')), tale = room.markers.find((m) => m.id.startsWith('tale-')), [a, , b] = room.starts; if (a && b) ways[id] = +Math.atan2(b[1] - a[1], b[0] - a[0]).toFixed(2); if (tale) stories[id] = tale.id.slice(5); }
  writeFileSync(join(OUT, 'index.json'), JSON.stringify({ lands, stories, ways, at: Math.round(Math.max(0, ...lands.map((id) => statSync(join(OUT, `${id}.json`)).mtimeMs))) }));
  return lands;
}

async function main() {
  const told = arg('story');
  if (told && !TROUBLES[told]) throw new Error(`no story ${told}: ${Object.keys(TROUBLES).join(', ')}`);
  const count = Number(arg('count', 36)), wide = Number(arg('wide', 0)), jobs = Number(arg('jobs', 4)), until = Date.now() + Number(arg('minutes', 12)) * 60_000;
  if (!process.argv.includes('--keep')) rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const { fork } = await import('node:child_process');
  let good = 0, broad = 0, asked = 0, out = 0;
  const ids = arg('ids', '').split(',').filter(Boolean), named = ids.length > 0;
  /** Good lands of each story. Some stories suit fewer seeds than others: the one with the fewest is asked for next, so that the batch has all of them, but a story that keeps failing doesn't eat the time. */
  const had = Object.fromEntries(Object.keys(STORIES).map((s) => [s, 0])), tries = { ...had };
  /** Is another wide land wanted? For a story every dealer keeps at it until there are enough, since most seeds have no room for one. */
  const wants = () => broad + (told ? 0 : asked) < wide;
  // (the wide ones first, one more asked for each thrown away; they don't count among the roads)
  const next = () => { if (named) { const [id, story] = ids.shift().split(':'); return { id, story, named }; } if (wants()) { asked++; return { id: freshId(true, told), told }; } const story = Object.keys(had).sort((a, b) => had[a] + tries[a] / 15 - had[b] - tries[b] / 15)[0]; tries[story]++; return { id: freshId(false), story }; };
  const more = () => (good < count || wants()) && Date.now() < until && (!named || ids.length > 0);
  const work = () => new Promise((done) => {
    let late, at = '', met = false, wideOne = false; // (a wide land this one is at work on: given back if it hangs or dies)
    /** Another step of its seed begins: it has HANGS for that, or what is left of the deal. */
    const step = () => { clearTimeout(late); late = setTimeout(() => { out++; console.log(`  ${at || 'a seed'} hangs, or the time is up: left there`); w.kill(); }, Math.min(HANGS, until + OVERTIME - Date.now())); };
    const w = fork(fileURLToPath(import.meta.url), ['--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    w.on('exit', () => { clearTimeout(late); if (wideOne) asked--; done(met); });
    w.on('message', (m) => {
      if (w.killed) return;
      if (m.step) return step();
      met = true;
      const big = m.id && isWide(m.id);
      if (wideOne) { asked--; wideOne = false; }
      if (m.id && m.no) { out++; console.log(`  ${m.id}  thrown away: ${m.no}`); }
      if (big && !m.no && told && broad >= wide) for (const ext of ['json', 'bin']) rmSync(join(OUT, `${m.id}.${ext}`), { force: true }); // (one more than was asked for)
      else if (big && !m.no) { broad++; console.log(`    ${m.id}  wide: ${m.stops.join(', ')}${m.led ? `; the ox home in ${m.led.secs} s, ${m.led.shoves} times stuck` : ''}${(m.oath ?? []).map((r) => `; the story by ${r.n}: ${Math.round(r.secs / 60)} min, ${r.falls} falls${r.knights === undefined ? '' : `, ${r.knights} knights, ${r.saved} doors kept`}`).join('')}`); }
      else if (m.id && !m.no) { good++; if (m.story) had[m.story]++; console.log(`${String(good).padStart(3)} ${m.id}  ${m.story ?? ''}: ${m.stops.join(', ')}: ${m.secs} s, ${m.falls} falls`); }
      const then = more() ? next() : null;
      wideOne = !named && !!then && isWide(then.id);
      at = then?.id ?? ''; step();
      w.send(then);
    });
  });
  await Promise.all(Array.from({ length: jobs }, async () => { do if (!await work()) return console.log('  a dealer could not start'); while (more()); }));
  const lands = list();
  console.log(`${lands.length} lands, ${out} seeds thrown away`);
  if (!lands.length) process.exitCode = 1;
}

/** Has today's rules try the lands that lie there, as they were tried when they were dealt, and takes away those that no longer pass: they may be hours older than the sim. */
async function recheck() {
  const { fork } = await import('node:child_process'), ids = list().sort((a, b) => Number(isWide(b)) - Number(isWide(a))), many = ids.length;
  // (at once, not at the end: the publish stops a check that takes too long, and what it found by then counts)
  const drop = (id, no) => { console.log(`  ${id}  taken away: ${no}`); for (const ext of ['json', 'bin']) rmSync(join(OUT, `${id}.${ext}`), { force: true }); list(); };
  /** One checker, until there are no lands left or it dies. Did it start at all? */
  const work = () => new Promise((done) => {
    let id = '', met = false;
    const w = fork(fileURLToPath(import.meta.url), ['--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    let late = setTimeout(() => w.kill(), CHECK_HANGS);
    w.on('exit', () => { clearTimeout(late); if (id) drop(id, 'its check died or hung'); done(met); });
    w.on('message', (m) => { if (w.killed) return; met = true; clearTimeout(late); if (m.no) drop(m.id, m.no); id = ids.shift() ?? ''; if (id) late = setTimeout(() => w.kill(), CHECK_HANGS); w.send(id ? { check: id } : null); });
  });
  await Promise.all(Array.from({ length: Math.min(many, Number(arg('jobs', 4))) }, async () => { while (ids.length) if (!await work()) return console.log('  a checker could not start'); }));
  if (ids.length) { console.log(`${ids.length} lands not checked`); process.exitCode = 1; }
  console.log(`${list().length} of ${many} lands left`);
}

/** The lands of the public game, in place of those here. */
async function fetchPublished() {
  const at = arg('from', 'https://magnevan.github.io/wizard-sim/lands/');
  const get = async (file) => { const r = await fetch(at + file); if (!r.ok) throw new Error(`${at}${file}: ${r.status}`); return r.text(); };
  const index = await get('index.json'), { lands } = JSON.parse(index), files = [];
  for (const id of lands) files.push([`${id}.json`, await get(`${id}.json`)]);
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
  // (fetched now, so they count as new here however old the publish is)
  for (const [name, text] of [...files, ['index.json', JSON.stringify({ ...JSON.parse(index), at: Date.now() })]]) writeFileSync(join(OUT, name), text);
  // (a game published before lands settled has none of these)
  for (const id of lands) try { const r = await fetch(`${at}${id}.bin`, { signal: AbortSignal.timeout(30000) }); if (r.ok) writeFileSync(join(OUT, `${id}.bin`), Buffer.from(await r.arrayBuffer())); } catch (e) { console.error(`  ${id}: no weather: ${e.message}`); }
  console.log(`${lands.length} lands from ${at}`);
}

await (process.argv.includes('--worker') ? worker() : process.argv.includes('--fetch') ? fetchPublished() : process.argv.includes('--check') ? recheck() : process.argv.includes('--index') ? console.log(`${list().length} lands`) : main());
