#!/usr/bin/env node
/**
 * Looks at how a model moves: measures it, and draws two pictures of each move that show motion to someone who can only
 * see stills. README.md says how to use them.
 *
 *   node tools/motion-check/check.mjs <model.glb | slug> [clip ...] [--out dir] [--hit s] [--kind blow|push|throw|shot|act]
 *                                     [--props regex] [--numbers] [--json]
 *   node tools/motion-check/check.mjs --all     every model in the game, measured only; fails on what known.json doesn't list
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isFall, isLoop, measure } from './measure.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = join(HERE, '../..'), MODELS = join(REPO, 'game/content/assets/models');
/** Models that aren't on Meshy's skeleton of a person, which every measure here goes by (hands, head, hips): `--all` names them, and their moves are judged by eye. */
const UNMEASURED = { wizard: 'a kit of bodies and staffs, posed by the game', boar: 'four legs', pike: 'no legs at all' };
const KINDS = ['blow', 'push', 'throw', 'shot', 'act'];
const TYPES = { js: 'text/javascript', html: 'text/html' };

/** One browser with the page in it; look(file, opts) gives a model's moves, measured, with pictures if asked. */
export async function openChecker() {
  const { launchChrome } = await import('../../game/scripts/serve.mjs'), files = new Map();
  const server = createServer((q, a) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    const f = u.startsWith('/three/') ? join(REPO, 'game/node_modules/three', u.slice(7)) : u.startsWith('/tool/') ? join(HERE, u.slice(6)) : files.get(u);
    try { const d = readFileSync(f); a.setHeader('content-type', TYPES[f.split('.').pop()] ?? 'application/octet-stream'); a.end(d); } catch { a.statusCode = 404; a.end(); }
  }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const browser = await launchChrome({ headless: true, protocolTimeout: 300000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let n = 0;
  const look = async (file, { clips = null, props = null, pictures = true, about = {}, title = basename(file, '.glb'), fault = null, track = false } = {}) => {
    const page = await browser.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
    const url = `/m/${n++}`; files.set(url, resolve(file));
    try {
      await page.goto(`http://localhost:${server.address().port}/tool/page.html`); await page.waitForFunction('window.ready');
      const info = await page.evaluate((u, p) => window.load(u, p), url, props), out = [], names = info.clips.map((x) => x.name), wrong = (clips ?? []).filter((c) => !names.includes(c));
      if (wrong.length || !names.length) throw new Error(`${file} has no ${names.length ? `clip ${wrong.join(', ')}; it has ${names.join(', ')}` : 'clips'}.`);
      if (fault) { await page.addScriptTag({ url: '/tool/faults.js', type: 'module' }); await page.waitForFunction('window.plant'); await page.evaluate((k, f) => { window.plant(k, f); }, clips[0], fault); for (const x of info.clips) x.duration = await page.evaluate((k) => window.motion.clips.find((y) => y.name === k).duration, x.name); }
      for (const c of info.clips.filter((x) => clips ? clips.includes(x.name) : true)) {
        const tr = await page.evaluate((k) => window.track(k, 60), c.name), a = about[c.name] ?? {}; if (a.hit > c.duration) throw new Error(`${c.name} is ${c.duration.toFixed(2)} s long: it can't hit at ${a.hit} s.`);
        const m = measure(tr, a), pics = {};
        if (pictures) {
          const key = m.hit ?? fastest(tr, m.striker), rows = rowsFor(tr, key, m.hit != null), head = `${a.title ?? title}: ${c.name}, ${c.duration.toFixed(2)} s`;
          pics.strip = await page.evaluate((k, r, t) => window.strip(k, r, 196, t), c.name, rows, head);
          await page.evaluate((t) => { window.tr = t; }, tr);
          pics.paths = await page.evaluate((k, o) => window.paths(k, window.tr, o), c.name, { hit: m.hit, striker: m.striker?.tool ? m.striker.name : null, side: 'side', title: head });
        }
        out.push({ clip: c.name, duration: c.duration, ...m, ...pics, ...(track && { tr }) });
      }
      if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`);
      return { file, height: info.height, props: info.props, moves: out };
    } finally { await page.close(); }
  };
  return { look, close: async () => { await browser.close(); server.close(); } };
}

/** The moment the hands or a tool move fastest: where to look closely when nothing is hit. */
function fastest(tr, s) {
  const p = s?.tool ? tr.props.find((x) => x.name === s.name).tip : tr.joints[s?.name ?? 'RightHand'] ?? tr.joints.Head ?? tr.joints.Hips ?? []; let k = 1, top = 0;
  for (let i = 1; i < p.length; i++) { const v = Math.hypot(...p[i].map((a, d) => a - p[i - 1][d])); if (v > top) { top = v; k = i; } }
  return k / tr.fps;
}
/** Whole move twice, the second row half a step later; then the key moment frame by frame, and close on head and hands. */
function rowsFor(tr, key, isHit) {
  const D = tr.duration, N = 8, step = D / N, even = (off) => Array.from({ length: N }, (_, i) => (i + off) * step);
  const start = Math.max(0, Math.min(key - 4 / 24, D - 7 / 24)), fine = Array.from({ length: N }, (_, i) => Math.min(D, start + i / 24)), hit = isHit ? key : null;
  if (isHit) { let b = 0; fine.forEach((t, i) => { if (Math.abs(t - key) < Math.abs(fine[b] - key)) b = i; }); fine[b] = key; }
  const what = isHit ? 'the hit' : 'its fastest';
  return [{ label: 'all, side', view: 'side', times: even(0) }, { label: "all, game's angle", view: 'game', times: even(0.5) },
    { label: `${what}, side`, view: 'side', times: fine, hit }, { label: `${what}, front`, view: 'front', times: fine, hit },
    { label: 'close, front', view: 'front', times: even(0.25), close: true }];
}

/** What the repo knows about a model's moves: its attacks' kinds (moves.json) and hits (the .json beside the model). */
export function aboutModel(slug, file = join(MODELS, `${slug}.glb`)) {
  const all = JSON.parse(readFileSync(join(HERE, 'moves.json'), 'utf8')), j = file.replace(/\.glb$/, '.json'), about = structuredClone(all[slug] ?? {});
  if (existsSync(j)) for (const a of JSON.parse(readFileSync(j, 'utf8')).attacks ?? []) { const m = about[a.clip] ??= {}; m.hit ??= a.hit; m.kind ??= 'blow'; }
  return about;
}

/** Every model in the game against known.json: what is new, and what known.json lists though nothing flags it any more. */
async function checkAll(checker) {
  const known = JSON.parse(readFileSync(join(HERE, 'known.json'), 'utf8')), fresh = [], met = new Set(); let moves = 0;
  const queue = readdirSync(MODELS).filter((f) => f.endsWith('.glb') && !UNMEASURED[f.slice(0, -4)]).map((f) => f.slice(0, -4));
  await Promise.all([1, 2, 3].map(async () => {
    while (queue.length) {
      const slug = queue.shift(), r = await checker.look(join(MODELS, `${slug}.glb`), { pictures: false, about: aboutModel(slug) }); moves += r.moves.length;
      for (const m of r.moves) for (const f of m.flags) { const key = `${slug}/${m.clip}/${f.id}`; if (known[key] && f.value <= known[key].worst * 1.15) met.add(key); else { if (known[key]) met.add(key); fresh.push(`${key}: ${f.text}${known[key] ? ' (worse than known.json allows)' : ` (value ${f.value.toFixed(2)})`}`); } }
    }
  }));
  return { moves, fresh: fresh.sort(), gone: Object.keys(known).filter((k) => !met.has(k)), known: met.size };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), take = (k) => { const i = args.indexOf(`--${k}`); if (i < 0) return null; const v = args.splice(i, 2)[1]; if (v === undefined || v.startsWith('--')) { console.error(`--${k} needs a value.`); process.exit(2); } return v; }, has = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 && !!args.splice(i, 1); };
  const out = take('out') ?? '/tmp/motion', hit = take('hit'), kind = take('kind'), props = take('props'), numbers = has('numbers'), json = has('json'), all = has('all'), [model, ...clips] = args;
  if (all) {
    const checker = await openChecker();
    try {
      const r = await checkAll(checker);
      for (const [m, why] of Object.entries(UNMEASURED)) console.log(`NOT MEASURED ${m}: ${why}.`);
      for (const f of r.fresh) console.log(`NEW ${f}`);
      for (const k of r.gone) console.log(`GONE ${k}: nothing flags it now; take it out of known.json.`);
      console.log(`${r.moves} moves measured, ${r.known} known findings, ${r.fresh.length} new, ${r.gone.length} gone.`);
      if (r.fresh.length) console.log('Look at each new one (check.mjs <model> <clip>) and fix it, or list it in known.json with its value as `worst` and the reason it is fine.');
      process.exitCode = r.fresh.length || r.gone.length ? 1 : 0;
    } finally { await checker.close(); }
    process.exit();
  }
  const stop = (why) => { console.error(why); process.exit(2); }, odd = args.find((a) => a.startsWith('-'));
  if (odd) stop(`Unknown option ${odd}.`);
  if (kind != null && !KINDS.includes(kind)) stop(`--kind is one of ${KINDS.join(', ')}.`);
  if (hit != null && !(Number(hit) >= 0)) stop('--hit is a time in seconds.');
  if ((hit != null || kind != null) && !clips.length) stop('--hit and --kind need the clip they are about.');
  if (!model) { console.error('usage: check.mjs <model.glb | slug> [clip ...] [--out dir] [--hit s] [--kind blow|push|throw|shot|act] [--props regex] [--numbers] [--json], or check.mjs --all'); process.exit(2); }
  const file = existsSync(model) ? model : join(MODELS, `${model}.glb`), slug = basename(file, '.glb'), about = aboutModel(slug, file);
  if (!existsSync(file)) stop(`No model ${model}: not a file, and not in ${MODELS}.`);
  if (hit || kind) for (const c of clips) about[c] = { ...about[c], ...(hit && { hit: Number(hit) }), ...((kind || !about[c]?.kind) && { kind: kind ?? 'blow' }) };
  const checker = await openChecker();
  try {
    const r = await checker.look(file, { clips: clips.length ? clips : null, props, pictures: !numbers, about });
    if (!numbers) mkdirSync(out, { recursive: true });
    for (const m of r.moves) for (const k of ['strip', 'paths']) if (m[k]) { const f = join(out, `${slug}-${m.clip.replace(/\W+/g, '-')}-${k}.jpg`); writeFileSync(f, Buffer.from(m[k].split(',')[1], 'base64')); m[k] = f; }
    if (json) console.log(JSON.stringify(r, null, 1));
    else for (const m of r.moves) { console.log(`\n${slug} / ${m.clip} (${m.duration.toFixed(2)} s)${m.strip ? `  ${m.strip}  ${m.paths}` : ''}`); if (about[m.clip]?.means) console.log(`  Meant: ${about[m.clip].means}`); for (const f of m.flags) console.log(`  FLAG ${f.id}: ${f.text}`); if (!isFall(m.clip)) for (const f of m.facts) console.log(`  ${f}`); }
    process.exitCode = r.moves.some((m) => m.flags.length) ? 1 : 0;
  } catch (e) { console.error(e.message); process.exitCode = 2; } finally { await checker.close(); }
}
