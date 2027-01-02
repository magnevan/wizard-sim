// What stops the game after the infirmary's Life source is freed (#888): cuts the thorns in a built client, plays on with nobody at the
// controls, and lists every frame over --over ms with what took its time: graphics calls, slow single draws, new programs, people who came unready.
// usage: node scripts/life-freezes.mjs --dist <built client> [--secs 90] [--over 120] [--loads 1] [--soft]
import { createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import { extname, join } from 'node:path';
import { launchChrome } from './serve.mjs';

const val = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; }, soft = process.argv.includes('--soft');
const dist = val('dist', 'packages/client/dist'), secs = Number(val('secs', 90)), over = Number(val('over', 120)), loads = Number(val('loads', 1));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = await new Promise((ok) => { const s = http.createServer((q, r) => {
  const f = join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1', () => ok(s)); });

/** In the page, before the game: the time each kind of graphics call takes, summed up between two looks. */
function timeCalls() {
  const P = WebGL2RenderingContext.prototype, sum = (window.__calls = new Map());
  for (const k of Object.getOwnPropertyNames(P)) {
    const d = Object.getOwnPropertyDescriptor(P, k); if (typeof d.value !== 'function') continue;
    const was = d.value; P[k] = function (...a) { const t = performance.now(), z = was.apply(this, a), ms = performance.now() - t; if (ms > 0.2) sum.set(k, (sum.get(k) ?? 0) + ms); return z; };
  }
}

async function play(secs, over) {
  const g = window.wizardSim, r = g.view.renderer, b = g.world.bodies, out = [], known = new Set(r.info.programs.map((p) => p.id)), draws = [], drawn = new WeakSet();
  const named = (o, m) => { const up = []; for (let a = o; a && up.length < 5; a = a.parent) up.push(a.name || a.type); return `${m?.name || m?.type} on ${up.join(' < ')}`; };
  const rb = r.renderBufferDirect; let first = [];
  r.renderBufferDirect = function (cam, sc, geo, mat, o, gr) { const t = performance.now(), z = rb.call(this, cam, sc, geo, mat, o, gr), ms = performance.now() - t; if (ms > 15) draws.push(`${ms.toFixed(0)} ms ${named(o, mat)}`); if (!drawn.has(mat)) { drawn.add(mat); first.push(named(o, mat)); } return z; };
  window.__calls.clear();
  const t0 = performance.now(), start = g.world.clock[0]; let last = t0, cutAt = 0, frames = 0;
  while (performance.now() - t0 < secs * 1000) {
    await new Promise((ok) => requestAnimationFrame(ok)); frames++;
    const now = performance.now(), ms = now - last; last = now;
    const fresh = r.info.programs.filter((p) => !known.has(p.id)); for (const p of fresh) known.add(p.id);
    if (ms > over) out.push({ at: ((now - t0) / 1000).toFixed(1), cut: cutAt ? ((now - cutAt) / 1000).toFixed(1) : '-', ms: Math.round(ms), calls: [...window.__calls].filter(([, v]) => v > 5).sort((p, q) => q[1] - p[1]).slice(0, 5).map(([k, v]) => `${k} ${v.toFixed(0)}`), draws: draws.slice(0, 6), fresh: fresh.map((p) => `${p.name} ${String(p.cacheKey).length}`), early: [...(g.view.newcomers?.early ?? [])].slice(0, 5), first: first.slice(0, 12), phases: [...(g.world.inf?.phase ?? [])].join('') });
    else if (fresh.length) out.push({ at: ((now - t0) / 1000).toFixed(1), cut: cutAt ? ((now - cutAt) / 1000).toFixed(1) : '-', ms: Math.round(ms), fresh: fresh.map((p) => p.name) });
    draws.length = 0; first = []; window.__calls.clear();
    b.hp[0] = b.maxHp[0];
    // (the thorns are bodies: 9 is theirs)
    if (now - t0 > 5000) for (let i = 4; i < b.kind.length; i++) if (b.kind[i] && b.arch[i] === 9) { b.hp[i] = 0; cutAt ||= now; }
  }
  return { out, cut: !!cutAt, frames, ticks: g.world.clock[0] - start, phases: [...(g.world.inf?.phase ?? [])].join('') };
}

const browser = await launchChrome({ headless: true, protocolTimeout: 1800000, args: soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding'] });
try {
  for (let load = 0; load < loads; load++) {
    const p = await browser.newPage(); p.on('pageerror', (e) => console.log('page error:', e.message));
    await p.setViewport(soft ? { width: 640, height: 400 } : { width: 1920, height: 1080 });
    await p.evaluateOnNewDocument(timeCalls);
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html?at=infirmary${soft ? '&shadows=low&msaa=0' : ''}#opening`, { timeout: 180000 });
    await p.waitForFunction(() => !!window.wizardSim && !window.wizardSim.view.busy, { timeout: 900000, polling: 200 });
    const o = await p.evaluate(play, secs, over);
    console.log(`load ${load + 1}: ${o.frames} frames, ${o.ticks} ticks, patients ${o.phases}`);
    if (!o.cut) { console.log('no thorns were there to cut, so this says nothing'); process.exitCode = 1; }
    for (const f of o.out) console.log(JSON.stringify(f));
    await p.close();
  }
} finally { await browser.close(); server.close(); }
