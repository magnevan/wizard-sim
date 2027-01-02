// usage: node scripts/floor-light-cost.mjs [--dist packages/client/dist] [--rounds 6] [--size 1920x1200] [--soft]
// What the barrow's light by radiance cascades (?indoorlight=cascades, view3d/floor-light.ts) costs the graphics card: all of the floor against
// what is in view, with more lamps and bodies, a place of four times the floor and a wide screen; then what the light room's panel says while the
// game runs at the screen's own pace, when the card takes its time. It needs a real graphics card with nothing else on it; --soft only shows that
// it runs, and that the floor in view is lit as it is when all of it is worked out.
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { launchChrome } from './serve.mjs';

const argv = process.argv.slice(2), val = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv.splice(i, 2)[1]; };
const soft = argv.includes('--soft'), dist = val('dist', 'packages/client/dist'), rounds = Number(val('rounds', soft ? 1 : 6)), [width, height] = val('size', soft ? '640x400' : '1920x1200').split('x').map(Number);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css' };
const server = await new Promise((ok) => { const s = http.createServer((q, r) => { const f = join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });
const url = (q) => `http://127.0.0.1:${server.address().port}/index.html?${q}${soft ? '&msaa=0' : ''}`;
const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length, pm = (x) => { const m = mean(x); return 2 * Math.sqrt(x.reduce((s, z) => s + (z - m) ** 2, 0) / Math.max(1, x.length - 1) / x.length); };
const CASES = { 'all of the barrow': { all: true }, 'what is in view': {}, 'in view, a new one every other time': { halves: true }, 'in view, 32 lamps': { lamps: 32 }, 'in view, 24 enemies': { bodies: 24 }, 'in view, 32 lamps, 24 enemies': { lamps: 32, bodies: 24 }, 'in view, on a screen of 21:9': { wide: 1.35 }, 'four times the floor, all of it': { big: true, all: true }, 'four times the floor, in view': { big: true } };
/** In the page: ms for one working out of the light, the card waited on after n of them. */
function time(n, c) {
  const v = window.wizardSim.view, it = v.indoorLight, R = v.renderer, g = R.getContext(), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px), F = it.floor.constructor;
  const made = (window.__floors ??= {}), key = `${!!c.big}${!!c.all}`, floor = (made[key] ??= c.big ? new F(144, 84, (x, y) => x % 24 < 1 && y % 14 > 4) : new F(72, 42, (x, y) => it.floor.wall.image.data[Math.floor(y * 5) * it.floor.wall.image.width + Math.floor(x * 5)] < 0));
  const s = it.seen, seen = c.all ? undefined : { ...s, halfTop: s.halfTop * (c.wide ?? 1), halfBottom: s.halfBottom * (c.wide ?? 1) };
  const lamps = it.lamps.slice(0, 32), bodies = it.bodies.slice(0, c.bodies ? 24 : undefined), put = (k, of) => [s.x - 12 + (k % 8) * 3.3, s.top + 3 + Math.floor(k / 8) * (20 / (of / 8))];
  while (lamps.length < (c.lamps ?? 0)) { const [x, y] = put(lamps.length, 32); lamps.push({ ...lamps[0], x, y }); }
  while (bodies.length < (c.bodies ?? 0)) { const [x, y] = put(bodies.length, 24); bodies.push([x + 1.5, y + 1, 0.34]); }
  const go = () => floor.render(R, lamps, it.doors, bodies, seen, 1, !!c.halves);
  for (let i = 0; i < 3; i++) go(); sync();
  const a = performance.now(); for (let i = 0; i < n; i++) go(); sync();
  return (performance.now() - a) / n;
}
/** In the page: the most and the mean by which a spot in view differs from the same one when all the floor is worked out, as a share of the brightest. */
function same() {
  const v = window.wizardSim.view, it = v.indoorLight, R = v.renderer, m = window.__floors, whole = m.falsetrue, part = m.falsefalse;
  for (let i = 0; i < 12; i++) { whole.render(R, it.lamps, it.doors, it.bodies, undefined, 1); part.render(R, it.lamps, it.doors, it.bodies, it.seen, 1); }
  part.render(R, it.lamps, it.doors, it.bodies, it.seen, 1); // (and once more in one go: no half of it is left)
  const read = (f) => { const t = f.out[f.turn], d = new Uint16Array(t.width * t.height * 4); R.readRenderTargetPixels(t, 0, 0, t.width, t.height, d); return d; };
  const half = (h) => { const e = (h >> 10) & 31, k = h & 1023; return e ? 2 ** (e - 15) * (1 + k / 1024) : 2 ** -14 * (k / 1024); };
  const a = read(whole), b = read(part), s = it.seen, offs = []; let top = 0, worst = 0, where = null;
  for (let y = 0; y < part.n[1]; y++) for (let x = 0; x < part.n[0]; x++) {
    const X = (part.at[0] + x + 0.5) / 5, Y = (part.at[1] + y + 0.5) / 5, h = s.halfTop + (s.halfBottom - s.halfTop) * (Y - s.top) / (s.bottom - s.top);
    if (Y < s.top || Y > s.bottom || Math.abs(X - s.x) > h) continue;
    const p = half(a[((part.at[1] + y) * whole.n[0] + part.at[0] + x) * 4]), q = half(b[(y * part.n[0] + x) * 4]); top = Math.max(top, p); offs.push(Math.abs(p - q)); if (Math.abs(p - q) > worst) { worst = Math.abs(p - q); where = [X, Y, p, q]; }
  }
  return { spots: offs.length, most: Math.max(...offs) / top, mean: offs.reduce((x, y) => x + y, 0) / offs.length / top, where, lamps: it.lamps.map((l) => [l.x, l.y, l.r, l.color.r]).filter((l) => Math.hypot(l[0] - where[0], l[1] - where[1]) < 2), asked: it.lamps.length, over: offs.filter((o) => o > top * 0.01).length, brightest: top, size: part.n };
}
const args = soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
const open = async (b, q, ready) => { const p = await b.newPage(); p.on('pageerror', (e) => console.log('page error:', e.message)); await p.setViewport({ width, height }); await p.goto(url(q), { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction(ready, { timeout: 600000, polling: 300 }); return p; };
let browser = await launchChrome({ headless: true, protocolTimeout: 1800000, args: soft ? args : [...args, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
try {
  const p = await open(browser, 'shot=barrow-fire&local=0&indoorlight=cascades', 'window.__ready === true || !!window.__error');
  console.log(await p.evaluate(() => { const g = window.wizardSim.view.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'unknown card'; }));
  const got = {}, names = Object.keys(CASES);
  // (there and back, so that a card that slows down or wakes up is the same for all)
  for (let r = 0; r < rounds; r++) for (const k of r % 2 ? [...names].reverse() : names) (got[k] ??= []).push(await p.evaluate(time, soft ? 1 : 80, CASES[k]));
  console.log('the light alone, ms'); for (const k of names) console.log(`  ${k.padEnd(34)} ${mean(got[k]).toFixed(2)} ± ${pm(got[k]).toFixed(2)}`);
  console.log('in view against all of it:', JSON.stringify(await p.evaluate(same)));
  await browser.close();
  if (!soft) {
    browser = await launchChrome({ headless: true, protocolTimeout: 1800000, args });
    const q = await open(browser, 'at=light&indoorlight=cascades#barrow', '!!document.querySelector(".lp:not([hidden])")');
    for (let k = 0; k < 4; k++) { await new Promise((ok) => setTimeout(ok, 8000)); console.log(`at the screen's pace, after ${8 * (k + 1)} s:`, await q.evaluate(() => document.querySelector('.lp > small').textContent)); }
  }
} finally { await browser.close(); server.close(); }
