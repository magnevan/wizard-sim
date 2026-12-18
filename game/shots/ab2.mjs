// usage: node shots/ab2.mjs <oldDist> <newDist> <spots> <outdir> [query] : two builds in two tabs of one browser, timed in turn, and their pictures
import http from 'node:http'; import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs'; import { join, extname } from 'node:path';
const { launchChrome } = await import('../scripts/serve.mjs');
const [oldD, newD, sp, outD, query = ''] = process.argv.slice(2); mkdirSync(outD, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2' };
const serve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { const f = join(dir, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0, '127.0.0.1', () => ok(s)); });
const S = [await serve(oldD), await serve(newD)];
const paths = JSON.parse(readFileSync('shots/paths3.json', 'utf8'));
let b;
try {
  b = await launchChrome({ headless: true, protocolTimeout: 1200000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const P = [];
  for (const s of S) { const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1200 }); p.on('pageerror', (e) => console.log('page error', e.message)); await p.goto(`http://localhost:${s.address().port}/index.html?shot=opening-start${query}`, { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__ready === true || !!window.__error', { timeout: 900000, polling: 500 }); await p.evaluate(async () => { const v = window.wizardSim.view; for (let i = 0; i < 1200; i++) { v.render(); if (!v.spells.stage.busy && v.renderer.info.render.triangles > 1000) break; await new Promise((ok) => setTimeout(ok, 50)); } }); const st = await p.evaluate(() => { const v = window.wizardSim.view; v.render(); return [v.spells.stage.busy, v.info.triangles]; }); console.log('loaded', st); P.push(p); }
  for (const n of sp.split(',')) {
    const at = paths[n[0]].points[Number(n.slice(2))], png = [];
    for (const [i, p] of P.entries()) { await p.bringToFront();
      const u = await p.evaluate(([x, y]) => { const W = window.wizardSim, v = W.view, w = W.world; for (const s of [0, 1]) { w.bodies.x[s] = x + 2 * s; w.bodies.y[s] = y + s; } v.beforeStep(w); v.camera.reset(); for (let i = 0; i < 60; i++) v.draw(w, 0, 100000 + i * 16); v.render(); return v.renderer.domElement.toDataURL('image/png'); }, at);
      writeFileSync(join(outD, `${n}-${i ? 'new' : 'old'}.png`), Buffer.from(u.split(',')[1], 'base64'));
    }
    const run = (p) => p.evaluate(() => { const v = window.wizardSim.view, g = v.renderer.getContext(), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); for (let i = 0; i < 4; i++) { v.render(); sync(); } let c = 0, f = 0; for (let i = 0; i < 12; i++) { const s = performance.now(); v.render(); c += performance.now() - s; sync(); f += performance.now() - s; } return [c / 12, f / 12]; });
    const R = []; for (let q = 0; q < 6; q++) { const r = []; for (const i of q % 2 ? [1, 0] : [0, 1]) { await P[i].bringToFront(); r[i] = await run(P[i]); }; R.push(r); }
    const m = (f) => R.reduce((s, r) => s + f(r), 0) / R.length, pm = (f) => { const a = m(f); return 2 * Math.sqrt(R.reduce((s, r) => s + (f(r) - a) ** 2, 0) / (R.length - 1) / R.length); };
    const d = (r) => r[0][1] - r[1][1], c = (r) => r[0][0] - r[1][0];
    console.log(`${n}  frame old ${m((r) => r[0][1]).toFixed(1)} new ${m((r) => r[1][1]).toFixed(1)} saved ${d && m(d).toFixed(1)}±${pm(d).toFixed(1)} (${(100 * m(d) / m((r) => r[0][1])).toFixed(0)}%)  script old ${m((r) => r[0][0]).toFixed(1)} saved ${m(c).toFixed(2)}±${pm(c).toFixed(2)}`);
  }
} finally { await b?.close(); for (const s of S) { s.closeAllConnections(); s.close(); } }
