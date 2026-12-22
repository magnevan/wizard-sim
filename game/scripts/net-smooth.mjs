// How smoothly wizards move on each screen of an online match: two pages play one match, both wizards walk with the
// cursor jumping round them, and every frame notes where each wizard is drawn. A step longer than a walk covers in that
// frame's time is a jump. The cases slow a page down, freeze it, or put lag between them.
// Usage (after npm run build):
//   node scripts/net-smooth.mjs                    every case, nothing drawn, no GPU (about 20 s a case)
//   node scripts/net-smooth.mjs still,freeze700    only these
//   ... --check                                    exit code 1 if a wizard jumps further than MAX_JUMP in a frame, or on a desync
//   ... --gpu                                      really drawn, with the art, on the GPU: what this machine does with two windows
//   ... --dump <dir>                               every frame's numbers as JSON
// why: code/2026-12-22-remote-wizards-glide
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, launchChrome, startPreview } from './serve.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const flag = (n) => process.argv.includes(n), only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2].split(',') : null;
const gpu = flag('--gpu'), dump = flag('--dump') ? process.argv[process.argv.indexOf('--dump') + 1] : null;
if (dump) mkdirSync(dump, { recursive: true });
/** The furthest a wizard may be drawn past a walk's step in one frame (u), for --check. A freeze used to throw a friend's wizard 5 to 8 u. */
const MAX_JUMP = 2;
/** A little over a walk (u/s). */
const WALK = 4.6;
const CASES = {
  still: {},
  lag100: { link: [100, 20, 1] }, // round trip ms, jitter ms, loss %
  ping200: { link: [200, 30, 1] },
  wifi: { link: [120, 120, 5] },
  slow25: { burn: [38, 38] }, // ms of extra work a frame, page A and page B
  slow12: { burn: [80, 80] },
  mixed: { burn: [5, 60] },
  freeze300: { freeze: [0, 300] }, // ms page B stops for, every few seconds
  freeze700: { freeze: [0, 700] },
  freeze1500: { freeze: [0, 1500] },
  slowfreeze: { burn: [80, 0], freeze: [0, 700] }, // the page that watches is slow as well
  bothfreeze: { freeze: [600, 700] },
  hidden: { hidden: true }, // page B behind page A: no frames, only its timer
};
const odd = (only ?? []).filter((n) => !CASES[n]);
if (odd.length) { console.error(`no such case: ${odd.join(', ')} (${Object.keys(CASES).join(', ')})`); process.exit(2); }
const bad = [];
const stop = await startPreview();
const browser = await launchChrome({ headless: true, protocolTimeout: 180_000, args: [...(gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const wait = (p, f, ...a) => p.waitForFunction(f, { timeout: 90_000, polling: 100 }, ...a);
try {
  for (const [name, c] of Object.entries(CASES)) {
    if (only && !only.includes(name)) continue;
    const ctx = await browser.createBrowserContext();
    const [a, b] = [await ctx.newPage(), await ctx.newPage()];
    for (const [p, loop] of [[a, true], [b, !c.hidden]]) {
      await p.setViewport({ width: 640, height: 400 });
      p.on('pageerror', (e) => console.error('page error', e.message));
      await p.goto(`${ROOT}?net=bc${gpu ? '' : '&kitart=0&norender=1'}${loop ? '&timerloop=1' : ''}#practice`, { waitUntil: 'domcontentloaded' });
      if (!loop) await p.bringToFront();
      await wait(p, () => !!window.wizardSim?.net && !window.wizardSim.view.busy);
    }
    const act = (p, x) => wait(p, (x) => { const e = document.querySelector(`#netplay [data-act="${x}"]`); e?.click(); return !!e; }, x);
    await act(a, 'toggle'); await act(b, 'toggle'); await act(a, 'host'); await act(b, 'join');
    await wait(a, () => window.wizardSim.net.joinedPlayers?.length === 2);
    await act(a, 'start');
    for (const p of [a, b]) await wait(p, () => window.wizardSim.net.state === 'playing' && window.wizardSim.net.session.tick > 60);
    if (c.hidden) await a.bringToFront();
    if (c.link) await a.evaluate(([lag, jitter, loss]) => Object.assign(window.wizardSim.net.link, { lag, jitter, loss }), c.link);
    for (const [i, p] of [a, b].entries()) await p.evaluate(({ burn, freeze }) => {
      const g = window.wizardSim, v = g.view, draw = v.draw.bind(v), rec = (window.__rec = []);
      let next = performance.now() + 1500;
      const spin = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
      v.draw = (w, alpha, now) => {
        draw(w, alpha, now);
        const at = [0, 1].map((s) => v.drawnAt(w, s, alpha));
        rec.push([now, w.clock[0], alpha, ...at[0], ...at[1], w.bodies.x[0], w.bodies.y[0], w.bodies.x[1], w.bodies.y[1]]);
        if (burn) spin(burn);
        if (freeze && performance.now() > next) { spin(freeze); next = performance.now() + 2500; }
      };
    }, { burn: c.burn?.[i], freeze: c.freeze?.[i] });
    // both walk with the button held, the cursor jumping round the wizard at its own times (events made in the page: a page behind another takes real ones slowly)
    await Promise.all([a, b].map((p, i) => p.evaluate(async (i) => {
      const el = document.querySelector('canvas')?.parentElement ?? document.body, at = (k) => { const t = k * 2.4 + i; return { clientX: 320 + 130 * Math.cos(t), clientY: 200 + 100 * Math.sin(t), bubbles: true, button: 0, buttons: 1, pointerId: 1 }; };
      const target = document.elementFromPoint(320, 200) ?? el;
      target.dispatchEvent(new PointerEvent('pointerdown', at(0)));
      for (let k = 1; k < 12; k++) { await new Promise((r) => setTimeout(r, 650 + 170 * i)); target.dispatchEvent(new PointerEvent('pointermove', at(k))); }
      target.dispatchEvent(new PointerEvent('pointerup', { ...at(12), buttons: 0 }));
    }, i)));
    for (const [i, p] of [a, b].entries()) {
      const { rec, s } = await p.evaluate(() => { const s = window.wizardSim.net.session; return { rec: window.__rec, s: { replayed: s.replayed, waited: s.waitedTicks, desyncs: s.desyncs.length, tick: s.tick, gone: [0, 1].map((k) => s.isOut(k)) } }; });
      const out = [];
      for (const seat of [0, 1]) {
        const jumps = [], sp = [];
        for (let k = 1; k < rec.length; k++) {
          const dt = (rec[k][0] - rec[k - 1][0]) / 1000, d = Math.hypot(rec[k][3 + seat * 2] - rec[k - 1][3 + seat * 2], rec[k][4 + seat * 2] - rec[k - 1][4 + seat * 2]);
          sp.push(d / Math.max(dt, 0.001)); jumps.push(d - WALK * dt);
        }
        const big = jumps.reduce((m, x) => Math.max(m, x), 0);
        if (big > MAX_JUMP) bad.push(`${name}: page ${'AB'[i]} drew wizard ${seat + 1} jump ${big.toFixed(1)} u in a frame`);
        if (sp.length && sp.reduce((m, v) => m + (v > 1 ? 1 : 0), 0) < sp.length / 5) bad.push(`${name}: wizard ${seat + 1} hardly walked on page ${'AB'[i]}: nothing was measured`);
        const sorted = [...sp].sort((x, y) => x - y);
        out.push(`${seat === i ? 'own  ' : 'other'} median ${sorted[sp.length >> 1]?.toFixed(1)} u/s, 99% ${sorted[Math.floor(sp.length * 0.99)]?.toFixed(1)}; biggest jump ${big.toFixed(2)} u, jumps over 0.15 u: ${jumps.filter((x) => x > 0.15).length}`);
      }
      console.log(`${name.padEnd(9)} ${'AB'[i]} ${rec.length} frames, longest ${Math.round(rec.reduce((m, r, k) => (k ? Math.max(m, r[0] - rec[k - 1][0]) : m), 0))} ms ${JSON.stringify(s)}\n    ${out.join('\n    ')}`);
      const longest = rec.reduce((m, r, k) => (k ? Math.max(m, r[0] - rec[k - 1][0]) : m), 0);
      if (rec.length < 50 && !(c.hidden && i)) bad.push(`${name}: only ${rec.length} frames on page ${'AB'[i]}`);
      if (c.freeze?.[i] && longest < c.freeze[i]) bad.push(`${name}: page ${'AB'[i]} never froze`);
      if (s.desyncs) bad.push(`${name}: desync`);
      if (dump) writeFileSync(join(dump, `${name}-${'AB'[i]}.json`), JSON.stringify(rec));
    }
    await ctx.close();
  }
} finally { await browser.close(); stop(); }
if (flag('--check')) { if (bad.length) { console.error('FAIL:\n' + bad.join('\n')); process.exitCode = 1; } else console.log('OK: no wizard jumped'); }
