// Recordings to share: fights played again in the game's own rules, characters and spell effects, on a small page of its own that
// opens on a phone. Builds the page (recording.html), plays each recording once in headless Chrome to see which files it asks for,
// and writes a folder with those files only, ready to publish as an artifact. The folder carries its own build of the rules, so a
// recording stays right when they change later.
// Usage: npm run recording -- <file>[=title] ... [--title "page title"] [--out shots/recording] [--no-build] [--shots 5,20]
//   <file>: { v: 1, legs: [leg], began } (a leg of match-log.ts), or a report from the game (.json or .json.gz; its longest leg, or --leg n)
//   --shots: also saves a picture of the first recording at these seconds, at a phone's size
// A fight must have been played on this checkout's rules: the script says so when the hashes part. Older ones: check that commit out.
// why: code/2026-12-30-recordings-are-replays
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { CLIENT, launchChrome } from './serve.mjs';

const GAME = join(dirname(fileURLToPath(import.meta.url)), '..'), DIST = join(CLIENT, 'dist-recording');
const args = process.argv.slice(2), flags = {}, files = [];
for (let i = 0; i < args.length; i++) { if (args[i] === '--no-build') flags.noBuild = true; else if (args[i].startsWith('--')) flags[args[i].slice(2)] = args[++i]; else files.push(args[i]); }
if (!files.length) { console.error('npm run recording -- <file>[=title] ... [--title t] [--out dir] [--no-build] [--shots 5,20]'); process.exit(1); }
const out = resolve(flags.out ?? join(GAME, 'shots/recording')), title = flags.title ?? 'Wizard Sim recording';
if (existsSync(out) && !existsSync(join(out, 'recordings/index.json'))) throw new Error(`${out} is there already and isn't a recording: name another folder`);

const recordings = files.map((f, n) => {
  const cut = f.indexOf('='), path = cut < 0 ? f : f.slice(0, cut), raw = readFileSync(path), j = JSON.parse(raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw);
  const legs = j.legs ?? j.log?.legs;
  if (!legs?.length) throw new Error(`${path}: no match in it`);
  const leg = flags.leg !== undefined ? legs[Number(flags.leg)] : legs.reduce((a, b) => (b.ticks > a.ticks ? b : a)), name = basename(path).replace(/\.json(\.gz)?$/, '');
  // (the frame times and notes of a report aren't shown, so they aren't sent)
  return { file: `${n + 1}.json`, title: cut < 0 ? name : f.slice(cut + 1), json: JSON.stringify({ v: 1, legs: [{ ...leg, notes: [], times: [] }], began: j.began }) };
});

if (!flags.noBuild) {
  const r = spawnSync(process.execPath, [join(GAME, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error'], { cwd: CLIENT, stdio: 'inherit', env: { ...process.env, WIZARD_PAGE: 'recording' } });
  if (r.status) process.exit(r.status);
}

const sounds = new Set();
const index = (used, which = recordings) => JSON.stringify({ list: which.map(({ file, title: t, moments }) => ({ file, title: t, moments })), used, sounds: [...sounds] });
const page = readFileSync(join(DIST, 'recording.html'), 'utf8').replace(/<title>.*?<\/title>/, () => `<title>${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>`);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
/** A clear picture of one pixel, in place of each that the page loads but never draws with. */
const BLANK = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const TEXT = new Set(['.html', '.js', '.css', '.json', '.wasm']);
let bad = false;

/** Open the page over `root` and `extra`, show each recording in `which` and hand it to `each`. Returns the paths it asked for. */
async function visit(browser, root, extra, before, each, which = recordings) {
  const asked = new Set(), missing = new Set();
  const server = createServer((q, r) => {
    const path = decodeURIComponent(new URL(q.url, 'http://x').pathname.slice(1)) || 'index.html', f = join(root, path);
    const body = extra.get(path) ?? (f.startsWith(root) && existsSync(f) && statSync(f).isFile() ? readFileSync(f) : null);
    if (body === null) { if (path !== 'favicon.ico') missing.add(path); r.statusCode = 404; r.end(); return; }
    asked.add(path); r.setHeader('content-type', TYPES[extname(path)] ?? 'application/octet-stream'); r.end(body);
  });
  await new Promise((ok) => server.listen(0, ok));
  const p = await browser.newPage();
  try {
    p.on('pageerror', (e) => { bad = true; console.error('page error:', e.message); });
    p.on('console', (m) => { if (m.type() === 'error' && !m.location().url?.endsWith('favicon.ico')) { bad = true; console.error('console:', m.text()); } });
    await before(p);
    await p.goto(`http://localhost:${server.address().port}/`);
    for (const [i, r] of which.entries()) {
      if (i) await p.select('#pick', r.file);
      await p.waitForFunction(() => document.getElementById('told').textContent.includes("couldn't") || (document.getElementById('wait').hidden && window.recording?.tape), { timeout: 240000, polling: 200 });
      const failed = await p.evaluate(() => { const w = document.getElementById('wait'); if (!w.hidden) return document.getElementById('told').textContent; window.recording.setPlaying(false); return null; });
      if (failed) throw new Error(`${r.title}: ${failed}`);
      await each(p, r, i);
    }
    await p.waitForNetworkIdle({ idleTime: 500 });
  } finally { await p.close().catch(() => {}); server.close(); }
  if (missing.size) { bad = true; console.error('asked for and not there:', [...missing].join(', ')); }
  return asked;
}

/** In the page: the whole recording at the size of a stamp, drawn every `every` ticks as it plays. */
const playSmall = async (every) => {
  const { recording: x } = window, { stage, tape } = x, r = stage.renderer, used = new Set(), had = r.info.programs.length, late = [], t0 = performance.now(), ears = x.listener();
  stage.small(); x.go(x.from);
  for (let n = 0; !tape.over; n++) {
    stage.beforeStep(tape.world); tape.step(); stage.afterStep(tape.world); ears.step(tape.world);
    if (n % every) continue;
    const n0 = r.info.programs.length;
    stage.draw(tape.world, 0, every / 60, tape.next);
    if (n && r.info.programs.length > n0) late.push(tape.tick);
    if (n % (every * 8) === 0) { stage.usedNow(used); await new Promise((ok) => setTimeout(ok)); }
  }
  stage.usedNow(used);
  return { ms: performance.now() - t0, heard: ears.heard(), used: [...used], had, now: r.info.programs.length, late };
};

const chrome = (renderSlot = true) => launchChrome({ headless: true, renderSlot, protocolTimeout: 600000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const browsers = [await chrome()];
/** Each recording by itself, two at a time: without a graphics card a browser draws on one core. */
async function apart(job) {
  if (recordings.length > 1 && browsers.length < 2) browsers.push(await chrome(false));   // (in the first one's render slot: waiting for a second while holding one, two runs would wait on each other)
  const left = [...recordings];
  await Promise.all(browsers.map(async (b) => { for (let r; (r = left.shift());) await job(b, r); }));
}
try {
  // once to see what is drawn with: which files are asked for, which pictures reach the graphics card, which materials compile
  const used = new Set(), drawn = new Set(), pictures = new Set(), asked = new Set(), extra = new Map([['index.html', page], ...recordings.map((r) => [`recordings/${r.file}`, r.json])]);
  await apart(async (b, one) => {
    const got = await visit(b, DIST, new Map([...extra, ['recordings/index.json', index([], [one])]]), async (p) => {
      p.on('request', (q) => { if (q.resourceType() === 'image') pictures.add(decodeURIComponent(new URL(q.url()).pathname.slice(1))); });
      await p.setViewport({ width: 390, height: 760 });
      await p.evaluateOnNewDocument(() => {
        window.drawnWith = new Set();
        for (const f of ['texImage2D', 'texSubImage2D']) { const was = WebGL2RenderingContext.prototype[f]; WebGL2RenderingContext.prototype[f] = function (...a) { const im = a.at(-1); if (im instanceof HTMLImageElement) window.drawnWith.add(im.src); return was.apply(this, a); }; }
      });
    }, async (p, r) => {
      const at = await p.evaluate(() => { const { recording: x } = window; return { wrong: x.tape.wrong.length, compared: x.tape.compared }; });
      if (at.wrong) { bad = true; console.error(`${r.file}: ${at.wrong} of ${at.compared} hashes part, so it was played on other rules than this checkout's`); }
      const seen = await p.evaluate(playSmall, 6);
      console.log(`${r.title}: looked through in ${(seen.ms / 1000).toFixed(0)} s, ${seen.used.length} materials, ${seen.now} shaders`);
      for (const m of seen.used) used.add(m);
      for (const s of seen.heard) sounds.add(s);
      for (const u of await p.evaluate(() => [...window.drawnWith])) if (u.startsWith('http')) drawn.add(decodeURIComponent(new URL(u).pathname.slice(1)));
    }, [one]);
    for (const path of got) asked.add(path);
  });

  extra.set('recordings/index.json', index([...used]));
  rmSync(out, { recursive: true, force: true });
  // (the pictures of the HUD, hud/, are the page's own and stay files; so does code)
  const pack = {}, whole = new Map();
  let blank = 0;
  for (const path of asked) {
    if (path.startsWith('audio/')) continue;   // (packed below)
    const body = extra.get(path) ?? readFileSync(join(DIST, path));
    if (!path.startsWith('assets/') || /\.(js|css|json)$/.test(path)) { whole.set(path, body); continue; }
    const idle = pictures.has(path) && !drawn.has(path);
    if (idle) blank++;
    pack[path] = (idle ? BLANK : body).toString('base64');
  }
  // (as FLAC: a phone that can't read Ogg Vorbis reads that, and it adds no silence as MP3 does)
  for (const id of sounds) {
    const from = join(CLIENT, `public/audio/${id}.ogg`);
    if (!existsSync(from)) continue;   // (one made in code)
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', from, '-ar', '32000', '-sample_fmt', 's16', '-f', 'flac', '-'], { maxBuffer: 1 << 26 });
    if (r.status) throw new Error(`${from}: ${r.stderr ?? r.error}`);
    pack[`audio/${id}.ogg`] = r.stdout.toString('base64');
  }
  const packed = JSON.stringify(pack);
  whole.set('pack.json', packed);
  whole.set('index.html', page.replace('<html ', `<html data-pack="${packed.length}" `));
  let sent = 0;
  for (const [path, body] of whole) {
    const to = join(out, path);
    mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, body);
    sent += TEXT.has(extname(path)) ? gzipSync(body, { level: 6 }).length : body.length;
  }

  // again as it will be sent, with those compiled first, to see what still makes a shader on the way
  await apart((b, one) => visit(b, out, new Map([['recordings/index.json', index([...used], [one])]]), (p) => p.setViewport({ width: 390, height: 760 }), async (p, r) => { r.moments = (await p.evaluate(playSmall, 12)).late; }, [one]));
  writeFileSync(join(out, 'recordings/index.json'), index([...used]));

  // and as somebody will see it
  await visit(browsers[0], out, new Map(), (p) => p.setViewport({ width: 390, height: 760, deviceScaleFactor: flags.shots ? 2 : 1, isMobile: true, hasTouch: true }), async (p, r, i) => {
    console.log(`${r.title}: ${await p.$eval('#about', (e) => e.textContent)}`);
    if (flags.shots && !i) for (const s of flags.shots.split(',')) {
      await p.evaluate((t) => { const { recording: x } = window; x.go(x.from + t * 60); return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); }, Number(s));
      mkdirSync(join(GAME, 'shots'), { recursive: true });
      await p.screenshot({ path: join(GAME, `shots/recording-${s}s.png`) });
    }
    const more = await p.evaluate(async (ticks) => {
      const { recording: x } = window, { info } = x.stage.renderer, had = info.programs.length;
      for (const t of ticks) { x.go(t); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); }
      return [had, info.programs.length - had];
    }, r.moments);
    console.log(`  ${more[0]} shaders before it plays, ${more[1]} more on the way`);
  });
  console.log(JSON.stringify([...whole.keys()].sort().map((as) => ({ as, path: join(out, as) }))));
  console.log(`${whole.size} files (${Object.keys(pack).length} models and pictures in pack.json, ${blank} of them left blank as never drawn), ${(sent / 1e6).toFixed(1)} MB to download -> ${out}`);
} finally { await Promise.all(browsers.map((b) => b.close())); }
if (bad) process.exitCode = 1;
