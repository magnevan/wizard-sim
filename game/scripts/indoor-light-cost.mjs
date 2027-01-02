// usage: node scripts/indoor-light-cost.mjs [--dist packages/client/dist] [--at guard-post] [--rounds 8] [--frames 60] [--size 1920x1200] [--out shots/indoor-light] [--soft]
// What the two ways of lighting indoors on trial (?indoorlight=, view3d/indoor-light.ts) cost a whole picture in a fight with a place of its own
// (--at its id): lamps worked out once, radiance cascades, and those at half the work, timed in turn on one page with the card waited on. Three
// times: before the fight, in it while the wizard sprays fire, and there again with eight lamps put down. Then the time that the panel shows while the game runs at the screen's
// pace. Until a
// fight in main has a place (Challenge `look`) it has nothing to time. It needs a real graphics card with nothing else on it; --soft only shows that it runs, and leaves the pictures in --out.
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { launchChrome } from './serve.mjs';

const argv = process.argv.slice(2), val = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv.splice(i, 2)[1]; };
const soft = argv.includes('--soft'), dist = val('dist', 'packages/client/dist'), at = val('at', 'guard-post'), rounds = Number(val('rounds', soft ? 1 : 8)), frames = Number(val('frames', soft ? 1 : 60)), out = val('out', 'shots/indoor-light'), [width, height] = val('size', soft ? '1280x720' : '1920x1200').split('x').map(Number);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css' };
const server = await new Promise((ok) => { const s = http.createServer((q, r) => { const f = join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });
const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length, pm = (x) => { const m = mean(x); return 2 * Math.sqrt(x.reduce((s, z) => s + (z - m) ** 2, 0) / Math.max(1, x.length - 1) / x.length); };
const sleep = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
/** In the page: presses the panel's button with this text, if it isn't on already (`on`: how it should be). */
const press = (text, on) => { const b = [...document.querySelectorAll('.lp button')].find((x) => x.textContent.includes(text)); if (!b) throw new Error(`no button "${text}"`); if (on === undefined || b.classList.contains('on') !== on) b.click(); };
/** In the page: ms a picture over n of them drawn back to back, the card waited on. */
function time(n) {
  const v = window.wizardSim.view, g = v.renderer.getContext(), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
  for (let i = 0; i < 6; i++) v.render(); sync();
  const a = performance.now(); for (let i = 0; i < n; i++) v.render(); sync();
  return (performance.now() - a) / n;
}
/** In the page: who stands, and what gives light, so that a fight that is over isn't taken for one. */
const state = () => { const { world: w, view: v } = window.wizardSim, b = w.bodies; let foes = 0; for (let i = 4; i < b.kind.length; i++) if (b.kind[i] && b.hp[i] > 0) foes++; return `health ${Math.round(b.hp[0])}, ${foes} others, ${v.spells.lights.stats.asked} lights of spells, ${v.indoorLight.shown.children.filter((o) => o.visible).length} lamps put down`; };
const WAYS = { 'lamps worked out once': ['Lamps worked out once'], 'radiance cascades': ['Radiance cascades', false], 'cascades, half the work': ['Radiance cascades', true] };
const open = async (args) => {
  const b = await launchChrome({ headless: true, protocolTimeout: 1800000, args }), p = await b.newPage(); p.on('pageerror', (e) => console.log('page error:', e.message)); await p.setViewport({ width, height });
  await p.goto(`http://127.0.0.1:${server.address().port}/index.html?at=${at}&indoorlight=cascades&sound=0#challenge`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('!!document.querySelector(".lp:not([hidden])") && !window.wizardSim.view.busy', { timeout: 600000, polling: 500 }); await sleep(soft ? 15 : 8);
  return [b, p];
};
const args = soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
mkdirSync(out, { recursive: true });
let b, p;
try {
  [b, p] = await open(soft ? args : [...args, '--disable-gpu-vsync', '--disable-frame-rate-limit']);
  const way = async (k) => { const [name, half] = WAYS[k]; await p.evaluate(press, name); if (half !== undefined) { await sleep(0.3); await p.evaluate(press, 'half the work', half); } await sleep(0.3); };
  const names = Object.keys(WAYS);
  const one = async (what, pic) => {
    const got = {};
    for (let r = 0; r < rounds; r++) for (const k of r % 2 ? [...names].reverse() : names) { await way(k); (got[k] ??= []).push(await p.evaluate(time, frames)); if (!r && pic) await p.screenshot({ path: join(out, `${pic}-${names.indexOf(k)}.png`) }); }
    const base = got[names[0]]; console.log(`${what}, ms a picture (${await p.evaluate(state)})`);
    for (const k of names) { const more = got[k].map((x, i) => x - base[i]); console.log(`  ${k.padEnd(24)} ${mean(got[k]).toFixed(2)}${k === names[0] ? '' : `   ${mean(more).toFixed(2)} ± ${pm(more).toFixed(2)} more`}`); }
  };
  await one('before the fight', 'still');
  await p.keyboard.press('0'); await sleep(soft ? 8 : 50);
  // (neither the wizard nor the fire gives out before the timing ends)
  await p.evaluate(() => { for (const what of ['god', 'infinite']) window.wizardSim.cheat({ do: what, arg: 1 }); });
  await p.mouse.move(width * 0.3, height * 0.4); await p.keyboard.press('f'); await p.keyboard.press('f'); await p.mouse.down({ button: 'right' }); await sleep(soft ? 4 : 1);
  await one('in it, spraying fire', 'fight');
  for (let k = 0; k < 8; k++) { await p.evaluate(press, ['Warm', 'Blue', 'Green'][k % 3]); await sleep(0.1); }
  await one('and with eight lamps more', 'lamps');
  await b.close();
  if (!soft) { [b, p] = await open(args); for (let k = 0; k < 3; k++) { await sleep(8); console.log(`at the screen's pace, after ${8 * (k + 1)} s:`, await p.evaluate(() => document.querySelector('.lp > small').textContent)); } }
} finally { await b?.close().catch(() => {}); server.close(); }
