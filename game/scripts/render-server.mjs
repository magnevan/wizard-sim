// usage: node scripts/render-server.mjs [--gpu] [--port N] [--idle 30]   (npm run render:serve; walk-film --warm starts it for you)
// The warm render server: one dev server and one headless Chrome page that keep the room loaded between renders, so a
// still costs its own frames and not a fresh server, browser and map load (the opening's load is about two minutes on a
// cloud container's CPU renderer). Scripts send it jobs over HTTP on 127.0.0.1:
//   POST /render  a job (see openRenderer's run): renders each station and answers as it goes, one JSON line per frame
//                 ({frame, ms}) and a last {done, frames, s} (or {error}); the request stays open until the job is done,
//                 so the caller blocks on it: no sleeping, no polling.
//   GET  /status  {ready, root, gpu, key, pid}: whether a page is loaded, and which worktree and renderer it serves.
//   POST /stop    closes Chrome and the dev server and exits.
// The page is loaded for a key (shot, cam, mood, qs): a job with another key reloads it. The dev server watches the code
// and the content: an edit reloads the page by itself (Vite's full reload), so it is often warm again by the time the
// next job comes; a job waits for that load to finish and never draws a page that is half there. Jobs run one at a time.
// The server exits after --idle minutes with no job (default 30), which frees its render slot and memory.
// It listens on RENDER_PORT, else a port picked from the worktree's path (renderPort), and its dev server on that + 1000.
// why: code/2026-12-17-warm-render-server, code/2026-12-17-one-draw-stills, code/2026-12-21-warm-render-reload
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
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
  const lab = devUrl ? { url: (qs) => `${devUrl}/index.html${qs ? `?${qs}` : ''}`, stop: () => {} } : await startLab('index', devPort, 'DEV_URL');
  let browser;
  try { browser = await launchChrome({ headless: true, protocolTimeout: 900000, args: glArgs(gpu), renderSlot }); } catch (e) { lab.stop(); throw e; }
  let page, key = '', size = '', lastNav = 0, loads = 0, crashed = '';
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
  const ready = async (job) => {
    if (crashed && !/Chrome closed/.test(crashed)) { try { await Promise.race([page.close(), new Promise((r) => setTimeout(r, 10000))]); } catch { /* gone */ } await openPage(); }
    const k = pageQuery(job), sz = job.size.join('x');
    if (sz !== size) { await page.setViewport({ width: job.size[0], height: job.size[1] }); size = sz; }
    if (k !== key) {
      log('loading', k);
      key = k;
      // drop the old page first: its scene, textures and GPU memory are held while the new one loads, and two rooms at
      // once ran a small container out of memory (the page died and the job hung, #268)
      try { await page.goto('about:blank', { timeout: 60000 }); } catch { /* the load below says what is wrong */ }
      try { await page.goto(lab.url(k), { waitUntil: 'load', timeout: 300000 }); } catch (e) { key = ''; throw e; }
    }
    try { await settled(); } catch (e) { key = ''; throw e; }   // a failed load is tried afresh by the next job
    await caption();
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

  /** Renders a job's stations, calling line() with {loaded, loadS}, each {frame, ms} and a last {done, frames, s}. */
  const run = async (job, line) => {
    const t0 = Date.now();
    await ready(job);
    line({ loaded: true, loadS: Math.round((Date.now() - t0) / 1000) });
    let n = 0;
    for (const st of job.stations) {
      mkdirSync(dirname(resolve(st.file)), { recursive: true });
      const t1 = Date.now();
      for (let tries = 0; ; tries++) {
        try {
          const n0 = loads;
          await station(st, job.settle ?? 1); await page.screenshot({ path: st.file });
          if (loads === n0) break;
          throw new Error('navigated during the frame');   // a reload between the draws and the shot: take it again
        } catch (e) {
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
    if (req.method === 'GET' && req.url === '/status') return json(200, { ...r.status(), root: resolve(CLIENT), gpu, pid: process.pid });
    if (req.method === 'POST' && req.url === '/stop') { json(200, { stopping: true }); setTimeout(() => quit('asked to stop'), 50); return; }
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
        busy = busy.then(() => { log(`job: ${job.stations.length} frames`); return r.run(job, line); })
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
