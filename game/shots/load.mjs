import http from 'node:http'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { join, extname } from 'node:path';
const { launchChrome } = await import('../scripts/serve.mjs');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const serve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { const f = join(dir, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0, '127.0.0.1', () => ok(s)); });
const S = { old: await serve('shots/dist-old'), new: await serve('packages/client/dist') }; let b;
try {
  b = await launchChrome({ headless: true, protocolTimeout: 600000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const k of ['old', 'new', 'new', 'old']) { const p = await b.newPage(); await p.setViewport({ width: 640, height: 400 }); await p.goto(`http://localhost:${S[k].address().port}/index.html?shot=opening-start`, { timeout: 180000 }); await p.waitForFunction('window.__ready === true || !!window.__error', { timeout: 300000, polling: 500 }); const t = await p.evaluate(() => { const x = window.wizardSim.view.kit.timings; return { ...x }; }); console.log(k, Object.entries(t).map(([a, v]) => `${a} ${Math.round(v)}`).join('  ')); await p.close(); }
} finally { await b?.close(); for (const s of Object.values(S)) { s.closeAllConnections(); s.close(); } }
