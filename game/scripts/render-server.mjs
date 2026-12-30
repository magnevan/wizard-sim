// usage: node scripts/render-server.mjs [--gpu] [--port N] [--idle 30]   (npm run render:serve; walk-film --warm starts it for you)
// The warm render server: one dev server and one headless Chrome page that keep the room loaded between renders, so a
// still costs its own frames and not a fresh server, browser and map load (the opening's load is about two minutes on a
// cloud container's CPU renderer). Scripts send it jobs over HTTP on 127.0.0.1:
//   POST /render  a job (see openRenderer's run): renders each station and answers as it goes, one JSON line per frame
//                 ({frame, ms}) and a last {done, frames, s} (or {error}); the request stays open until the job is done,
//                 so the caller blocks on it: no sleeping, no polling. A job with `stills` is openRenderer's stills().
//   GET  /status  {ready, root, gpu, key, pid}: whether a page is loaded, and which worktree and renderer it serves.
//   POST /stop    closes Chrome and the dev server and exits.
// The page is loaded for a key (shot, cam, mood, qs): a job with another key reloads it. The dev server watches the code
// and the content: an edit reloads the page by itself (Vite's full reload), so it is often warm again by the time the
// next job comes; a job waits for that load to finish and never draws a page that is half there. Jobs run one at a time.
// A caller that goes away (killed, timed out) ends its job at the next frame, and a frame that takes over FRAME_MS gives
// up the page, so neither holds the jobs behind it. Files the dev server only reads as it starts (STARTS_WITH) are
// looked at before each job, and a change restarts it.
// The server exits after --idle minutes with no job (default 30), which frees its render slot and memory.
// It listens on RENDER_PORT, else a port picked from the worktree's path (renderPort), and its dev server on that + 1000.
// why: code/2026-12-17-warm-render-server, code/2026-12-17-one-draw-stills, code/2026-12-21-warm-render-reload
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdirSync, openSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLIENT, launchChrome } from './serve.mjs';
import { startLab, takeOpt } from './lab-page.mjs';

/** The port a worktree's render server listens on: RENDER_PORT, else one picked from the worktree's path (worktrees side by side don't meet). */
export function renderPort() {
  if (process.env.RENDER_PORT) return Number(process.env.RENDER_PORT);
  return 5400 + (createHash('sha1').update(resolve(CLIENT).toLowerCase()).digest().readUInt16BE(0) % 400);
}

/** Chrome's flags for the real GPU (--gpu) or SwiftShader, the CPU renderer a cloud container has. */
export const glArgs = (gpu) => (gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']);

/** What a running dev server goes on serving the old way after a change: the list of models, the kit's table, dealt lands. */
const STARTS_WITH = ['../../content/assets/models', '../../../tools/kit/kit.json', 'public/lands'].map((f) => resolve(CLIENT, f));
const startStamp = () => STARTS_WITH.map((f) => {
  try { const s = statSync(f); return s.isDirectory() ? readdirSync(f).map((n) => (/lands$/.test(f) ? `${n}${statSync(resolve(f, n)).mtimeMs}` : n)).join() : s.mtimeMs; } catch { return ''; }
}).join('|');
/** The longest one frame may take. */
const FRAME_MS = 8 * 60e3;
/** A promise that fails after ms, so a page that has stopped answering doesn't hold the server. */
const within = (ms, what, p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`${what} took over ${ms / 1000} s: page given up`)), ms); })]).finally(() => clearTimeout(t)); };

const here = dirname(fileURLToPath(import.meta.url));

/** The game page's query for a load key. */
const pageQuery = ({ shot, cam, mood, qs }) => `shot=${shot}&cam=${cam}${mood ? `&mood=${mood}` : ''}${qs ? `&${qs}` : ''}`;

/**
 * Starts a dev server on devPort (or uses devUrl) and one headless Chrome page. Returns run(job, line), which loads the
 * job's page unless it already is and renders its stations, calling line() with each result, and close().
 * A job: {shot, cam, mood, qs, size: [w, h], settle, stations: [{file, x, y, ux, uy, caption}]}: at each station seats 0
 * and 1 stand side by side across (x, y) (sim u) facing (ux, uy), the camera snapped to them, `settle` frames are drawn
 * (default 1) and the last is saved to file. `log` gets the page's errors.
 */
export async function openRenderer({ gpu = false, devPort = 5296, devUrl = '', renderSlot = true, log = console.log, onLost = () => {} } = {}) {
  const open = () => (devUrl ? { url: (qs) => `${devUrl}/index.html${qs ? `?${qs}` : ''}`, stop: () => {} } : startLab('index', devPort, 'DEV_URL'));
  let lab = await open(), stamp = startStamp();
  let browser;
  try { browser = await launchChrome({ headless: true, protocolTimeout: 900000, args: glArgs(gpu), renderSlot }); } catch (e) { lab.stop(); throw e; }
  let page, key = '', moved = false, size = '', lastNav = 0, loads = 0, crashed = '';
  // a page that dies (the renderer is killed when memory runs out) never sets __ready: without this settled() waits out its
  // 15 minutes. The next job opens a fresh page.
  const openPage = async () => {
    const p = await browser.newPage();
    p.on('pageerror', (e) => log('page error:', e.message));
    p.on('console', (m) => { if (m.type() === 'error') log('console error:', m.text().slice(0, 400)); });
    p.on('framenavigated', (f) => { if (f === p.mainFrame()) { lastNav = Date.now(); loads++; } });
    p.on('error', (e) => { if (p === page) { crashed = `crashed: ${e.message}`; key = ''; log('page lost:', crashed); } });
    page = p; crashed = ''; key = ''; size = '';
  };
  await openPage();
  browser.on('disconnected', () => { crashed = 'Chrome closed'; key = ''; onLost('Chrome closed'); });

  /** Waits until the page is loaded and has been still for a moment (an edit can set off several reloads in a row). */
  const settled = async () => {
    for (;;) {
      const n = loads;
      if (crashed) throw new Error(`the page was lost (${crashed})`);
      let watch;
      try { await Promise.race([
        page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 900000, polling: 1000 }),
        new Promise((_, no) => { watch = setInterval(() => { if (crashed) no(new Error(`the page was lost (${crashed})`)); }, 1000); }),
      ]); } finally { clearInterval(watch); }
      const err = await page.evaluate(() => window.__error);
      if (err) throw new Error(`the page failed to load: ${err}`);
      if (Date.now() - lastNav < 1500) await new Promise((r) => setTimeout(r, 1500));
      if (n === loads) return;   // (else it reloaded while we waited: wait for that load)
    }
  };
  const caption = () => page.evaluate(() => {
    if (document.getElementById('walk-caption')) return;
    const c = document.createElement('div');
    c.id = 'walk-caption';
    Object.assign(c.style, { position: 'fixed', left: '12px', top: '12px', padding: '6px 10px', background: 'rgba(0,0,0,0.6)', color: '#fff', font: '20px monospace', zIndex: '99', pointerEvents: 'none' });
    document.body.append(c);
  });
  /** Brings the page to this query and size, loaded and still. */
  const ready = async (k, [w, h]) => {
    if (crashed && !/Chrome closed/.test(crashed)) { try { await Promise.race([page.close(), new Promise((r) => setTimeout(r, 10000))]); } catch { /* gone */ } await openPage(); }
    const now = startStamp();
    if (now !== stamp && !devUrl) {
      log('models, the kit or the lands changed: restarting the dev server');
      stamp = now; key = ''; lab.stop();
      for (let i = 0; ; i++) try { lab = await open(); break; } catch (e) { if (i >= 20) throw e; await new Promise((r) => setTimeout(r, 500)); }   // (the port takes a moment to come free)
    }
    const sz = `${w}x${h}`;
    if (sz !== size) { await page.setViewport({ width: w, height: h }); size = sz; }
    if (k !== key) {
      log('loading', k);
      key = k; moved = false;
      // drop the old page first: its scene, textures and GPU memory are held while the new one loads, and two rooms at
      // once ran a small container out of memory (the page died and the job hung, #268)
      try { await page.goto('about:blank', { timeout: 60000 }); } catch { /* the load below says what is wrong */ }
      try { await page.goto(lab.url(k), { waitUntil: 'load', timeout: 300000 }); } catch (e) { key = ''; throw e; }
    }
    try { await settled(); } catch (e) { key = ''; throw e; }   // a failed load is tried afresh by the next job
  };
  const station = (st, settle) => page.evaluate(async (x, y, ux, uy, caption, settle) => {
    const { world, view } = window.wizardSim, b = world.bodies;
    const face = ((Math.atan2(uy, ux) / (2 * Math.PI)) % 1 + 1) % 1;
    // side by side across the heading, 1.2 u either side of the path
    const side = [[-uy * 1.2, ux * 1.2], [uy * 1.2, -ux * 1.2]];
    for (let s = 0; s < 2; s++) { b.x[s] = x + side[s][0]; b.y[s] = y + side[s][1]; b.face[s] = face; }
    view.beforeStep(world);   // the drawn position is the new one, not eased from the last frame
    view.camera.reset();
    // a jump, not a walk: the ground cache bakes the whole view in the first draw, not 6 tiles a frame, and the fades
    // (walls opening round the wizards) land in it whole, the draw taking a second as having passed: one draw gives
    // the picture six used to
    view.ground.budget = 1e9;
    view.lastDraw = performance.now() - 1000;
    document.getElementById('walk-caption').textContent = caption;
    for (let f = 0; f < settle; f++) { view.draw(world, 1, performance.now()); await new Promise((r) => setTimeout(r, 60)); }
  }, st.x, st.y, st.ux, st.uy, st.caption ?? '', settle);

  /** In the page: draws the frame a picture is taken of. `at` stands seats 0 and 1 at sim (x, y) facing deg; `on` steps the shot on first; `clock` is a film's time, ms; `dry` does all but the drawing, which asks for the models without the wait. */
  const drawStill = ({ at, on, clock, dry }) => {
    const { world, view } = window.wizardSim;
    if (at) {
      const [x, y, deg = 270] = at, a = (deg * Math.PI) / 180, b = world.bodies;
      for (let s = 0; s < 2; s++) { const side = s ? 1.2 : -1.2; b.x[s] = x - Math.sin(a) * side; b.y[s] = y + Math.cos(a) * side; b.face[s] = ((deg / 360) % 1 + 1) % 1; }
      view.beforeStep(world); view.camera.reset();
    }
    if (on) { if (!window.__advance) throw new Error('this shot stands still: no frames to film'); window.__advance(on, true); }
    if (clock === undefined) view.lastDraw = performance.now() - 1000;   // (what eases has had its second: as in station())
    view.opts.noRender = !!dry;
    try { view.draw(world, 0, clock ?? performance.now()); } finally { view.opts.noRender = false; }
  };
  /** Models a shot is the first to need are fetched when it is drawn, so: until nothing is on its way. */
  const quiet = (p) => p.waitForNetworkIdle({ idleTime: 400, timeout: 60000 }).catch(() => log('files were still on their way after 60 s'));

  /**
   * Pictures of shots: {stills: [{file, q, size, at, frames, step}], sheet}. q is a shot page's query. The page is loaded for the
   * first and stages the others itself where it can (main3d.ts __stage), so shots of one room cost one load. `frames`
   * saves so many, `step` ticks apart (file with -000 and so on before its ending); `sheet` gets them all as one picture.
   */
  const stills = async (job, line, gone) => {
    const t0 = Date.now(), todo = [...job.stills];
    const names = (st) => Array.from({ length: st.frames ?? 1 }, (_, k) => (st.frames > 1 ? st.file.replace(/(\.\w+)$/, `-${String(k).padStart(3, '0')}$1`) : st.file));
    // (the ground's cache costs more to fill for a new place than one picture saves by it; a film's frames share it)
    const queryOf = (st) => (st.frames > 1 || /groundbake=/.test(st.q) ? st.q : `${st.q}&groundbake=0`);
    /** Takes the first shot off the list that the page can stage as it stands, else the first, and loads it. */
    const next = async () => {
      if (key && !crashed && startStamp() === stamp) {
        await ready(key, todo[0].size);
        const n0 = loads;
        moved = true;
        for (const [i, st] of todo.entries()) if (await within(FRAME_MS, 'staging', page.evaluate((to) => window.__stage?.(to) ?? false, queryOf(st)))) { todo.splice(i, 1); await ready(key, st.size); return { st, n0 }; }
      }
      const st = todo[0], t = Date.now();
      key = ''; await ready(queryOf(st), st.size);
      line({ loaded: true, loadS: Math.round((Date.now() - t) / 1000) });
      todo.shift();
      return { st, n0: loads };
    };
    const picture = async (st, n0) => {
      await page.evaluate(() => document.getElementById('walk-caption')?.remove());
      for (const draw of [{ at: st.at, dry: true }, { dry: true }]) { await within(FRAME_MS, 'a frame', page.evaluate(drawStill, draw)); await quiet(page); }
      const files = names(st), start = await page.evaluate(() => performance.now()), step = st.step ?? 2;
      for (const [k, file] of files.entries()) {
        if (gone()) return;
        // (a film's frames on the sim's clock, however long each takes to draw)
        await within(FRAME_MS, 'a frame', page.evaluate(drawStill, files.length > 1 ? { on: k ? step : 0, clock: start + (k * step * 1000) / 60 } : {}));
        await within(FRAME_MS, 'a picture', page.screenshot({ path: file, ...(/\.jpe?g$/.test(file) ? { type: 'jpeg', quality: 92 } : {}) }));
      }
      if (loads !== n0) throw new Error('navigated during the frame');
    };
    for (const st of todo) mkdirSync(dirname(resolve(st.file)), { recursive: true });
    for (let tries = 0; todo.length && !gone(); ) {
      const t1 = Date.now();
      let at = null;
      try {
        at = await next();
        await picture(at.st, at.n0);
        tries = 0;
        line({ frame: at.st.file, frames: names(at.st).length, ms: Date.now() - t1 });
      } catch (e) {
        if (/given up/.test(e.message)) { crashed = e.message; key = ''; }
        if (tries++ >= 3 || !/context was destroyed|detached|Cannot find context|navigat|wizardSim/i.test(e.message)) throw new Error(`${at ? `${at.st.file}: ` : ''}${e.message}`);
        if (at) todo.unshift(at.st);
        log('the page reloaded during a frame; waiting for it'); await settled();
      }
    }
    if (gone()) return;
    const made = job.stills.flatMap(names);
    if (job.sheet) { await contactSheet(made, job.sheet); line({ frame: job.sheet, sheet: true, ms: 0 }); }
    line({ done: true, frames: made.length, s: Math.round((Date.now() - t0) / 1000) });
  };
  /** The pictures side by side with their names, as one JPEG. */
  const contactSheet = async (files, out) => {
    const cols = Math.ceil(Math.sqrt(files.length)), w = Math.min(640, Math.floor(1920 / cols)), p = await browser.newPage();
    try {
      await p.setViewport({ width: cols * w, height: 600 });
      const cell = (f) => `<figure><img src="data:image/${/png$/.test(f) ? 'png' : 'jpeg'};base64,${readFileSync(f).toString('base64')}"><figcaption>${basename(f).replace(/\.\w+$/, '')}</figcaption></figure>`;
      await p.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px);background:#111}figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:4px;top:4px;padding:1px 5px;background:#000a;color:#fff;font:13px monospace}</style>${files.map(cell).join('')}`, { waitUntil: 'load' });
      await p.screenshot({ path: out, type: 'jpeg', quality: 88, fullPage: true });
    } finally { await p.close(); await page.bringToFront().catch(() => {}); }
  };

  /** Renders a job's stations, calling line() with {loaded, loadS}, each {frame, ms} and a last {done, frames, s}. `gone()`: nobody waits for it any more. */
  const run = async (job, line, gone = () => false) => {
    if (job.stills) return stills(job, line, gone);
    const t0 = Date.now();
    if (moved) key = '';   // (the page's world is another shot's by now, whatever it was loaded for)
    await ready(pageQuery(job), job.size);
    await caption();
    line({ loaded: true, loadS: Math.round((Date.now() - t0) / 1000) });
    let n = 0;
    for (const st of job.stations) {
      if (gone()) return;
      mkdirSync(dirname(resolve(st.file)), { recursive: true });
      const t1 = Date.now();
      for (let tries = 0; ; tries++) {
        try {
          const n0 = loads;
          await within(FRAME_MS, 'a frame', station(st, job.settle ?? 1)); await page.screenshot({ path: st.file });
          if (loads === n0) break;
          throw new Error('navigated during the frame');   // a reload between the draws and the shot: take it again
        } catch (e) {
          if (/given up/.test(e.message)) { crashed = e.message; key = ''; }
          // the page reloaded under us (an edit): wait for the new load and take the frame again
          if (tries >= 3 || !/context was destroyed|detached|Cannot find context|navigat|wizardSim/i.test(e.message)) throw e;
          log('the page reloaded during a frame; waiting for it'); await settled(); await caption();
        }
      }
      n++;
      line({ frame: st.file, ms: Date.now() - t1 });
    }
    line({ done: true, frames: n, s: Math.round((Date.now() - t0) / 1000) });
  };
  const close = async () => { try { await browser.close(); } catch { /* gone */ } lab.stop(); };
  return { run, close, status: () => ({ ready: key !== '', key }) };
}

/** Sends a job to this worktree's render server, starting it first if none answers; calls show() with each line and blocks until it is done. */
export async function viaServer(job, show, gpu = false) {
  const port = renderPort(), base = `http://127.0.0.1:${port}`;
  const status = () => fetch(`${base}/status`, { signal: AbortSignal.timeout(5000) }).then((r) => r.json()).catch(() => null);
  let s = await status();
  if (s && resolve(s.root) !== resolve(CLIENT)) throw new Error(`the render server on ${port} serves another worktree (${s.root}); set RENDER_PORT to a free port`);
  for (let i = 0; i < 240 && s?.stopping; i++) { await new Promise((r) => setTimeout(r, 250)); s = await status(); }
  if (s && s.gpu !== gpu) {
    console.log(`the render server runs ${s.gpu ? 'on the GPU' : 'on SwiftShader'}: restarting it ${gpu ? 'on the GPU' : 'on SwiftShader'}`);
    await fetch(`${base}/stop`, { method: 'POST' }).catch(() => {});
    for (let i = 0; i < 240 && (await status()); i++) await new Promise((r) => setTimeout(r, 250));
    if (await status()) throw new Error(`the render server on ${port} didn't stop in 60 s; stop it (POST /stop) or set RENDER_PORT`);
    s = null;
  }
  if (!s) {
    const logFile = resolve('shots/render-server.log');
    mkdirSync(dirname(logFile), { recursive: true });
    const fd = openSync(logFile, 'a');
    const child = spawn(process.execPath, [join(here, 'render-server.mjs'), ...(gpu ? ['--gpu'] : [])], { detached: true, windowsHide: true, stdio: ['ignore', fd, fd], cwd: resolve(here, '..'), env: { ...process.env, RENDER_PORT: String(port) } });
    child.unref();
    console.log(`started the render server (pid ${child.pid}, port ${port}, log ${logFile}); it stays up for later runs and exits after 30 min idle`);
    for (let i = 0; i < 240 && !(s = await status()); i++) {
      // (another run may have started one at the same moment: this one then exits, and that one answers)
      if (child.exitCode !== null) { await new Promise((r) => setTimeout(r, 5000)); if ((s = await status())) break; throw new Error(`the render server exited at once; see ${logFile}`); }
      await new Promise((r) => setTimeout(r, 500));
    }
    if (!s) throw new Error(`the render server didn't answer in 2 min; see ${logFile}`);
  }
  const res = await fetch(`${base}/render`, { method: 'POST', body: JSON.stringify(job), headers: { 'content-type': 'application/json' } });
  if (!res.ok) throw new Error(`render server: ${res.status} ${await res.text()}`);
  let buf = '', done = false;
  const text = new TextDecoder();
  for await (const chunk of res.body) {
    buf += text.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { const o = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); show(o); done ||= !!o.done; }
  }
  if (!done) throw new Error('the render server closed the job before it was done (see shots/render-server.log)');
}

async function main() {
  const args = process.argv.slice(2);
  const gpu = args.includes('--gpu');
  const port = Number(takeOpt(args, 'port', '')) || renderPort();
  const idleMin = Number(takeOpt(args, 'idle', '30'));
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  const r = await openRenderer({ gpu, devPort: Number(process.env.DEV_PORT) || port + 1000, log, onLost: (why) => { if (!closing) void quit(why); } });
  let busy = Promise.resolve(), idleTimer = null, jobs = 0, closing = false;
  const quit = async (why) => { closing = true; log(`stopping: ${why}`); await r.close(); process.exit(0); };
  const touch = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => { if (!jobs) void quit(`idle ${idleMin} min`); }, idleMin * 60e3); };
  touch();
  const server = createServer((req, res) => {
    touch();
    const json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.method === 'GET' && req.url === '/status') return json(200, { ...r.status(), root: resolve(CLIENT), gpu, pid: process.pid, stopping: closing });
    if (req.method === 'POST' && req.url === '/stop') { closing = true; json(200, { stopping: true }); setTimeout(() => quit('asked to stop'), 50); return; }
    if (req.method === 'POST' && req.url === '/render') {
      let body = '';
      req.on('data', (d) => { body += d; });
      req.on('end', () => {
        let job;
        try { job = JSON.parse(body); } catch { return json(400, { error: 'bad JSON' }); }
        res.writeHead(200, { 'content-type': 'application/x-ndjson' });
        const line = (o) => res.write(JSON.stringify(o) + '\n');
        // a line every 20 s while it waits or loads, so the caller's fetch never times out between frames
        line({ queued: true });
        const beat = setInterval(() => line({ wait: true }), 20e3);
        jobs++;
        let left = false;
        res.on('close', () => { left = !res.writableFinished; });
        busy = busy.then(() => { if (left) return; log(`job: ${(job.stills ?? job.stations).length} pictures`); return r.run(job, line, () => left); })
          .catch((e) => { log('job failed:', e.message); line({ error: e.message }); })
          .finally(() => { clearInterval(beat); jobs--; res.end(); touch(); });
      });
      return;
    }
    json(404, { error: 'GET /status, POST /render, POST /stop' });
  });
  server.on('error', (e) => { log(`can't listen on ${port}: ${e.message}`); void quit('no port'); });
  server.listen(port, '127.0.0.1', () => log(`render server for ${resolve(CLIENT)} on http://127.0.0.1:${port} (${gpu ? 'GPU' : 'SwiftShader'}; idle exit ${idleMin} min)`));
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => quit(s));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
