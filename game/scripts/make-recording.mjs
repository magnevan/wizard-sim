// Recordings to share: fights played again in the game's own rules, characters and spell effects, on a small page of its own that
// opens on a phone. Builds the page (recording.html), plays each recording once in headless Chrome to see which files it asks for,
// and writes a folder with those files only, ready to publish as an artifact. The folder carries its own build of the rules, so a
// recording stays right when they change later.
// Usage: npm run recording -- <file>[=title] ... [--title "page title"] [--out shots/recording] [--no-build] [--shots 5,20] [--lands dir] [--land] [--clip dir --topic t]
//   <file>: { v: 1, legs: [leg], began } (a leg of match-log.ts), or a report from the game (.json or .json.gz; its longest leg, or --leg n)
//   --shots: also saves a picture of the first recording at these seconds, at a phone's size
//   --lands <folder>: where the generated land a fight was on lies as <id>.json (and <id>.bin); packages/client/public/lands by default
//   --land: also packs the room the first fight was in, some 25 MB more, fetched only when "Landscape" is pressed
//   --clip (with --topic, what it is about, such as "Wizard AI"): also writes it, landscape and all, for scripts/clips.mjs to add to the clips page
// A fight must have been played on this checkout's rules: the script says so when the hashes part. Older ones: check that commit out.
// why: code/2026-12-30-recordings-are-replays
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { CLIENT, launchChrome } from './serve.mjs';

const GAME = join(dirname(fileURLToPath(import.meta.url)), '..'), DIST = join(CLIENT, 'dist-recording');
const args = process.argv.slice(2), flags = {}, files = [];
for (let i = 0; i < args.length; i++) { if (args[i] === '--no-build') flags.noBuild = true; else if (args[i] === '--land') flags.land = true; else if (args[i].startsWith('--')) flags[args[i].slice(2)] = args[++i]; else files.push(args[i]); }
if (!files.length) { console.error('npm run recording -- <file>[=title] ... [--title t] [--out dir] [--no-build] [--shots 5,20] [--lands dir] [--land] [--clip dir --topic t]'); process.exit(1); }
if (flags.clip && !flags.topic) throw new Error('a clip needs a --topic: the page groups them by it');
if (flags.clip && existsSync(flags.clip)) throw new Error(`${flags.clip} is there already: a clip goes in a folder of its own`);
const out = resolve(flags.out ?? join(GAME, 'shots/recording')), title = flags.title ?? 'Wizard Sim recording';
if (existsSync(out) && !existsSync(join(out, 'recordings/index.json'))) throw new Error(`${out} is there already and isn't a recording: name another folder`);

const recordings = files.map((f, n) => {
  const cut = f.indexOf('='), path = cut < 0 ? f : f.slice(0, cut), raw = readFileSync(path), j = JSON.parse(raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw);
  const legs = j.legs ?? j.log?.legs;
  if (!legs?.length) throw new Error(`${path}: no match in it`);
  const leg = flags.leg !== undefined ? legs[Number(flags.leg)] : legs.reduce((a, b) => (b.ticks > a.ticks ? b : a)), name = basename(path).replace(/\.json(\.gz)?$/, '');
  // (the frame times and notes of a report aren't shown, so they aren't sent)
  return { file: `${n + 1}.json`, room: leg.room, title: cut < 0 ? name : f.slice(cut + 1), json: JSON.stringify({ v: 1, legs: [{ ...leg, notes: [], times: [] }], began: j.began }) };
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
async function visit(browser, root, extra, before, each, which = recordings, unmissed = /^favicon.ico$/) {
  const asked = new Set(), missing = new Set();
  const server = createServer((q, r) => {
    const path = decodeURIComponent(new URL(q.url, 'http://x').pathname.slice(1)) || 'index.html', f = join(root, path);
    const body = extra.get(path) ?? (f.startsWith(root) && existsSync(f) && statSync(f).isFile() ? readFileSync(f) : null);
    if (body === null) { if (!unmissed.test(path)) missing.add(path); r.statusCode = 404; r.end(); return; }
    asked.add(path); r.setHeader('content-type', TYPES[extname(path)] ?? 'application/octet-stream'); r.end(body);
  });
  await new Promise((ok) => server.listen(0, ok));
  const p = await browser.newPage();
  try {
    p.on('pageerror', (e) => { bad = true; console.error('page error:', e.message); });
    p.on('console', (m) => { if (m.type() === 'error' && !unmissed.test(new URL(m.location().url || 'http://x/').pathname.slice(1))) { bad = true; console.error('console:', m.text()); } });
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

/** In the page: the whole recording as each of its players is followed, at the size of a stamp, drawn every `least` ticks as it plays, or less often if it is longer than a minute (at least twice a second: what is never drawn is left out). */
const playSmall = async (least) => {
  const { recording: x } = window, every = Math.max(least, Math.min(30, Math.round((least * (x.tape.end - x.from)) / 3600))), { stage, tape } = x, r = stage.renderer, used = new Set(), had = r.info.programs.length, late = [], t0 = performance.now(), whose = tape.seat, heard = new Set();
  stage.small();
  for (const seat of [whose, ...tape.players.filter((p) => p !== whose)]) {
    x.follow(seat); x.go(x.from);
    const ears = x.listener();
    for (let n = 0; !tape.over; n++) {
      stage.beforeStep(tape.world); tape.step(); stage.afterStep(tape.world); ears.step(tape.world);
      if (n % every) continue;
      const n0 = r.info.programs.length;
      stage.draw(tape.world, 0, every / 60, tape.next);
      if (n && seat === whose && r.info.programs.length > n0) late.push(tape.tick);
      if (n % (every * 8) === 0) { stage.usedNow(used); await new Promise((ok) => setTimeout(ok)); }
    }
    for (const c of ears.heard()) heard.add(c);
  }
  stage.usedNow(used);
  return { ms: performance.now() - t0, heard: [...heard], used: [...used], had, now: r.info.programs.length, late };
};

/** Note in the page, before it starts, which pictures reach its graphics card. */
const watchPictures = (p) => p.evaluateOnNewDocument(() => {
  window.drawnWith = new Set();
  for (const f of ['texImage2D', 'texSubImage2D']) { const was = WebGL2RenderingContext.prototype[f]; WebGL2RenderingContext.prototype[f] = function (...a) { const im = a.at(-1); if (im instanceof HTMLImageElement) window.drawnWith.add(im.src); return was.apply(this, a); }; }
});
const picturesDrawn = async (p) => (await p.evaluate(() => [...window.drawnWith])).filter((u) => u.startsWith('http')).map((u) => decodeURIComponent(new URL(u).pathname.slice(1)));
/** In the page: the whole recording over its landscape, drawn once a second of it, or every other second if it is long (the first time, once that is built). Returns the seconds it took. */
const playInLand = async () => {
  const { recording: x } = window, t0 = performance.now();
  if (!document.getElementById('land').dataset.up) { await x.landscape(); document.getElementById('land').dataset.up = '1'; }
  if (!document.getElementById('wait').hidden || !x.tape) throw new Error(document.getElementById('told').textContent);
  x.setPlaying(false);
  const whose = x.tape.seat, every = Math.max(60, Math.min(120, Math.round((x.tape.end - x.from) / 60)));
  for (const seat of [...x.tape.players.filter((p) => p !== whose), whose]) {
    x.follow(seat); x.go(x.from);
    for (let n = 0; !x.tape.over; n++) { x.stage.beforeStep(x.tape.world); x.tape.step(); x.stage.afterStep(x.tape.world); if (n % every === 0) { x.stage.draw(x.tape.world, 0, every / 60, x.tape.next); await new Promise((ok) => setTimeout(ok)); } }
  }
  return (performance.now() - t0) / 1000;
};
/** (how a scene has weathered is asked for in case it is there: world/settled.ts) */
const LAND_UNMISSED = /^(favicon.ico|settled\/.*|lands\/.*\.bin)$/, STAMP = { width: 160, height: 300 };

/** The lands the fights were on that `--lands` has, at the addresses the page asks for them. */
const landFiles = () => (flags.lands ? [...new Set(recordings.map((r) => r.room))].filter((id) => /^land[0-9a-f]+$/.test(id)).flatMap((id) => ['json', 'bin'].map((x) => [`lands/${id}.${x}`, join(flags.lands, `${id}.${x}`)])).filter(([, f]) => existsSync(f)).map(([path, f]) => [path, readFileSync(f)]) : []);

const chrome = (renderSlot = true) => launchChrome({ headless: true, renderSlot, protocolTimeout: 1800000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const browsers = [await chrome()];
/** Each recording by itself, two at a time: without a graphics card a browser draws on one core. `also`: one more job among them. */
async function apart(job, also) {
  if (recordings.length + (also ? 1 : 0) > 1 && browsers.length < 2) browsers.push(await chrome(false));   // (in the first one's render slot: waiting for a second while holding one, two runs would wait on each other)
  const left = [...(also ? [also] : []), ...recordings.map((r) => (b) => job(b, r))];
  await Promise.all(browsers.map(async (b) => { for (let r; (r = left.shift());) await r(b); }));
}
try {
  // once to see what is drawn with: which files are asked for, which pictures reach the graphics card, which materials compile
  const used = new Set(), drawn = new Set(), pictures = new Set(), asked = new Set(), more = new Set(), inLand = flags.land || flags.clip, extra = new Map([['index.html', page], ...recordings.map((r) => [`recordings/${r.file}`, r.json]), ...landFiles()]);
  const bodyOf = (path) => extra.get(path) ?? (existsSync(join(DIST, path)) ? readFileSync(join(DIST, path)) : null);
  await apart(async (b, one) => {
    const got = await visit(b, DIST, new Map([...extra, ['recordings/index.json', index([], [one])]]), async (p) => {
      p.on('request', (q) => { if (q.resourceType() === 'image') pictures.add(decodeURIComponent(new URL(q.url()).pathname.slice(1))); });
      await p.setViewport({ width: 390, height: 760 });
      await watchPictures(p);
    }, async (p, r) => {
      const at = await p.evaluate(() => { const { recording: x } = window; return { wrong: x.tape.wrong.length, compared: x.tape.compared }; });
      if (at.wrong) { bad = true; console.error(`${r.file}: ${at.wrong} of ${at.compared} hashes part, so it was played on other rules than this checkout's`); }
      const seen = await p.evaluate(playSmall, 6);
      console.log(`${r.title}: looked through in ${(seen.ms / 1000).toFixed(0)} s, ${seen.used.length} materials, ${seen.now} shaders`);
      for (const m of seen.used) used.add(m);
      for (const s of seen.heard) sounds.add(s);
      for (const path of await picturesDrawn(p)) drawn.add(path);
    }, [one]);
    for (const path of got) asked.add(path);
  }, inLand && (async (b) => {
    // all of them again once the landscape is up, for the files of the room and of what fights in it; some are first asked for as it is drawn
    await visit(b, DIST, new Map([...extra, ['recordings/index.json', index([])]]), async (p) => { await p.setViewport(STAMP); await watchPictures(p); }, async (p, r, i) => {
      if (!i) p.on('request', (q) => { const u = new URL(q.url()); if (u.protocol === 'http:') more.add(decodeURIComponent(u.pathname.slice(1))); });
      console.log(`${r.title}, in its landscape: looked through in ${(await p.evaluate(playInLand)).toFixed(0)} s`);
      for (const path of await picturesDrawn(p)) drawn.add(path);
    }, recordings, LAND_UNMISSED);
  }));

  extra.set('recordings/index.json', index([...used]));
  rmSync(out, { recursive: true, force: true });
  // (the pictures of the HUD, hud/, are the page's own and stay files; so does code)
  const pack = {}, whole = new Map(), loose = new Map(), land = new Map();
  let blank = 0;
  for (const path of more) if (!path.startsWith('audio/')) { if (asked.has(path)) drawn.add(path); else { const body = bodyOf(path); if (body) land.set(path, body); } }   // (one the room draws with too is sent whole)
  if (inLand && ![...land.keys()].some((f) => f.endsWith('.glb'))) throw new Error('the landscape asked for no models: did it load?');
  const file = (path) => !path.startsWith('assets/') || /\.(js|css|json)$/.test(path);
  for (const path of asked) {
    if (path.startsWith('audio/')) continue;   // (packed below)
    const body = bodyOf(path);
    if (file(path)) { whole.set(path, body); continue; }
    const idle = pictures.has(path) && !drawn.has(path);
    if (idle) blank++;
    loose.set(path, idle ? BLANK : body);
    pack[path] = loose.get(path).toString('base64');
  }
  // (as FLAC: a phone that can't read Ogg Vorbis reads that, and it adds no silence as MP3 does)
  for (const id of sounds) {
    const from = join(CLIENT, `public/audio/${id}.ogg`);
    if (!existsSync(from)) continue;   // (one made in code)
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', from, '-ar', '32000', '-sample_fmt', 's16', '-f', 'flac', '-'], { maxBuffer: 1 << 26 });
    if (r.status !== 0) throw new Error(`${from}: ${r.error ?? r.stderr}`);
    loose.set(`audio/${id}.ogg`, r.stdout); pack[`audio/${id}.ogg`] = r.stdout.toString('base64');
  }
  const packed = JSON.stringify(pack);
  whole.set('pack.json', packed);
  // the landscape's, in files the host takes (32 MB at most)
  const parts = [];
  if (flags.land) for (const [path, body] of land) {
    if (file(path)) { whole.set(path, body); continue; }
    const b64 = body.toString('base64');
    if (!parts.length || parts.at(-1).size + b64.length > 20e6) parts.push({ size: 0, of: {} });
    parts.at(-1).size += b64.length; parts.at(-1).of[path] = b64;
  }
  const sizes = parts.map(({ of }, n) => { const text = JSON.stringify(of); whole.set(`land-${n + 1}.json`, text); return text.length; });
  whole.set('index.html', page.replace('<html ', `<html data-pack="${packed.length}" ${sizes.length ? `data-land="${sizes.join(' ')}" ` : ''}`));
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
  if (flags.clip) {
    const dir = resolve(flags.clip), of = {}, all = new Map([...loose, ...land, ...[...whole].filter(([path]) => !/^(pack|land-\d+)\.json$/.test(path))]);
    all.set('index.html', page.replace('<html ', '<html data-land="0" data-home="../" ')); all.set('recordings/index.json', index([...used]));
    let build;   // (the game it was played on, as a report names it: report-send.ts)
    await visit(browsers[0], out, all, (p) => p.setViewport(STAMP), async (p) => { build = await p.evaluate(() => window.recording.build); await p.evaluate(playInLand); }, [recordings[0]], LAND_UNMISSED);
    mkdirSync(join(dir, 'files'), { recursive: true }); mkdirSync(join(dir, 'clips'), { recursive: true });
    for (const [path, body] of all) { of[path] = createHash('sha256').update(body).digest('hex').slice(0, 24); writeFileSync(join(dir, 'files', of[path]), body); }
    const made = new Date().toISOString(), id = `${made.slice(0, 16).replace(/[-:T]/g, '')}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`;
    writeFileSync(join(dir, `clips/${id}.json`), JSON.stringify({ title, topic: flags.topic, made, ...build, links: 1, fights: recordings.map((r) => r.title), files: of }));
    console.log(`clip ${id}, ${Object.keys(of).length} files. To put it on the clips page: npm run clips -- add ${dir}`);
  }
  if (flags.land) await visit(browsers[0], out, new Map(), (p) => p.setViewport(STAMP), async (p) => { await p.evaluate(playInLand); }, [recordings[0]], LAND_UNMISSED);
  console.log(JSON.stringify([...whole.keys()].sort().map((as) => ({ as, path: join(out, as) }))));
  console.log(`${whole.size} files (${Object.keys(pack).length} models and pictures in pack.json, ${blank} of them left blank as never drawn), ${(sent / 1e6).toFixed(1)} MB to download -> ${out}`);
} finally { await Promise.all(browsers.map((b) => b.close())); }
if (bad) process.exitCode = 1;
