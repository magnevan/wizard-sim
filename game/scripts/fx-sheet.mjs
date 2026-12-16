// usage: node scripts/fx-sheet.mjs (npm run fx-sheet --) <job> [<job> ...] [options]
//        node scripts/fx-sheet.mjs --serve          keep a lab server up (Ctrl+C stops it); later runs use it at once
//        node scripts/fx-sheet.mjs --serve --open   the same, and open the VFX Studio in the browser (npm run studio)
// Fast checks of a 3D spell effect in the effects lab (cast3d.html): frame sheets (the cast frozen at each of N moments,
// tiled into one labelled PNG) and clips, for a whole batch of jobs on ONE dev server and ONE browser.
//
//   a job:  a lab recipe, then its own options after `;`:  "fire,fire,fire,fire,fire/place;t=0.1,1.5,4;view=12"
//   --t 0.1,0.5,1.5,4    the moments (s after the cast went off), or a range a:b:step (default 0.1,0.3,0.6,1,1.5,2.5,4,6)
//   --view 14            ground in view, u            --scene sparse   crowd | sparse | empty | attack
//   --size 640x400       each frame's size            --cols 4         frames across the sheet
//   --off floor.gas,wave.sparks   parts not drawn (?fxoff=, view3d/fx-off.ts)
//   --floor lawn         the floor (?floor=): paving (default), cobble, plaza, road, lawn, dirt, sand, rock, deck, grey,
//                        dark, light; a job's own `;floor=` replaces it
//   --knobs 3d.spray.water.sheet.foam=1.4,3d.spray.water.beads=0.5   effect knobs over their saved values (?knobs=,
//                        view3d/fx/knobs3d.ts; `=` or `:` between id and value); a job's own `;knobs=` replaces it
//   --q "hit=1&aim=2,0"  any other lab options       --name n         the output's name (default from the recipe)
//   --clip 3             also a clip of that many s from --from (default -0.1) at --fps (30): <name>.mp4 and a sheet of
//                        its frames (<name>-clip.png, --clipcols frames across, every --every'th frame, default 8 across)
//   --tiles              also the lab's own tiled sheet of the same moments (?spells=), to check tiles against frames
//   --metrics            also measure the effect (scripts/fx-measure.mjs): every moment of --mt drawn with the effect,
//                        without it and 1/30 s later; <name>-metrics.json (per moment and a summary) and
//                        <name>-metrics.png (the sheet's moments: the body in orange, what moves in cyan, ground
//                        marks in purple)
//   --mt 0:3:0.1         the moments measured (default 0:3:0.1; keep steps over 1/30 s)
//   --sweep "id=a:b:n [id2=a:b:n]"   each job once per knob value (two knobs: a grid), named <name>~<knob>=<v>; with
//                        --metrics they are compared; <name>-sweep.png puts every variant's moments in one sheet
//   --compare            a table of the jobs' metrics, each beside the first job's (needs --metrics): <out>/compare.md
//   --pack               the evidence pack per job, in <out>/<name>-pack/: game.png (view 26, measured), close.png
//                        (view 12), motion.png and .mp4 (1.2 s from 0.1 s at view 14), metrics, README.md
//   --out shots/fx       where it writes              --gl gpu|soft    the GPU (default) or SwiftShader
//   --url http://localhost:5199   use that dev server (default: the --serve one on 5199 if it serves this checkout, else
//                        its own on the first free port from 5199)
//   --jobs file.json     jobs from a file: a list of { "spell": "...", "t": "...", "view": 12, ... } (the same keys)
// Each moment is a __seek on the frozen page (no reload), and pages are reloaded only when a job's lab options change.
// The server runs with HMR off, so an edit elsewhere never reloads the page mid-batch (the next page load still gets it).
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { compareTable, measureMoment, summarize } from './fx-measure.mjs';
import { CLIENT, launchChrome } from './serve.mjs';
import { takeOpt } from './lab-page.mjs';

const T_START = performance.now();
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); if (i < 0) return false; args.splice(i, 1); return true; };
const G = {
  t: takeOpt(args, 't', '0.1,0.3,0.6,1,1.5,2.5,4,6'), view: takeOpt(args, 'view', '14'), scene: takeOpt(args, 'scene', 'sparse'),
  size: takeOpt(args, 'size', '640x400'), cols: takeOpt(args, 'cols', '4'), off: takeOpt(args, 'off', ''), knobs: takeOpt(args, 'knobs', ''), floor: takeOpt(args, 'floor', ''), q: takeOpt(args, 'q', ''),
  clip: takeOpt(args, 'clip', ''), from: takeOpt(args, 'from', '-0.1'), fps: takeOpt(args, 'fps', '30'),
  every: takeOpt(args, 'every', ''), clipcols: takeOpt(args, 'clipcols', '8'), name: takeOpt(args, 'name', ''), tiles: flag('tiles') ? '1' : '',
  metrics: flag('metrics') ? '1' : '', mt: takeOpt(args, 'mt', '0:3:0.1'), pack: flag('pack') ? '1' : '',
};
const SWEEP = takeOpt(args, 'sweep', ''), COMPARE = flag('compare');
const OUT = resolve(takeOpt(args, 'out', 'shots/fx')), GL = takeOpt(args, 'gl', 'gpu'), URL0 = takeOpt(args, 'url', '');
const JOBS = takeOpt(args, 'jobs', ''), SERVE = flag('serve'), OPEN = flag('open');
const PORT = 5199, SERVE_URL = `http://localhost:${PORT}`;
const ffmpeg = process.env.FFMPEG ?? 'C:/Users/mvikj/AppData/Roaming/ffmpeg/bin/ffmpeg.exe';
const unknown = args.filter((a) => a.startsWith('--'));
if (unknown.length) { console.error(`fx-sheet: unknown option ${unknown.join(' ')}`); process.exit(1); }

/** Starts the lab's dev server in this process, HMR off, on PORT (strict: only there) or the first free port from it; returns its url and stop(). */
async function startServer(strict) {
  const { createServer } = await import('vite');
  const server = await createServer({ root: CLIENT, configFile: join(CLIENT, 'vite.config.ts'), logLevel: 'warn', server: { port: PORT, strictPort: strict, hmr: false } });
  await server.listen();
  return { url: `http://localhost:${server.config.server.port}`, stop: () => server.close() };
}
const answers = async (u) => { try { return (await fetch(`${u}/cast3d.html`, { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; } };
/** Whether the dev server at u serves this checkout's client (its /__lab/root, vite.config.ts), not another worktree's. why: code/2026-12-14-fx-sheet-reuses-only-its-own-server */
const ours = async (u) => { try { return resolve(await (await fetch(`${u}/__lab/root`, { signal: AbortSignal.timeout(3000) })).text()) === resolve(CLIENT); } catch { return false; } };

if (SERVE) {
  const studio = `${SERVE_URL}/cast3d.html?studio=1&spell=water,water,water/force`;
  // the default browser (Windows: explorer, which takes the & in the URL as it is, where cmd's start would split it)
  const openIt = () => { if (OPEN) spawnSync(process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open', [studio]); };
  if (await answers(SERVE_URL)) {
    console.log(`fx-sheet: a server already answers on ${SERVE_URL}${(await ours(SERVE_URL)) ? '' : ', from another checkout (stop it to serve this one)'}\n  the VFX Studio: ${studio}`);
    openIt(); process.exit(0);
  }
  await startServer(true);
  console.log(`fx-sheet: the lab server is up on ${SERVE_URL} (HMR off: reload the page after a code change); Ctrl+C stops it\n  the VFX Studio: ${studio}`);
  openIt();
  await new Promise(() => {});
}

// ---- the jobs ----------------------------------------------------------------------------------------------------------
/** "a,b,c" or "a:b:step" -> numbers. */
const times = (s) => {
  if (s.includes(':')) { const [a, b, st] = s.split(':').map(Number), out = []; for (let k = 0; a + k * st <= b + 1e-9; k++) out.push(+(a + k * st).toFixed(4)); return out; }
  return s.split(',').filter(Boolean).map(Number);
};
const slug = (s) => s.replace(/[^a-z0-9@.]+/gi, '-').replace(/^-|-$/g, '');
// a job's own options follow `;key=` (or a bare `;tiles`); any other `;` is part of the recipe (a lab sequence, a/self;b/self)
const JOB_KEYS = 't|view|scene|size|cols|off|knobs|floor|q|clip|from|fps|every|clipcols|name|tiles|metrics|mt|pack';
let raw = args.map((a) => { const [spell, ...kv] = a.split(new RegExp(`;(?=(?:${JOB_KEYS})(?:=|;|$))`)); return { spell, ...Object.fromEntries(kv.map((p) => { const i = p.indexOf('='); return i < 0 ? [p, '1'] : [p.slice(0, i), p.slice(i + 1)]; })) }; });
if (JOBS) raw = raw.concat(JSON.parse(readFileSync(JOBS, 'utf8')));
if (!raw.length) { console.log('usage: node scripts/fx-sheet.mjs <recipe>[;t=..;view=..] ... [--t ..] [--view ..] [--off ..] [--clip s] [--tiles] (see the file\'s head)'); process.exit(1); }
// --sweep: each job once per knob value (a grid for two knobs); --pack: each job as the pack's three views
const sweeps = SWEEP.split(/\s+/).filter(Boolean).map((s) => {
  const [id, range] = s.split('='), [a, b, n] = (range ?? '').split(':').map(Number);
  if (!id || !Number.isFinite(a) || !Number.isFinite(b) || !(n >= 2)) { console.error(`fx-sheet: --sweep wants id=a:b:n, got ${s}`); process.exit(1); }
  return { id, vals: Array.from({ length: n }, (_, k) => +(a + ((b - a) * k) / (n - 1)).toFixed(4)) };
});
const baseName = (j) => j.name || slug(`${j.spell}${j.off ? '-off-' + j.off : ''}${j.knobs ? '-k-' + j.knobs : ''}`);
const sweepGroups = [];
if (sweeps.length) {
  raw = raw.flatMap((j) => {
    let vs = [{ knobs: [], tag: [] }];
    for (const s of sweeps) vs = vs.flatMap((v) => s.vals.map((x) => ({ knobs: [...v.knobs, `${s.id}:${x}`], tag: [...v.tag, `${s.id.split('.').pop()}=${x}`] })));
    const base = baseName({ ...G, ...j }), list = vs.map((v) => ({ ...j, knobs: [j.knobs ?? G.knobs, ...v.knobs].filter(Boolean).join(','), name: `${base}~${v.tag.join('~')}`, sweepOf: base }));
    sweepGroups.push({ base, names: list.map((x) => x.name) });
    return list;
  });
}
const packs = [];
raw = raw.flatMap((j) => {
  if (!(j.pack ?? G.pack)) return [j];
  const base = `${baseName({ ...G, ...j })}-pack`;
  packs.push({ base, spell: j.spell });
  return [
    { ...j, pack: '', name: `${base}/game`, view: '26', metrics: '1' },
    { ...j, pack: '', name: `${base}/close`, view: '12' },
    { ...j, pack: '', name: `${base}/motion`, view: '14', clip: '1.2', from: '0.1', t: '0.1,0.5,1' },
  ];
});
const jobs = raw.map((j) => {
  const o = { ...G, ...Object.fromEntries(Object.entries(j).map(([k, v]) => [k, String(v)])) };
  const [w, h] = o.size.split('x').map(Number);
  o.knobs = o.knobs.replace(/=/g, ':');
  const extra = `${o.floor ? `&floor=${o.floor}` : ''}${o.off ? `&fxoff=${o.off}` : ''}${o.knobs ? `&knobs=${encodeURIComponent(o.knobs)}` : ''}${o.q ? `&${o.q}` : ''}`;
  const page = `spell=${o.spell}&view=${o.view}&scene=${o.scene}${extra}`;
  return { ...o, w, h, ts: times(o.t), cols: Number(o.cols), page, extra, name: o.name || slug(`${o.spell}${o.off ? '-off-' + o.off : ''}${o.knobs ? '-k-' + o.knobs : ''}`) };
});

// ---- the server and the browser ---------------------------------------------------------------------------------------
const clock = { server: 0, browser: 0, loads: 0, nLoads: 0, frames: 0, nFrames: 0, compose: 0 };
let t = performance.now();
const lab = URL0 ? { url: URL0, stop: () => {} } : (await ours(SERVE_URL)) ? { url: SERVE_URL, stop: () => {} } : await startServer(false);
clock.server = performance.now() - t;
console.log(`fx-sheet: ${lab.url}${lab.url === SERVE_URL && clock.server < 500 ? ' (already up)' : ''}  ${(clock.server / 1000).toFixed(1)} s`);
t = performance.now();
const glArgs = GL === 'soft' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])];
const browser = await launchChrome({ headless: true, protocolTimeout: 900000, args: ['--hide-scrollbars', ...glArgs] });
clock.browser = performance.now() - t;
mkdirSync(OUT, { recursive: true });

const page = await browser.newPage();
// the lab's canvas read back (it keeps its drawing buffer): quicker than a screenshot, which can wait minutes for a
// compositor frame on a page that draws nothing more, and free of the page's own captions
await page.evaluateOnNewDocument(() => { window.grab = () => document.querySelector('canvas').toDataURL('image/png').split(',')[1]; });
page.on('pageerror', (e) => console.log('  page error:', e.message));
const composer = await browser.newPage();
let loaded = '';

/** The job's page, frozen, loaded unless it's the one already shown; a reload only when its lab options differ. */
async function open(j, t0) {
  const key = `${j.page}|${j.w}x${j.h}`;
  if (loaded === key) return;
  const t1 = performance.now();
  await page.setViewport({ width: j.w, height: j.h });
  await page.goto(`${lab.url}/cast3d.html?${j.page}&t=${t0}`, { waitUntil: 'load', timeout: 300000 });
  await page.waitForFunction('window.__ready === true', { timeout: 600000, polling: 100 });
  loaded = key; clock.loads += performance.now() - t1; clock.nLoads++;
}
/** The frozen page at t, as PNG (base64). */
async function at(t) {
  const t1 = performance.now();
  const png = await page.evaluate((x) => { window.__seek(x); return window.grab(); }, t);
  clock.frames += performance.now() - t1; clock.nFrames++;
  return png;
}

/** Tiles PNGs (base64) into one labelled sheet in the browser and writes it. */
async function compose(file, title, tiles, cols, w, h) {
  const t1 = performance.now();
  mkdirSync(dirname(file), { recursive: true });
  const url = await composer.evaluate(async (title, tiles, cols, w, h) => {
    const rows = Math.ceil(tiles.length / cols), head = 26, c = document.createElement('canvas');
    c.width = w * Math.min(cols, tiles.length); c.height = head + h * rows;
    const g = c.getContext('2d');
    g.fillStyle = '#101216'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#e8eaf0'; g.font = '600 15px system-ui, sans-serif'; g.fillText(title, 8, 18);
    for (let i = 0; i < tiles.length; i++) {
      const im = new Image(); im.src = `data:image/png;base64,${tiles[i].png}`; await im.decode();
      const x = (i % cols) * w, y = head + Math.floor(i / cols) * h;
      if (tiles[i].src) g.drawImage(im, tiles[i].src[0], tiles[i].src[1], w, h, x, y, w, h); else g.drawImage(im, x, y, w, h);
      g.strokeStyle = '#000'; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      g.font = '700 16px system-ui, sans-serif'; g.lineWidth = 3; g.strokeStyle = '#000'; g.fillStyle = '#ffd860';
      g.strokeText(tiles[i].label, x + 8, y + h - 10); g.fillText(tiles[i].label, x + 8, y + h - 10);
      g.lineWidth = 1;
    }
    return c.toDataURL('image/png');
  }, title, tiles, cols, w, h);
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  clock.compose += performance.now() - t1;
  console.log(`  -> ${file}`);
}

/** Every job's sheet frames (for --sweep's sheet) and measured summary (for --compare), by name. */
const framesOf = new Map(), measured = [];

/** --metrics: each moment of j.mt with the effect, without it (every effect off) and 1/30 s on, measured. */
async function measure(j, title, sheetTs) {
  const mts = [...new Set([...times(j.mt), ...sheetTs])].sort((a, b) => a - b), series = [], overlays = [];
  await open(j, mts[0]);
  const roots = await page.evaluate(() => window.__fxroots().join(','));
  for (const x of mts) {
    const on = await at(x), cost = await page.evaluate(() => window.__cost);
    const off = await page.evaluate((r) => { window.__fxoff(r); return window.grab(); }, roots);
    await page.evaluate((o) => window.__fxoff(o), j.off || '');
    const next = await at(+(x + 1 / 30).toFixed(4));
    const want = sheetTs.some((v) => Math.abs(v - x) < 1e-6);
    const { m, overlay } = await measureMoment(composer, on, off, next, want, cost);
    series.push({ t: x, ...m });
    if (want && overlay) overlays.push({ label: `t = ${x} s · ${(m.coverage * 100).toFixed(1)} % · moves ${Math.round(m.motion * 100)} %`, png: overlay });
  }
  const summary = summarize(series);
  writeFileSync(join(OUT, `${j.name}-metrics.json`), `${JSON.stringify({ job: { spell: j.spell, view: j.view, scene: j.scene, off: j.off, knobs: j.knobs, q: j.q }, summary, series }, null, 1)}\n`);
  if (overlays.length) await compose(join(OUT, `${j.name}-metrics.png`), `${title}  ·  body (orange), what of it moves in 1/30 s (cyan), ground marks (purple)`, overlays, j.cols, j.w, j.h);
  measured.push({ name: j.name, summary });
  const s = summary;
  console.log(s.visible
    ? `  metrics (to ${s.measuredTo} s): peak ${(s.peakCoverage * 100).toFixed(1)} % at ${s.tPeak} s (marks ${(s.peakMarks * 100).toFixed(1)} %), rise ${s.rise} s, visible to ${s.lastVisible} s, pops ${s.pops}, motion ${s.motion} (inner ${s.inner}), contrast ${s.atPeak.contrast}, clipped ${s.atPeak.clipped}, ${s.atPeak.blobs} blob(s) (largest ${s.atPeak.largest}), ${s.maxCalls} calls`
    : '  metrics: nothing of the effect is visible');
  console.log(`  -> ${join(OUT, `${j.name}-metrics.json`)}`);
}

try {
  for (const j of jobs) {
    const tj = performance.now();
    const title = `${j.spell}  ·  view ${j.view}  ·  scene ${j.scene}${j.floor ? `  ·  floor ${j.floor}` : ''}${j.off ? `  ·  off: ${j.off}` : ''}${j.knobs ? `  ·  knobs: ${j.knobs}` : ''}${j.q ? `  ·  ${j.q}` : ''}`;
    console.log(`${j.name}: ${j.ts.length} moments`);
    // the frame sheet: one page, a seek a moment (the earliest first, so each seek only steps on)
    const ts = [...j.ts].sort((a, b) => a - b);
    await open(j, ts[0]);
    const frames = [];
    for (const x of ts) frames.push({ label: `t = ${x} s`, png: await at(x) });
    await compose(join(OUT, `${j.name}.png`), title, frames, j.cols, j.w, j.h);
    framesOf.set(j.name, frames);
    if (j.metrics) await measure(j, title, ts);
    // the lab's own tiled sheet of the same moments (one page load: every tile its own world)
    if (j.tiles) {
      const tq = `spells=${ts.map((x) => `${j.spell}|${x}`).join(';')}&cols=${j.cols}&tile=${j.w}x${j.h}&view=${j.view}&scene=${j.scene}${j.extra}`;
      const rows = Math.ceil(ts.length / j.cols);
      await page.setViewport({ width: j.w * Math.min(j.cols, ts.length), height: j.h * rows });
      const t1 = performance.now();
      await page.goto(`${lab.url}/cast3d.html?${tq}`, { waitUntil: 'load', timeout: 300000 });
      await page.waitForFunction('window.__ready === true', { timeout: 600000, polling: 100 });
      clock.loads += performance.now() - t1; clock.nLoads++; loaded = '';
      // cut back into its tiles, labelled as the frames are
      const sheet = await page.evaluate(() => window.grab());
      await compose(join(OUT, `${j.name}-tiles.png`), `${title}  ·  the lab's tiles (?spells=, each its own world)`, ts.map((x, i) => ({ label: `t = ${x} s`, png: sheet, src: [(i % j.cols) * j.w, Math.floor(i / j.cols) * j.h] })), j.cols, j.w, j.h);
    }
    // the clip: a seek a frame from --from, each frame kept; an mp4 and a sheet of every n'th frame
    if (Number(j.clip) > 0) {
      const fps = Number(j.fps), n = Math.round(Number(j.clip) * fps), from = Number(j.from), dir = join(OUT, `${j.name}-frames`);
      if (existsSync(dir)) rmSync(dir, { recursive: true });
      mkdirSync(dir, { recursive: true });
      await open(j, from);
      const every = Number(j.every) || Math.max(1, Math.round(n / (Number(j.clipcols) * 2))), picks = [];
      for (let i = 0; i < n; i++) {
        const x = +(from + i / fps).toFixed(4), png = await at(x);
        writeFileSync(join(dir, `f${String(i).padStart(4, '0')}.png`), Buffer.from(png, 'base64'));
        if (i % every === 0) picks.push({ label: `t = ${x.toFixed(2)} s`, png });
        if (process.stdout.isTTY) process.stdout.write(`\r  clip frame ${i + 1}/${n}`);
      }
      console.log(`${process.stdout.isTTY ? '\n' : ''}  ${n} clip frames in ${dir}`);
      await compose(join(OUT, `${j.name}-clip.png`), `${title}  ·  clip, every ${every} of ${fps} fps`, picks, Number(j.clipcols), Math.round(j.w / 2), Math.round(j.h / 2));
      if (existsSync(ffmpeg)) {
        const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(dir, 'f%04d.png'), '-vf', `scale=${j.w}:-2`, '-c:v', 'libx264', '-crf', '24', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(OUT, `${j.name}.mp4`)], { stdio: 'inherit' });
        if (r.status === 0) console.log(`  -> ${join(OUT, `${j.name}.mp4`)}`);
      } else console.log(`  (no ffmpeg at ${ffmpeg}: set FFMPEG; the frames are in ${dir})`);
    }
    console.log(`  ${((performance.now() - tj) / 1000).toFixed(1)} s`);
  }
  // --sweep: one sheet per swept job, a row per variant
  for (const g of sweepGroups) {
    const rows = g.names.map((n) => framesOf.get(n) ?? []), j = jobs.find((x) => x.name === g.names[0]);
    if (!j || !rows[0].length) continue;
    const tiles = rows.flatMap((fr, i) => fr.map((f) => ({ ...f, label: `${g.names[i].slice(g.base.length + 1)}  ${f.label}` })));
    await compose(join(OUT, `${g.base}-sweep.png`), `${j.spell}  ·  sweep: ${SWEEP}`, tiles, rows[0].length, Math.round(j.w / 2), Math.round(j.h / 2));
  }
  // --compare (and every sweep with --metrics): the jobs' numbers side by side
  if (measured.length > 1 && (COMPARE || sweepGroups.length)) {
    const table = compareTable(measured);
    writeFileSync(join(OUT, 'compare.md'), `# fx-sheet compare\n\nEach job's numbers, with the change from the first in brackets. Fields: scripts/fx-measure.mjs.\n\n${table}\n`);
    console.log(`\n${table}\n  -> ${join(OUT, 'compare.md')}`);
  }
  // --pack: a README per pack, the files and the numbers
  for (const p of packs) {
    const s = measured.find((m) => m.name === `${p.base}/game`)?.summary;
    writeFileSync(join(OUT, p.base, 'README.md'), [
      `# Evidence pack: ${p.spell}`, '',
      `Made by \`npm run fx-sheet -- "${p.spell}" --pack\` (scripts/fx-sheet.mjs; the numbers' meanings in scripts/fx-measure.mjs).`, '',
      '- `game.png`: at the game camera\'s distance (view 26); `game-metrics.png` the body (orange), what of it moves (cyan) and the ground marks (purple); `game-metrics.json` every moment measured',
      '- `close.png`: close (view 12)',
      '- `motion.png`, `motion-clip.png`, `motion.mp4`: 1.2 s of motion from 0.1 s (view 14)', '',
      '## Summary', '', '```json', JSON.stringify(s ?? null, null, 1), '```', '',
    ].join('\n'));
    console.log(`  -> ${join(OUT, p.base, 'README.md')}`);
  }
} finally {
  await browser.close();
  await lab.stop();
}
const s = (ms) => (ms / 1000).toFixed(1);
console.log(`fx-sheet: ${s(performance.now() - T_START)} s in all: server ${s(clock.server)}, browser ${s(clock.browser)}, ${clock.nLoads} page load(s) ${s(clock.loads)}, ${clock.nFrames} frame(s) ${s(clock.frames)} (${clock.nFrames ? Math.round(clock.frames / clock.nFrames) : 0} ms each), sheets ${s(clock.compose)}`);
process.exit(0);
