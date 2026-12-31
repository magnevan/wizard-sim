// usage: node scripts/pixel-cost.mjs parts [spot ...] [--dist packages/client/dist]     what each per-pixel part of the world's shaders costs
//        node scripts/pixel-cost.mjs builds <old dist> <new dist> [spot ...]            two builds against each other, and a still of each
//        [--rounds 10] [--frames 30] [--size 1920x1200] [--soft] [--out shots/pixel-cost]
// Where the graphics card's time in the world's pass goes on the generated roads (SPOTS below; a spot is picked by part of its name).
// Everything is timed in turn (A, B, B, A) with the card waited on, so a laptop that slows as it runs doesn't favour either side; a
// saving is printed with two standard errors. It needs a real graphics card with nothing else on it: --soft draws with SwiftShader and
// takes the stills only (small, no times), which is how to see that a change leaves the picture alone; `parts` with it only shows that the switches still work.
// parts:  one page of one build (npm run build), each part switched off by a uniform put into the shaders as they are compiled: noise,
//         the sun's shadow, contact shade, leaf shade, all of a pixel's colour (`flat`); then multisampling, and the slow floors that the
//         ground cache leaves over (`unbaked`). A part whose code can't be found any more is named and left out.
// builds: two built clients (copy packages/client/dist aside before a change), a tab each. Stills go to <out>/<spot>-old.png and -new.png,
//         at one held clock, so they can be compared pixel by pixel.
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { launchChrome } from './serve.mjs';

/** Shot, then where the first wizard is put: sim u, or (`by`) so far from where the shot has them. */
const SPOTS = {
  meadow: { shot: 'trip', by: [0, 0] }, wood: { shot: 'trip', at: [-190, -38] }, camp: { shot: 'trip', at: [176, 20] },
  banks: { shot: 'trip3', by: [-60, 0] }, 'under-trees': { shot: 'trip3', by: [-120, 40] }, stones: { shot: 'land', by: [0, 0] },
};
const argv = process.argv.slice(2), val = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv.splice(i, 2)[1]; }, flag = (k) => { const i = argv.indexOf(`--${k}`); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const soft = flag('soft'), rounds = Number(val('rounds', 10)), frames = Number(val('frames', 30)), out = val('out', 'shots/pixel-cost'), dist = val('dist', 'packages/client/dist');
const [width, height] = val('size', soft ? '640x400' : '1920x1200').split('x').map(Number);
const mode = argv.shift(), dists = mode === 'builds' ? argv.splice(0, 2) : [dist];
if (!['parts', 'builds'].includes(mode) || dists.length < (mode === 'builds' ? 2 : 1)) { console.error('see the usage at the top of scripts/pixel-cost.mjs'); process.exit(2); }
for (const d of dists) if (!existsSync(join(d, 'index.html'))) { console.error(`no built client in ${d}`); process.exit(2); }
const spots = Object.entries(SPOTS).filter(([n]) => !argv.length || argv.some((w) => n.includes(w)));
if (!spots.length) { console.error(`no such spot: ${argv.join(' ')} (there are ${Object.keys(SPOTS).join(', ')})`); process.exit(2); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const serve = (dir) => new Promise((ok) => {
  const s = http.createServer((q, r) => {
    const f = join(dir, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => ok(s));
});
const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length, pm = (x) => { const m = mean(x); return 2 * Math.sqrt(x.reduce((s, z) => s + (z - m) ** 2, 0) / Math.max(1, x.length - 1) / x.length); };
const line = (name, was, d) => console.log(`  ${name.padEnd(12)} ${mean(d).toFixed(2).padStart(6)} ± ${pm(d).toFixed(2)} ms (${((100 * mean(d)) / mean(was)).toFixed(0)}% of ${mean(was).toFixed(1)})`);

/** In the page, before the game: the switches, as bits of a uniform `pcOff` in every shader that takes the clouds' shade (kit-ground.ts cloudify). */
function instrument() {
  const P = WebGL2RenderingContext.prototype, { shaderSource, linkProgram } = P, found = (window.__found = { noise: 0, shadow: 0, contact: 0, leaf: 0, flat: 0 });
  window.__programs = [];
  P.linkProgram = function (p) { linkProgram.call(this, p); window.__programs.push(p); };
  P.shaderSource = function (s, src) {
    if (this.getShaderParameter(s, this.SHADER_TYPE) === this.FRAGMENT_SHADER && src.includes('float cloudShade(')) {
      const off = (part, re, then) => { src = src.replace(re, (all) => { found[part]++; return all + then; }); };
      off('noise', /float clN\(vec2 x\) \{/, ' if ((pcOff & 1) != 0) return 0.5;');
      off('shadow', /float (?:gr|cl)Shadow\(sampler2DShadow[^{]*\{/g, ' if ((pcOff & 2) != 0) return 1.0;');
      off('contact', /float contactShade\(vec3 wp, vec3 n\) \{/, ' if ((pcOff & 4) != 0) return 0.0;');
      off('leaf', /vec2 leafShade\(vec3 wp, float soft, float lawn\) \{/, ' if ((pcOff & 8) != 0) return vec2(0.0);');
      off('flat', /void main\(\) \{/, ' if ((pcOff & 16) != 0) { gl_FragColor = vec4(0.3, 0.4, 0.1, 1.0); return; }');
      src = src.replace('uniform float clOn', 'uniform int pcOff;\nuniform float clOn');
    }
    return shaderSource.call(this, s, src);
  };
}
/** In the page: stand the party at a spot, the ground there baked; a still at a held clock. */
function stand({ at, by }, still) {
  const { view: v, world: w } = window.wizardSim, o = (window.__stood ??= [w.bodies.x[0], w.bodies.y[0]]), [x, y] = at ?? [o[0] + by[0], o[1] + by[1]];
  let k = 0; for (let s = 0; s < w.seats.active.length; s++) if (w.seats.active[s]) { w.bodies.x[s] = x + 2 * k; w.bodies.y[s] = y + k; k++; }
  v.beforeStep(w); v.camera.reset(); v.ground.budget = 400;
  for (let i = 0; i < 4; i++) v.draw(w, 0, 1e6);
  return still ? new Promise((ok) => requestAnimationFrame(() => { v.render(); ok(v.renderer.domElement.toDataURL('image/png')); })) : null;
}
/** In the page: ms a frame over n frames drawn back to back, the card waited on. */
function time(n) {
  const v = window.wizardSim.view, g = v.renderer.getContext(), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
  for (let i = 0; i < 6; i++) v.render(); sync();
  const a = performance.now(); for (let i = 0; i < n; i++) v.render(); sync();
  return (performance.now() - a) / n;
}
/** In the page: switch parts off (bits), or one of the passes. */
function turn(bits, pass) {
  const v = window.wizardSim.view, g = v.renderer.getContext(), st = v.spells.stage, was = g.getParameter(g.CURRENT_PROGRAM);
  for (const p of window.__programs) { const l = g.isProgram(p) && g.getUniformLocation(p, 'pcOff'); if (l) { g.useProgram(p); g.uniform1i(l, bits); } }
  g.useProgram(was);
  window.__samples ??= st.samples; st.samples = pass === 'msaa 4 to 2' ? 2 : pass === 'msaa off' ? 0 : window.__samples;
  v.scene.traverse((o) => { if (o.name === 'ground-unbaked') o.visible = pass !== 'unbaked'; });
}

const servers = []; for (const d of dists) servers.push(await serve(d));
const browser = await launchChrome({ headless: true, protocolTimeout: 1800000, args: soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
try {
  mkdirSync(out, { recursive: true });
  for (const shot of new Set(spots.map(([, s]) => s.shot))) {
    const pages = [];
    for (const s of servers) {
      const page = await browser.newPage(); page.on('pageerror', (e) => console.log('page error:', e.message));
      await page.setViewport({ width, height });
      if (mode === 'parts') await page.evaluateOnNewDocument(instrument);
      await page.goto(`http://127.0.0.1:${s.address().port}/index.html?shot=${shot}${soft ? '&msaa=0' : ''}`, { waitUntil: 'load', timeout: 180000 });
      await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 900000, polling: 300 });
      const err = await page.evaluate(() => window.__error); if (err) throw new Error(err);
      pages.push(page);
    }
    if (shot === spots[0][1].shot) console.log(await pages[0].evaluate(() => { const g = window.wizardSim.view.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'unknown card'; }));
    for (const [name, spot] of spots.filter(([, s]) => s.shot === shot)) {
      console.log(name);
      for (const [i, page] of pages.entries()) {
        await page.bringToFront();
        const pic = await page.evaluate(stand, spot, mode === 'builds');
        if (pic) writeFileSync(join(out, `${name}-${['old', 'new'][i]}.png`), Buffer.from(pic.split(',')[1], 'base64'));
      }
      if (mode === 'builds') {
        if (soft) continue;
        const was = [], d = [], run = async (p) => { await p.bringToFront(); return p.evaluate(time, frames); }, [A, B] = pages;
        for (let r = 0; r < rounds; r++) { const a = await run(A), b = await run(B), c = await run(B), e = await run(A); was.push((a + e) / 2); d.push((a + e - b - c) / 2); }
        line('new saves', was, d);
      } else {
        const found = await pages[0].evaluate(() => window.__found), bits = { noise: 1, shadow: 2, contact: 4, leaf: 8, flat: 16 }, parts = Object.keys(bits).filter((k) => found[k] || console.log(`  ${k}: its code wasn't found, look at instrument()`));
        const all = [...parts.map((k) => [k, bits[k]]), ...['msaa 4 to 2', 'msaa off', 'unbaked'].map((k) => [k, 0, k])], was = {}, d = {};
        const run = async (b, pass) => { await pages[0].evaluate(turn, b, pass); return pages[0].evaluate(time, frames); };
        for (let r = 0; r < rounds; r++) for (const [k, b, pass] of all) { const a = await run(0), x = await run(b, pass), y = await run(b, pass), e = await run(0); (was[k] ??= []).push((a + e) / 2); (d[k] ??= []).push((a + e - x - y) / 2); }
        await pages[0].evaluate(turn, 0);
        for (const [k] of all) line(k, was[k], d[k]);
      }
    }
    for (const p of pages) await p.close();
  }
} finally { await browser.close(); for (const s of servers) s.close(); }
