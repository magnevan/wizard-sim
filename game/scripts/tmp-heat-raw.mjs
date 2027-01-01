// usage: node scripts/heat-map.mjs <room or land> [--at x,y] [--size 1920x1200] [--soft] [--dist packages/client/dist] [--out shots/heat] [--unweighted]
// Opens the game's own page (npm run build first), presses F8 and waits for the heat map (packages/client/src/heat-map.ts) to finish, then
// saves its four views as <out>/<room>-time.png, -paints.png, -draws.png and -tris.png and prints what a report of it would say. The lands of
// kept-lands/ are served too. It needs a graphics card with nothing else on it: --soft draws with SwiftShader, which shows that it
// works (small, some minutes) but whose times mean nothing.
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGunzip } from 'node:zlib';
import { launchChrome } from './serve.mjs';

const argv = process.argv.slice(2), val = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv.splice(i, 2)[1]; }, flag = (k) => { const i = argv.indexOf(`--${k}`); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const soft = flag('soft'), unweighted = flag('unweighted'), at = val('at', ''), out = val('out', 'shots/heat'), dist = val('dist', 'packages/client/dist'), [width, height] = val('size', soft ? '640x400' : '1920x1200').split('x').map(Number), [room] = argv;
if (!room) { console.error('see the usage at the top of scripts/heat-map.mjs'); process.exit(2); }
if (!existsSync(join(dist, 'index.html'))) { console.error(`no built client in ${dist}: npm run build`); process.exit(2); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const KEPT = join(dirname(fileURLToPath(import.meta.url)), '../kept-lands');
const server = http.createServer((q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = join(dist, path === '/' ? 'index.html' : path), kept = /lands[\\/](land\w+)\.json$/.exec(f), gz = kept && join(KEPT, `${kept[1]}.json.gz`);
  if (gz && existsSync(gz)) { r.writeHead(200, { 'content-type': 'application/json' }); createReadStream(gz).pipe(createGunzip()).pipe(r); return; }
  if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const args = soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
let browser;
try {
  browser = await launchChrome({ headless: true, protocolTimeout: 900000, args });
  mkdirSync(out, { recursive: true });
  const page = await browser.newPage(), wait = (js) => page.waitForFunction(js, { timeout: 900000, polling: 300 });
  page.on('pageerror', (e) => { console.log('page error:', e.message); process.exitCode = 1; });
  await page.setViewport({ width, height });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html${at ? `?at=here:${at}` : ''}#${room}`, { timeout: 180000 });
  await wait('window.wizardSim && wizardSim.view.ready && !wizardSim.view.busy');
  await new Promise((ok) => setTimeout(ok, 3000));   // (what hangs in the air, and the ground's cache)
  console.log(await page.evaluate(() => { const g = window.wizardSim.view.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'unknown card'; }));
  if (unweighted) {   // (there is nothing to set it on before F8 has loaded)
    await page.keyboard.press('F8'); await wait('window.wizardSim.heat?.open');
    await page.evaluate(() => { window.wizardSim.heat.weighed = false; }); await page.keyboard.press('F8'); await wait('!window.wizardSim.heat.open');
  }
  await page.keyboard.press('F8'); await wait('window.wizardSim.heat?.probe');
  await page.evaluate(() => {
    const P = window.wizardSim.heat.probe.constructor; window.HP = P; window.raw = []; const time = P.prototype.time;
    P.prototype.time = function (sq, done, leave) {
      const e = { s: typeof sq === 'string' ? sq : [sq.x, sq.y, sq.w, sq.h].map((x) => +x.toFixed(4)), l: leave?.size ? 1 : 0, t: performance.now(), ms: null, w: this.weight }; window.raw.push(e);
      return time.call(this, sq, (ms) => { e.ms = ms; done(ms); }, leave);
    };
  });
  await page.keyboard.press('F8'); await wait('!window.wizardSim.heat.open');
  const t0 = Date.now();
  await page.keyboard.press('F8');
  await wait('window.wizardSim.heat?.found?.done');
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const first = await page.evaluate(() => { const r = window.raw; window.raw = []; window.W = r.at(-1).w; return r; });
  // the same picture cut up otherwise: does a cut cost something of its own?
  const cuts = await page.evaluate(async (soft) => {
    const probe = new window.HP(window.wizardSim.heat.frozen), jobs = [];
    probe.weight = window.W;
    const grid = (c, r) => Array.from({ length: c * r }, (_, i) => ({ x: (i % c) / c, y: Math.floor(i / c) / r, w: 1 / c, h: 1 / r }));
    for (let i = 0; i < 20; i++) jobs.push('all');
    for (let r = 0; r < (soft ? 1 : 5); r++) for (const [c, q] of [[2, 2], [4, 3], [8, 5], [16, 10], [32, 20]]) {
      const g = grid(c, q), n = g.length; let step = Math.round(n * 0.382) | 1; const gcd = (a, b) => b ? gcd(b, a % b) : a; while (gcd(step, n) !== 1) step++;
      for (let i = 0; i < n; i++) { if (i % 8 === 0) jobs.push('none'); if (i % 24 === 0) jobs.push('all'); jobs.push(g[(i * step) % n]); }
    }
    let i = 0;
    while (i < jobs.length || probe.waiting) {
      probe.poll(); const t0 = performance.now();
      while (i < jobs.length && probe.waiting < 6 && performance.now() - t0 < 12) probe.time(jobs[i++], () => {});
      await new Promise(requestAnimationFrame);
    }
    probe.dispose(); return window.raw;
  }, soft);
  writeFileSync(join(out, `${room}-raw.json`), JSON.stringify({ first, cuts }));
  for (const [key, view] of [['1', 'time'], ['2', 'paints'], ['3', 'draws'], ['4', 'tris']]) { await page.keyboard.press(key); if (key === '4') await page.waitForFunction(() => window.wizardSim.heat.edges, { timeout: 120000 }); await page.screenshot({ path: join(out, `${room}-${view}.png`) }); }
  for (const [k, v] of await page.evaluate(() => window.wizardSim.heat.rows())) console.log(`${k}: ${v}`);
  await page.keyboard.press('F8');
  const after = await page.evaluate(() => ({ open: window.wizardSim.heat.open, gl: window.wizardSim.view.renderer.getContext().getError() }));
  if (after.open || after.gl) { console.error('it did not close cleanly:', after); process.exitCode = 1; }
} finally { await browser?.close(); server.close(); }
