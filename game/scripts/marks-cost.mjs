// usage: node scripts/marks-cost.mjs <port of a running dev server> <land> <x,y | start> [--soft] [--profile <dir>]   (start: where the wizard stands at first, with the whole land loaded; --soft: the software renderer, small; --profile: a browser profile kept there, so that a second run finds its shaders compiled)
// Times whole frames with the GPU waited on, at one spot of a dealt land (its files in packages/client/public/lands): nothing on the
// ground, then the whole view full of spells' marks, marks and a blow, and the layer hidden with the plants still reading the picture. On a commit without marks only the first. One JSON line; how far it is goes to stderr.
import { resolve } from 'node:path';
import { launchChrome } from './serve.mjs';
import { glArgs } from './render-server.mjs';
const [port, land, at] = process.argv.slice(2), soft = process.argv.includes('--soft'), prof = process.argv.indexOf('--profile'), here = at === 'start', [x, y] = here ? [0, 0] : at.split(',').map(Number);
const t0 = Date.now(), say = (...a) => console.error(`${((Date.now() - t0) / 1000).toFixed(0)} s`, ...a);
const b = await launchChrome({ headless: true, protocolTimeout: 1200000, args: glArgs(!soft), ...(prof > 0 ? { userDataDir: resolve(process.argv[prof + 1]) } : {}) });
try {
  const p = await b.newPage(); await p.setViewport({ width: soft ? 640 : 1920, height: soft ? 360 : 1080 });
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (c) => { if (c.text().startsWith('AT ')) say(c.text().slice(3)); if (c.type() === 'error' && !/404/.test(c.text())) console.log('CONSOLE', c.text().slice(0, 600)); });
  await p.evaluateOnNewDocument(() => { window.WebSocket = class { addEventListener() {} send() {} close() {} }; });
  await p.goto(`http://localhost:${port}/index.html?shot=${land}&cam=24&still=1${here ? '' : `&kitnear=${x - 45},${y - 45},${x + 45},${y + 45}`}`, { waitUntil: 'load', timeout: 300000 });
  await p.waitForFunction('window.__ready === true || !!window.__error', { timeout: 1200000, polling: 250 });
  say(await p.evaluate(() => { const gl = window.wizardSim.view.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return `loaded on ${e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'an unnamed renderer'}`; }));
  console.log(JSON.stringify(await p.evaluate(async (x, y, frames, here) => {
    const { world: w, view: v } = window.wizardSim, B = w.bodies, gl = v.renderer.getContext(), px = new Uint8Array(4), t = v.camera.target;
    const draw = () => { const a = performance.now(); v.draw(w, 1, performance.now()); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; };
    const many = (what) => { const s = []; for (let k = 0; k < frames; k++) s.push(draw()); s.sort((a, c) => a - c); const ms = +s[frames >> 1].toFixed(2); console.log(`AT ${what} ${ms} ms`); return ms; };
    if (!here) { B.x[0] = x; B.y[0] = y; }
    v.beforeStep(w); v.camera.reset(); v.ground.budget = 1e9;
    for (let k = 0; k < 10; k++) { draw(); if (k < 4) await new Promise((r) => setTimeout(r, 300)); }
    const M = v.marks?.marks, out = { bare: [many('bare')] };
    if (!M) { for (let i = 0; i < 2; i++) out.bare.push(many('bare')); return out; }
    const { disc } = await import('/src/world/spell-marks.ts'), names = ['burnt', 'frost', 'bloom', 'torn'], now = w.clock[0] / 60;
    Object.assign(out, { full: [], blown: [], hidden: [] });
    for (let i = 0; i < 2; i++) {
      for (let r = 0; r < 60; r++) M.lay(names[r % 4], disc(t.x - 20 + (r % 10) * 4.4, t.z - 14 + Math.floor(r / 10) * 5, 3.2), 1);
      M.ease?.(Infinity); out.squares = M.squares; for (let k = 0; k < 6; k++) draw();
      out.full.push(many('full')); for (let k = 0; k < 4; k++) M.blow(`b${i}${k}`, t.x + k * 3 - 5, t.z, 8, 1, now - 0.5); out.blown.push(many('blown'));
      M.mesh.visible = false; out.hidden.push(many('hidden')); M.mesh.visible = true; M.clear(); for (let k = 0; k < 6; k++) draw(); out.bare.push(many('bare'));
    }
    return out;
  }, x, y, soft ? 8 : 200, here)));
} finally { await b.close(); }
