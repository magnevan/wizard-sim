// Times a room's load, first visit and return, on each of Chrome's ways to the graphics card (ANGLE's: d3d11 is what Windows
// gets by default, and compiles shaders with Microsoft's old compiler; vulkan and gl go to the card's own driver), and the
// frame rate after it. A first visit has an empty Chrome profile; the driver's own cache can't be emptied from here, so a
// path's first run on a machine is the true cold one. Every load is written to --out as it ends, so a cut run keeps what it has.
// loads.json also says when each shader program was handed to the driver and when the game first heard it was ready (`shaders`,
// last ready first; ms since the page began), so what a load waits for can be named.
// Usage (after npm run build): node scripts/load-paths.mjs [--room court] [--paths d3d11,vulkan,gl] [--rounds 1] [--out shots/load-paths] [--headed] [--limit 400] [--dist <another build's folder>] [--query "farshaders=0"] [--play 60] [--returns 1] [--size 1600x900]
// A dealt land must be in the build or in kept-lands/, which is put into the build here: for one that isn't, the game rolls another road.
// --returns loads that often again in the same profile: Chrome keeps only 6 MB of compiled shaders, so what one return finds depends on the load before it.
// --play walks on for that many seconds after a load (the mouse held, a new way every 15 s) and keeps every frame over 50 ms (`play`), for what is still
// compiled then (view3d/far-shaders.ts).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const arg = (k, or) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : or; };
const room = arg('room', 'court'), rounds = Number(arg('rounds', '1')), out = resolve(arg('out', 'shots/load-paths')), limit = Number(arg('limit', '400')) * 1000;
const paths = arg('paths', process.platform === 'win32' ? 'd3d11,vulkan,gl' : 'swiftshader').split(',');
mkdirSync(out, { recursive: true });
const returns = Number(arg('returns', '1')), query = arg('query', ''), play = Number(arg('play', '0')), [W, H] = arg('size', '1600x900').split('x').map(Number);
const rows = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// In the page, before the game: notes each program's link and the first answer that it is ready, off the game's own questions.
function watchPrograms() {
  const P = WebGL2RenderingContext.prototype, { shaderSource, attachShader, linkProgram, getProgramParameter, getProgramInfoLog } = P, COMPLETION = 0x91b1;
  const src = new WeakMap(), of = new WeakMap(), all = [];
  P.shaderSource = function (s, text) { src.set(s, text); return shaderSource.call(this, s, text); };
  P.attachShader = function (p, s) {
    const text = src.get(s) ?? '';
    if (!of.has(p)) { const e = { kb: 0, link: 0, ready: null }; of.set(p, e); all.push(e); }
    const e = of.get(p);
    e.kb += text.length / 1024;
    // (three attaches the pixel shader last: the costly half, and the one that names a program)
    e.text = text;
    return attachShader.call(this, p, s);
  };
  P.linkProgram = function (p) { const e = of.get(p); if (e) e.link = performance.now(); return linkProgram.call(this, p); };
  // (three asks for the log before the status, so whichever comes first is what waits for the link)
  const waits = (e, t) => { e.ready = performance.now(); e.stopped = e.ready - t; };
  P.getProgramInfoLog = function (p) { const t = performance.now(), r = getProgramInfoLog.call(this, p), e = of.get(p); if (e && e.ready === null) waits(e, t); return r; };
  P.getProgramParameter = function (p, what) { const t = performance.now(), r = getProgramParameter.call(this, p, what), e = of.get(p); if (e && e.ready === null) { if (what !== COMPLETION) waits(e, t); else if (r) e.ready = performance.now(); } return r; };
  window.__shaders = () => all.map(({ text, ...e }) => {
    let h = 0; for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
    return { kb: Math.round(e.kb), link: Math.round(e.link), ready: e.ready && Math.round(e.ready), stopped: e.stopped && Math.round(e.stopped), hash: (h >>> 0).toString(16), type: /#define SHADER_TYPE (\S+)/.exec(text)?.[1], name: /#define SHADER_NAME (\S+)/.exec(text)?.[1] };
  }).sort((a, b) => (b.ready ?? 0) - (a.ready ?? 0));
}

/** Walks for `play` seconds: the frames over 50 ms (s since the load ended, ms), when the far shaders were done, how far it got, and what the game says of its freezes. */
async function walkOn(p) {
  await p.evaluate(() => {
    const g = window.wizardSim, t0 = performance.now(), b = g.world.bodies, log = window.__play = { slow: [], frames: 0, farAtStart: g.view.far?.left ?? 0, farDone: null, path: [] };
    let last = t0;
    const f = (now) => {
      if (now - last > 50) log.slow.push([+((now - t0) / 1000).toFixed(1), Math.round(now - last), g.view.far?.left ?? 0]);
      last = now;
      if (log.farDone === null && !g.view.far?.working) log.farDone = +((now - t0) / 1000).toFixed(1);
      if (log.frames++ % 300 === 0) log.path.push([Math.round(b.x[0]), Math.round(b.y[0])]);
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const ways = [[0.9, 0.5], [0.5, 0.9], [0.1, 0.5], [0.5, 0.1]].map(([x, y]) => [x * W, y * H]);
  for (let s = 0; s < play; s += 15) {
    await p.mouse.move(...ways[(s / 15) % 4]); await p.mouse.down();
    await sleep(Math.min(15, play - s) * 1000);
    await p.mouse.up();
  }
  return p.evaluate(() => ({ ...window.__play, spikes: window.wizardSim.spikes?.spikes?.slice(-12) }));
}

async function load(path, visit, round, userDataDir) {
  const row = { path, visit, round, at: new Date().toISOString() };
  const browser = await launchChrome({ headless: !process.argv.includes('--headed'), userDataDir, protocolTimeout: limit, args: ['--enable-gpu', '--ignore-gpu-blocklist', `--use-angle=${path}`, ...(path === 'swiftshader' ? ['--enable-unsafe-swiftshader'] : [])] });
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
    await p.setViewport({ width: W, height: H });
    await p.evaluateOnNewDocument(watchPrograms);
    await p.goto(`${ROOT}${query && '?' + query}#${room}`);
    await p.waitForFunction(() => window.wizardSim && !window.wizardSim.view.busy, { timeout: limit, polling: 100 });
    if (play) row.play = await walkOn(p);
    await sleep(3000);
    Object.assign(row, await p.evaluate(async () => {
      const g = window.wizardSim, gl = g.view.renderer.getContext(), l = g.loads.at(-1), ext = gl.getExtension('WEBGL_debug_renderer_info');
      const { id } = g.world.def, t = []; let last = performance.now();
      await new Promise((ok) => { const f = (now) => { t.push(now - last); last = now; if (t.length < 200) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); setTimeout(ok, 15000); });
      t.sort((a, b) => a - b);
      return {
        land: id, card: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER), asksReady: !!gl.getExtension('KHR_parallel_shader_compile'),
        programs: g.view.renderer.info.programs.length, total: l.total, stages: l.stages, notes: l.notes, freezes: l.freezes.slice(0, 4), files: l.files, bytes: l.bytes,
        shaders: window.__shaders(),
        frameMs: { median: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)] },
      };
    }));
    await p.screenshot({ path: join(out, `${path}-${visit}-${round}.png`) });
    if (row.land !== room) console.log(`  (it loaded ${row.land} instead)`);
    row.errors = [...new Set(errors)].slice(0, 5);
  } catch (e) { row.failed = String(e.message ?? e).slice(0, 300); } finally { await browser.close(); }
  rows.push(row);
  writeFileSync(join(out, 'loads.json'), JSON.stringify({ room, rows }, null, 1));
  const s = row.stages ?? {};
  console.log(row.failed ? `${path} ${visit} ${round}: FAILED ${row.failed}` : `${path} ${visit} ${round}: ${(row.total / 1000).toFixed(1)} s (${Object.entries(s).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')}); ${row.programs} programs; frame ${row.frameMs.median.toFixed(1)} ms, p95 ${row.frameMs.p95.toFixed(1)}; ${row.card}${row.errors.length ? `; ${row.errors.length} errors: ${row.errors[0]}` : ''}`);
}

const game = join(dirname(fileURLToPath(import.meta.url)), '..'), lands = join(arg('dist') ? resolve(arg('dist')) : join(game, 'packages/client/dist'), 'lands'), kept = join(game, 'kept-lands', `${room}.json.gz`);
if (/^land[0-9a-f]{8}$/.test(room) && !existsSync(join(lands, `${room}.json`))) {
  if (!existsSync(kept)) throw new Error(`${room} is neither in the build nor in kept-lands/`);
  mkdirSync(lands, { recursive: true }); writeFileSync(join(lands, `${room}.json`), gunzipSync(readFileSync(kept)));
}
const stop = await startPreview(arg('dist') && resolve(arg('dist')));
try {
  for (let r = 1; r <= rounds; r++) for (const path of r % 2 ? paths : [...paths].reverse()) {
    const profile = mkdtempSync(join(tmpdir(), 'wizard-sim-load-'));
    await load(path, 'first', r, profile);
    for (let n = 1; n <= returns; n++) await load(path, n > 1 ? `return${n}` : 'return', r, profile);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch { /* disk-tidy takes it later */ }
  }
} finally { await stop(); }
