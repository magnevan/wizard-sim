// node film.mjs out.jpg "weapon earth fire,arcane 150; shield ice cold,lightning 150 game" [--w 390 --h 520 --cols 4 --url ...]: stills of the
// page on one sheet, each a kind, a lead, the added elements (- for none), the tick to picture, and `game` for the game's height or `act` for a swing 20 ticks before.
// Needs serve.mjs running.
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { launchChrome } from '../../game/scripts/serve.mjs';
const [out, jobs, ...rest] = process.argv.slice(2), opt = (k, d) => { const i = rest.indexOf('--' + k); return i < 0 ? d : rest[i + 1]; };
const W = +opt('w', 390), H = +opt('h', 700), dir = mkdtempSync(tmpdir() + '/film-'), list = jobs.split(';').map((j) => j.trim().split(/\s+/)), cols = +opt('cols', 4);
const b = await launchChrome({ headless: true, protocolTimeout: 600000, args: ['--hide-scrollbars', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
p.on('console', (m) => { if (/error|warn/.test(m.type())) console.log(m.text().slice(0, 1500)); }); p.on('pageerror', (e) => console.log('PAGE', e.message)); p.on('requestfailed', (r) => console.log('FAILED', r.url()));
await p.setViewport({ width: W, height: H });
await p.goto(`${opt('url', 'http://localhost:5206')}/?film&${opt('q', '')}`);
await p.waitForFunction('window.ready', { timeout: 90000 });
if (opt('page', '')) await p.screenshot({ path: opt('page', '') });
await p.evaluate(() => { document.querySelector('nav').style.display = 'none'; });   // (every picture the same size)
await new Promise((r) => setTimeout(r, 300));
for (const [i, [kind, lead, add, at, ...more]] of list.entries()) {
  const jpg = await p.evaluate((k, l, a, n, near, act) => { window.set(k, l, a, near); if (act) { window.run(n - 20); window.act(); window.run(20); } else window.run(n); return window.grab(); }, kind, lead, add === '-' ? [] : add.split(','), +at, !more.includes('game'), more.includes('act'));
  writeFileSync(`${dir}/${String(i).padStart(3, '0')}.jpg`, Buffer.from(jpg, 'base64'));
}
await b.close();
spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', `${dir}/%03d.jpg`, '-vf', `tile=${cols}x${Math.ceil(list.length / cols)}`, '-frames:v', '1', '-q:v', '2', out], { stdio: 'inherit' });
