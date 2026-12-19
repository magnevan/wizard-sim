// usage: node scripts/fade-cost.mjs [--room opening] [--at p13=287.8,11.1;p9=189.1,-0.5] [--soft] [--out file.json]
//        (npm run fade-cost -- ... ; it needs a build: npm run build)
// What the camera fader (client view3d/fade.ts) costs a frame at spots of a room, on the built client in headless
// Chrome: the party (every active seat) is stood at each spot (sim u), the view drawn until it settles, then the
// fader's own update is timed alone (the median of 8 blocks of 10 calls, with the targets and camera the last frame gave it);
// worst is its slowest call while the view settled (a first look at a piece pays for setting it up then).
// It also writes, a spot, what the fader decided: each faded piece (its index among the room's occluders), whether it
// takes the circle, and which of its volumes fade. Run it before and after a change to the fader and compare the two
// files: a faster fader must decide the same.
// Without --at it measures spots on the opening: the slow ones (p6, p7, p9, p13, p14 of tools/kit/scenes/opening.pins.json), three calm ones, and four where buildings fade.
// Serves dist/ with vite preview on PREVIEW_PORT (default 4196). The times are this machine's, now.
import { writeFileSync } from 'node:fs';

process.env.PREVIEW_PORT ??= '4196';
const { ROOT, launchChrome, startPreview } = await import('./serve.mjs');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf('--' + n); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = (n, d) => { const i = args.indexOf('--' + n); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const soft = flag('soft'), out = opt('out', ''), room = opt('room', 'opening');
const SHOT = { opening: 'opening-start', district: 'district', court: 'plaza' };
const PINS = 'p1=-24,-69.5;p6=-193.7,-55.8;p7=-165.2,-81.2;p9=189.1,-0.5;p10=148.4,102.5;p12=319.2,98.2;p13=287.8,11.1;p14=247,-150.9;gate=39,19;yard=-147,-51;battery=232,-119;court=-35,-60';
const spots = opt('at', PINS).split(';').map((s) => { const [n, xy] = s.split('='); return [n, xy.split(',').map(Number)]; });
if (!SHOT[room]) { console.log(`no shot for ${room}: one of ${Object.keys(SHOT).join(', ')}`); process.exit(1); }

const stop = await startPreview();
const res = {};
try {
  const gl = soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
  const browser = await launchChrome({ headless: true, protocolTimeout: 1800000, args: gl });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${ROOT}index.html?shot=${SHOT[room]}${soft ? '&shadows=low&msaa=0' : ''}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 1200000, polling: 500 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error(err);
  for (const [name, at] of spots) res[name] = await page.evaluate(measure, at);
  await browser.close();
} finally { stop(); }
console.log(`${'spot'.padEnd(6)}${'ms'.padStart(8)}${'(min)'.padStart(8)}${'worst'.padStart(8)}  faded`);
for (const [name, r] of Object.entries(res)) console.log(`${name.padEnd(6)}${r.ms.toFixed(2).padStart(8)}${r.min.toFixed(2).padStart(8)}${r.worst.toFixed(1).padStart(8)}  ${r.faded.map((f) => `${f.i}${f.hole ? 'o' : ''}${f.vols.length ? `[${f.vols}]` : ''}`).join(' ')}`);
if (out) writeFileSync(out, `${JSON.stringify(res, null, 1)}\n`);

/** In the page: stand the party at sim (x, y), draw till the view settles, then time the fader's update alone. */
function measure([x, y]) {
  const W = window.wizardSim, v = W.view, w = W.world, f = v.fader;
  const seats = []; for (let s = 0; s < w.seats.active.length; s++) if (w.seats.active[s]) seats.push(s);
  seats.forEach((s, k) => { w.bodies.x[s] = x + 2 * k; w.bodies.y[s] = y + k; });
  let last = null, worst = 0;
  const own = f.update;
  f.update = function (...a) { last = a; const s = performance.now(); const r = own.apply(this, a); worst = Math.max(worst, performance.now() - s); return r; };
  try {
    v.beforeStep(w);
    v.camera.reset();
    for (let i = 0; i < 30; i++) v.draw(w, 0, performance.now());
  } finally { f.update = own; }
  // timed in blocks of 10 (the page's clock is coarse, about 0.1 ms)
  const [cam, targets, , size] = last, times = [];
  for (let i = 0; i < 8; i++) { const s = performance.now(); for (let k = 0; k < 10; k++) f.update(cam, targets, 1 / 60, size); times.push((performance.now() - s) / 10); }
  times.sort((a, b) => a - b);
  // what it decided, settled: a piece by its index among the occluders
  const index = new Map(v.kit.occluders.map((o, i) => [o.obj, i]));
  const faded = [...f.cutting.entries()].map(([obj, c]) => ({
    i: index.get(obj), hole: c.k.value > 0.5,
    vols: c.vol ? c.vol.value.flatMap((a, j) => (a > 0.5 ? [j] : [])) : [],
  })).sort((a, b) => a.i - b.i);
  return { ms: times[4], min: times[0], worst, faded };
}
