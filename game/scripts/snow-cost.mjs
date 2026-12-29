// usage: node scripts/snow-cost.mjs <port of a running dev server> [--soft]   (--soft: the software renderer, small)
// It uses the dealt land landb1594692, which isn't in the repo: put https://magnevan.github.io/wizard-sim/lands/landb1594692.json and .bin
// in packages/client/public/lands (git-ignored), with an index.json {"lands":["landb1594692"]}. Another pass land needs its own spots below.
// Times a mountain pass land's snow: whole frames with the GPU waited on, the ground baked anew, the tracks shown and hidden. One JSON line a spot.
import { launchChrome } from './serve.mjs';
import { glArgs } from './render-server.mjs';
const [port] = process.argv.slice(2), soft = process.argv.includes('--soft');
const b = await launchChrome({ headless: true, protocolTimeout: 600000, args: glArgs(!soft) });
try {
  const p = await b.newPage(); await p.setViewport({ width: soft ? 640 : 1920, height: soft ? 360 : 1080 });
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (c) => { if (c.type() === 'error' && !/404/.test(c.text())) console.log('CONSOLE', c.text().slice(0, 600)); });
  await p.evaluateOnNewDocument(() => { window.WebSocket = class { addEventListener() {} send() {} close() {} }; });
  const t0 = Date.now();
  await p.goto(`http://localhost:${port}/index.html?shot=landb1594692&cam=24&still=1&kitnear=215,-190,360,-40`, { waitUntil: 'load', timeout: 300000 });
  await p.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600000, polling: 250 });
  console.log(JSON.stringify({ loadS: (Date.now() - t0) / 1000, error: await p.evaluate(() => window.__error ?? null), gpu: await p.evaluate(() => { const gl = window.wizardSim.view.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }) }));
  for (const [x, y] of [[262, -128], [290, -110]]) console.log(JSON.stringify(await p.evaluate(async (x, y, frames) => {
    const { world: w, view: v } = window.wizardSim, B = w.bodies, gl = v.renderer.getContext(), px = new Uint8Array(4), t = v.camera.target;
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), draw = () => { const a = performance.now(); v.draw(w, 1, performance.now()); sync(); return performance.now() - a; };
    const many = (n, before) => { const s = []; for (let k = 0; k < n; k++) { before?.(k); s.push(draw()); } s.sort((a, c) => a - c); return { median: +s[n >> 1].toFixed(2), p95: +s[Math.floor(n * 0.95)].toFixed(2) }; };
    B.x[0] = x; B.y[0] = y; B.x[1] = x + 2.6; B.y[1] = y + 1.4; v.beforeStep(w); v.camera.reset(); v.ground.budget = 1e9;
    for (let k = 0; k < 10; k++) { draw(); if (k < 4) await new Promise((r) => setTimeout(r, 300)); }
    const out = { spot: [x, y], still: many(frames) }, T = v.snowTracks;
    // every tile in view baked again each frame, less a plain frame: what baking the ground costs
    out.bakeAll = many(Math.max(4, frames >> 3), () => v.ground.invalidate()); out.tiles = v.ground.baked;
    draw();
    if (T) {
      const ox = t.x - x - 1.3, oz = t.z - y - 0.7;
      for (let r = 0; r < 12; r++) for (let i = 0; i <= 200; i++) { T.sync([{ id: 90 + r, x: x + ox - 24 + 48 * (i / 200), z: y + oz - 11 + 2 * r + Math.sin(i / 20 + r), r: 0.5 }], t.x, t.z); }
      for (let k = 0; k < 6; k++) draw();
      out.squares = T.squares; out.tracks12 = many(frames); T.mesh.visible = false; out.hidden = many(frames); T.mesh.visible = true;
      // thirty bodies walking, all in view
      let f = 0; out.thirtyWalk = many(frames, () => { f++; T.sync(Array.from({ length: 30 }, (_, i) => ({ id: 200 + i, x: x + ox - 20 + (f * 0.09) % 40, z: y + oz - 12 + i * 0.8, r: 0.5 })), t.x, t.z); });
    }
    return out;
  }, x, y, soft ? 8 : 240)));
} finally { await b.close(); }
