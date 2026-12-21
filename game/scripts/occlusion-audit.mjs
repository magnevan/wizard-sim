// usage: node scripts/occlusion-audit.mjs [--room opening] [--at p13=287.8,11.1;...] [--spots spots.json] [--query fade=0] [--draws 30] [--soft] [--out file.json]
//        (npm run audit:occlusion -- ... ; it needs a build: npm run build)
// The 3D version of the old occlusion audit: is a wizard ever hidden behind a wall the camera fader left standing?
// The party is stood at each spot (sim u), the view drawn until the fader settles, then a ray from the camera to the
// wizard's feet, middle and head is cast against every occluder piece of the room (view.kit.occluders). A piece the
// ray crosses is "faded" when the fader has it cut, "BLOCKED" when it has not: a wizard hidden behind solid stone.
// Spots: --at name=x,y;... or --spots (journey_spots.py output, passes of spots), else the same spots as fade-cost.mjs.
// Exit code 1 when any spot is BLOCKED. Serves dist/ with vite preview on PREVIEW_PORT (default 4197).
import { readFileSync, writeFileSync } from 'node:fs';

process.env.PREVIEW_PORT ??= '4197';
const { ROOT, launchChrome, startPreview } = await import('./serve.mjs');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf('--' + n); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = (n, d) => { const i = args.indexOf('--' + n); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const soft = flag('soft'), out = opt('out', ''), room = opt('room', 'opening'), spotsFile = opt('spots', ''), query = opt('query', ''), draws = Number(opt('draws', '30'));
const SHOT = { opening: 'opening-start', district: 'district', court: 'plaza', wall: 'wall' };
const PINS = 'p1=-24,-69.5;p6=-193.7,-55.8;p7=-165.2,-81.2;p9=189.1,-0.5;p10=148.4,102.5;p12=319.2,98.2;p13=287.8,11.1;p14=247,-150.9;gate=39,19;yard=-147,-51;battery=232,-119;court=-35,-60';
const atArg = opt('at', PINS);
let spots;
if (spotsFile) spots = JSON.parse(readFileSync(spotsFile, 'utf8')).flatMap((p) => p.spots.map((xy, i) => [`p${p.pass}-${i + 1}`, xy]));
else spots = atArg.split(';').map((s) => { const [n, xy] = s.split('='); return [n, xy.split(',').map(Number)]; });
if (!(draws >= 5)) { console.log('--draws is a number, at least 5 (the fader eases in over several frames)'); process.exit(1); }
if (args.length) { console.log(`unknown arguments: ${args.join(' ')}`); process.exit(1); }
if (!SHOT[room]) { console.log(`no shot for ${room}: one of ${Object.keys(SHOT).join(', ')}`); process.exit(1); }

const stop = await startPreview();
const res = {};
try {
  const gl = soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
  const browser = await launchChrome({ headless: true, protocolTimeout: 1800000, args: gl });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${ROOT}index.html?shot=${SHOT[room]}${soft ? '&shadows=low&msaa=0' : ''}${query ? '&' + query : ''}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 1200000, polling: 500 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error(err);
  for (const [name, at] of spots) res[name] = await page.evaluate(audit, at, draws);
  await browser.close();
} finally { stop(); }

let blocked = 0, skipped = 0;
for (const [name, r] of Object.entries(res)) {
  const bad = r.hits.filter((h) => !h.faded);
  if (bad.length) blocked++;
  skipped += r.skipped;
  console.log(`${name.padEnd(8)} ${bad.length ? 'BLOCKED' : r.hits.length ? 'faded  ' : 'clear  '} ${r.hits.map((h) => `${h.i}${h.faded ? '' : '!'}@${h.at}`).join(' ')}`);
}
console.log(`${Object.keys(res).length} spots, ${blocked} blocked${skipped ? `, ${skipped} meshes could not be raycast` : ''} (hit points are scene x,z)`);
if (out) writeFileSync(out, `${JSON.stringify(res, null, 1)}\n`);
if (blocked) process.exitCode = 1;

/** In the page: stand the party at sim (x, y), draw till the fader settles, then cast camera -> wizard rays at the occluders. */
function audit([x, y], draws) {
  const W = window.wizardSim, v = W.view, w = W.world, f = v.fader;
  const seats = []; for (let s = 0; s < w.seats.active.length; s++) if (w.seats.active[s]) seats.push(s);
  seats.forEach((s, k) => { w.bodies.x[s] = x + 2 * k; w.bodies.y[s] = y + k; });
  if (!seats.length) throw new Error('no active seat to stand at the spot');
  const cutOpen = (c) => !!c && (c.k.value > 0.5 || (!!c.vol && c.vol.value.some((a) => a > 0.5)));   // eased in, not only chosen
  let last = null;
  const own = f.update;
  f.update = function (...a) { last = a; return own.apply(this, a); };
  try {
    v.beforeStep(w);
    v.camera.reset();
    for (let i = 0; i < draws; i++) v.draw(w, 0, performance.now());
  } finally { f.update = own; }
  const [cam, targets] = last;
  const rc = new f.rc.constructor();
  const from = cam.getWorldPosition(new f.from.constructor());
  const occ = v.kit.occluders, objs = occ.map((o) => o.obj);
  const hits = new Map();
  let skipped = 0;
  const P = f.from.constructor;
  for (const t of targets) for (const k of [0.1, 0.5, 0.95]) {
    const to = new P(t.x, t.y + t.h * k, t.z);   // scene up is y: feet at t.y
    const dir = to.clone().sub(from), dist = dir.length();
    rc.set(from, dir.normalize()); rc.far = dist - 0.3;   // as the fader's own rays
    for (let i = 0; i < objs.length; i++) {
      if (hits.has(i)) continue;
      const box = occ[i].box;
      if (box && !rc.ray.intersectsBox(box)) continue;
      let hit;
      try { hit = rc.intersectObject(objs[i], true).find((h) => { const m = h.object.material; return !(m && !Array.isArray(m) && (m.visible === false || m.opacity === 0)); }); }
      catch { skipped++; continue; }   // a mesh three cannot raycast (the fader's own test skips it too)
      if (hit) hits.set(i, { i, faded: cutOpen(f.cutting.get(objs[i])), at: `${hit.point.x.toFixed(0)},${hit.point.z.toFixed(0)}` });
    }
  }
  return { hits: [...hits.values()], skipped };
}
