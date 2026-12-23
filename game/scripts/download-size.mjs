// What a first visit downloads: opens the built game with an empty cache, notes every file it asks for until the room is
// playable, and adds up their sizes as GitHub Pages sends them (text gzipped, the rest as it is).
// Usage (after npm run build): node scripts/download-size.mjs [--room opening] [--query "join=new"] [--top 40] [--json file]
// (--query without --room measures that page alone, such as the lobby, 15 s after it opens)
// why: code/2026-12-23-smaller-download
import { readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { CLIENT, ROOT, launchChrome, startPreview } from './serve.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const query = arg('query', ''), room = arg('room', query ? '' : 'opening'), top = Number(arg('top', 40)), json = arg('json');
/** The types GitHub Pages compresses on the way out. */
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.wasm', '.txt']);

const stop = await startPreview();
const browser = await launchChrome({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const seen = new Map();
try {
  const p = await browser.newPage();
  await p.setCacheEnabled(true);
  p.on('request', (r) => { const u = new URL(r.url()); if (u.protocol !== 'blob:' && u.origin === new URL(ROOT).origin && !seen.has(u.pathname)) seen.set(u.pathname, 0); });
  await p.goto(`${ROOT}${query || room ? `?${query || 'norehearse=1'}` : ''}${room ? `#${room}` : ''}`);
  if (room) {
    await p.waitForFunction(() => !!window.wizardSim, { timeout: 600000, polling: 500 });
    await p.waitForFunction(() => !window.wizardSim.view.busy, { timeout: 600000, polling: 500 });
  } else await new Promise((r) => setTimeout(r, 15000));
} finally { await browser.close(); stop(); }

const rows = [];
for (const path of seen.keys()) {
  const file = path === '/' ? 'index.html' : decodeURIComponent(path.slice(1));
  let b; try { b = readFileSync(join(CLIENT, 'dist', file)); } catch { console.warn(`not in dist: ${path}`); continue; }
  const ext = extname(file);
  rows.push({ file: file.replace(/^assets\//, ''), ext, raw: b.length, sent: TEXT.has(ext) ? gzipSync(b, { level: 6 }).length : b.length });
}
rows.sort((a, b) => b.sent - a.sent);
const mb = (n) => (n / 1e6).toFixed(2).padStart(7);
const byExt = {};
for (const r of rows) { const e = (byExt[r.ext] ??= { n: 0, raw: 0, sent: 0 }); e.n++; e.raw += r.raw; e.sent += r.sent; }
console.log(`first visit, ${room || query}: ${rows.length} files`);
console.log('   sent     raw  files');
for (const [e, s] of Object.entries(byExt).sort((a, b) => b[1].sent - a[1].sent)) console.log(`${mb(s.sent)} ${mb(s.raw)}  ${String(s.n).padStart(4)}  ${e}`);
const total = rows.reduce((n, r) => n + r.sent, 0);
console.log(`${mb(total)} MB in all`);
for (const r of rows.slice(0, top)) console.log(`${mb(r.sent)} ${mb(r.raw)}  ${r.file}`);
// what the lobby fetches ahead for this room (dist/game-files.json), against what the game asked for
if (room) {
  const list = JSON.parse(readFileSync(join(CLIENT, 'dist/game-files.json'), 'utf8')), ahead = new Set([...list.all, ...(list.rooms[room] ?? [])].map((f) => f.replace(/^assets\//, '')));
  const late = rows.filter((r) => !ahead.has(r.file)), sum = (l) => l.reduce((n, r) => n + r.sent, 0);
  console.log(`the lobby fetches ${mb(sum(rows) - sum(late)).trim()} MB of it ahead; left for Start: ${late.length} files, ${mb(sum(late)).trim()} MB (${late.slice(0, 5).map((r) => r.file).join(', ')})`);
}
if (json) writeFileSync(json, JSON.stringify(rows, null, 1));
