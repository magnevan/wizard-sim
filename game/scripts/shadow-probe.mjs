// Temporary probe (issue 1076): what the sun's shadow map costs, and the most that keeping still shadows could save.
// full: as today. moving: the kit scene left out of the shadow pass (only what moves is drawn). none: map not redrawn.
import { writeFileSync } from 'node:fs';
process.env.PREVIEW_PORT ??= '4231';
const { ROOT, launchChrome, startPreview } = await import('./serve.mjs');
const soft = process.argv.includes('--soft');
const ROOMS = {
  opening: { shot: 'opening-start', at: { 'start court': [342, 168], road: [572, 262], battery: [605, 114], 'drill yard': [226, 182] } },
  trip: { shot: 'trip', sim: true, at: { village: [-264, -9], 'dark town': [-7, -54], camp: [176, 20], wood: [-190, -38] } },
  trip2: { shot: 'land', sim: true, at: { 'old wood': [217, -42] } },
};
const one = process.argv.includes('--one');
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const stop = await startPreview(), out = {};
try {
  const gl = soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
  const browser = await launchChrome({ headless: true, protocolTimeout: 1800000, args: gl });
  for (const room of names.length ? names : Object.keys(ROOMS)) {
    const R = ROOMS[room], page = await browser.newPage();
    page.on('pageerror', (e) => console.log('page error:', e.message));
    await page.setViewport(soft ? { width: 640, height: 400 } : { width: 1920, height: 1200 });
    await page.goto(`${ROOT}index.html?shot=${R.shot}${soft ? '&shadows=low&msaa=0' : ''}`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 1200000, polling: 500 });
    const err = await page.evaluate(() => window.__error); if (err) throw new Error(err);
    let first = true;
    for (const [spot, at] of Object.entries(R.at)) {
      const r = await page.evaluate(probe, at, Object.values(R.at)[0], first, !!R.sim, soft ? 1 : 10, soft ? 2 : 20); first = false;
      (out[room] ??= {})[spot] = r;
      console.log(room, spot, JSON.stringify(r));
      if (one) break;
    }
    out.gpu = await page.evaluate(() => { const g = window.wizardSim.view.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '?'; });
    await page.close();
  }
  await browser.close();
} finally { stop(); }
console.log('GPU', out.gpu);
writeFileSync('shots/shadow-probe.json', JSON.stringify(out, null, 1));

function probe([x, y], shotAt, first, sim, ROUNDS, N) {
  const W = window.wizardSim, v = W.view, w = W.world, R = v.renderer, g = R.getContext(), px = new Uint8Array(4);
  const sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
  const [ox, oy] = sim ? [0, 0] : (window.__off ??= first ? [w.bodies.x[0] - shotAt[0], w.bodies.y[0] - shotAt[1]] : null);
  let k = 0; for (let s = 0; s < w.seats.active.length; s++) if (w.seats.active[s]) { w.bodies.x[s] = x + ox + 2 * k; w.bodies.y[s] = y + oy + k; k++; }
  v.beforeStep(w); v.camera.reset();
  for (let i = 0; i < 40; i++) v.draw(w, 0, performance.now());
  const sm = R.shadowMap, P = (window.__probe ??= (() => {
    const p = { mode: 'full', passes: 0, calls: 0, tris: 0 }, inner = sm.render, casting = v.casting;
    sm.render = (...a) => {
      const c = R.info.render.calls, t = R.info.render.triangles;
      if (p.mode === 'moving') v.kit.root.visible = false;
      try { inner.apply(sm, a); } finally { v.kit.root.visible = true; }
      if (a[0].length) { p.passes++; p.calls += R.info.render.calls - c; p.tris += R.info.render.triangles - t; }
    };
    v.casting = () => (p.mode === 'moving' ? null : casting.call(v));
    return p;
  })());
  const set = (m) => { P.mode = m; sm.autoUpdate = m !== 'none'; };
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const run = (m) => {
    set(m); for (let i = 0; i < 6; i++) { P.passes = P.calls = P.tris = 0; v.render(); sync(); }
    const draws = [P.passes, P.calls, P.tris], cpu = [], frame = [];
    for (let i = 0; i < N; i++) { const a = performance.now(); v.render(); const b = performance.now(); sync(); cpu.push(b - a); frame.push(performance.now() - a); }
    const a = performance.now(); for (let i = 0; i < N; i++) v.render(); sync();
    return { cpu: mean(cpu), frame: mean(frame), flow: (performance.now() - a) / N, draws };
  };
  const rows = [], M = ['full', 'moving', 'none'];
  for (let i = 0; i < ROUNDS; i++) { const r = {}; for (const m of [...M, ...[...M].reverse()]) (r[m] ??= []).push(run(m)); rows.push(r); }
  set('full');
  const o = { draws: { full: rows[0].full[0].draws, moving: rows[0].moving[0].draws } };
  for (const key of ['cpu', 'frame', 'flow']) {
    const at = (r, m) => mean(r[m].map((q) => q[key]));
    const d = (a, b) => { const xs = rows.map((r) => at(r, a) - at(r, b)), q = mean(xs); return `${q.toFixed(2)}±${(2 * Math.sqrt(xs.reduce((s, z) => s + (z - q) ** 2, 0) / Math.max(1, xs.length - 1) / xs.length)).toFixed(2)}`; };
    o[key] = { full: +mean(rows.map((r) => at(r, 'full'))).toFixed(2), best: +Math.min(...rows.flatMap((r) => r.full.map((q) => q[key]))).toFixed(2), shadowMap: d('full', 'none'), couldSave: d('full', 'moving') };
  }
  return o;
}
