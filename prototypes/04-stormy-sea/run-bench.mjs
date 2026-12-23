// node run-bench.mjs [the game folder] [--soft]
// Times today's water and the stormy sea in one headless Chrome of its own, from this folder. Closes only that Chrome.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { build } from './build.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), soft = process.argv.includes('--soft'), game = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(here, '../../game'));
await build(here, game);
const puppeteer = createRequire(path.join(game, 'package.json'))('puppeteer-core'), { findChrome } = await import(pathToFileURL(path.join(game, 'scripts/serve.mjs')).href);
const T = { html: 'text/html', js: 'text/javascript', jpg: 'image/jpeg', png: 'image/png' }, own = ['bench.html', 'sea.js', 'storm-sea.js', 'three.min.js', 'today.js', 'plate.jpg', 'mask.png'];
const srv = http.createServer((q, r) => { const f = q.url.split('?')[0].slice(1); if (!own.includes(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[f.split('.').pop()] }); fs.createReadStream(path.join(here, f)).pipe(r); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: soft ? ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
console.log('own Chrome, process', b.process()?.pid);
try { const p = await b.newPage(); let broken; const failed = new Promise((_, no) => { broken = no; }); p.on('pageerror', (e) => broken(e)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location()?.url ?? '')) broken(new Error(m.text())); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/bench.html${soft ? '?quick' : ''}`); await Promise.race([failed, p.waitForFunction(() => window.result, { timeout: 170000 })]); console.log(JSON.stringify(await p.evaluate(() => window.result), null, 1));
} finally { await b.close(); srv.close(); }
