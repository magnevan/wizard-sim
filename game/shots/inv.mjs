// what is drawn at a station, by category and material: inventory only, no timing
import { readFileSync } from 'node:fs';
process.env.PREVIEW_PORT = '4207';
const { ROOT, launchChrome, startPreview } = await import('../scripts/serve.mjs');
const paths = JSON.parse(readFileSync('shots/paths3.json', 'utf8')), spots = process.argv[2].split(',');
const stop = await startPreview(); let b;
try {
  b = await launchChrome({ headless: true, protocolTimeout: 900000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1200 });
  await p.goto(`${ROOT}index.html?shot=opening-start`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600000, polling: 500 });
  for (const n of spots) console.log(n, await p.evaluate(([x, y]) => {
    const W = window.wizardSim, v = W.view, w = W.world, R = v.renderer;
    for (const s of [0, 1]) { w.bodies.x[s] = x + 2 * s; w.bodies.y[s] = y + s; }
    v.beforeStep(w); v.camera.reset(); for (let i = 0; i < 40; i++) v.draw(w, 0, performance.now());
    const G = new Map(), rb = R.renderBufferDirect;
    const keys = new Map();
    R.renderBufferDirect = function (cam, scene, geo, mat, o, group) {
      const t0 = R.info.render.triangles; rb.call(this, cam, scene, geo, mat, o, group);
      let c = null, q = o; while (q && !c) { c = q.userData.cat ?? (q.userData.floor ? 'floor' : null); q = q.parent; }
      const sh = cam.isOrthographicCamera ? 'shadow' : 'colour', om = o.material;
      const k = `${sh} ${c} ${om.type ?? '?'}:${om.name || ''} ${String(om.customProgramCacheKey?.() ?? '').slice(0, 24).replace(/\s+/g, ' ')} `;
      const r = G.get(k) ?? [0, 0]; r[0]++; r[1] += R.info.render.triangles - t0; G.set(k, r);
    };
    v.render(); delete R.renderBufferDirect; R.renderBufferDirect = rb;
    let A = 0; for (const r of G.values()) A += r[1];
    return `total ${A}\n` + [...G].sort((a, b) => b[1][1] - a[1][1]).slice(0, 16).map(([k, r]) => `  ${String(r[1]).padStart(8)} ${String(r[0]).padStart(4)}  ${k}`).join('\n');
  }, paths[n[0]].points[Number(n.slice(2))]));
} finally { await b?.close(); stop(); }
