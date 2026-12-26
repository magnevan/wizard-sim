// node film.mjs out "look=fluid" [--ticks 40,50,60,75,90,120] [--w 900 --h 560] [--cols 3] [--stop 90]: stills of the page, on one sheet.
// Needs serve.mjs running.
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { launchChrome } from '../../game/scripts/serve.mjs';
const [out, query = '', ...rest] = process.argv.slice(2), opt = (k, d) => { const i = rest.indexOf('--' + k); return i < 0 ? d : rest[i + 1]; };
const ticks = opt('ticks', '40,48,60,80,100,130').split(',').map(Number), stop = Number(opt('stop', 1e9)), W = +opt('w', 900), H = +opt('h', 560), url = opt('url', 'http://localhost:5205');
const b = await launchChrome({ headless: true, protocolTimeout: 600000, args: ['--hide-scrollbars', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
p.on('console', (m) => { if (/error|warn/.test(m.type())) console.log(m.text().slice(0, 1500)); }); p.on('pageerror', (e) => console.log('PAGE', e.message));
await p.setViewport({ width: W, height: H });
await p.goto(`${url}/?film&${query}`);
await p.waitForFunction('window.ready', { timeout: 90000 });
mkdirSync(out, { recursive: true });
let at = 0; const t0 = Date.now();
for (const [i, t] of ticks.entries()) {
  const n = t - at, s = at < stop && t >= stop; at = t;
  await p.evaluate((n, s) => { if (s) window.setFire(false); window.run(n); }, n, s);
  writeFileSync(`${out}/${String(i).padStart(3, '0')}.jpg`, Buffer.from(await p.evaluate(() => window.grab()), 'base64'));
}
console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s');
await b.close();
const cols = +opt('cols', 3);
if (cols) spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', `${out}/%03d.jpg`, '-vf', `tile=${cols}x${Math.ceil(ticks.length / cols)}`, '-frames:v', '1', '-q:v', '3', `${out}/sheet.jpg`], { stdio: 'inherit' });
