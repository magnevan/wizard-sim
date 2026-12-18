// GPU time per group of draws, by timer queries round each run of draws of one material (colour and shadow)
import { readFileSync } from 'node:fs';
process.env.PREVIEW_PORT = '4207';
const { ROOT, launchChrome, startPreview } = await import('../scripts/serve.mjs');
const paths = JSON.parse(readFileSync('shots/paths3.json', 'utf8')), spots = process.argv[2].split(',');
const stop = await startPreview(); let b;
try {
  b = await launchChrome({ headless: true, protocolTimeout: 900000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--enable-webgl-developer-extensions', '--enable-privileged-webgl-extension'] });
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1200 });
  await p.goto(`${ROOT}index.html?shot=opening-start`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600000, polling: 500 });
  for (const n of spots) console.log(n, await p.evaluate(async ([x, y]) => {
    const W = window.wizardSim, v = W.view, w = W.world, R = v.renderer, g = R.getContext(), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
    const E = g.getExtension('EXT_disjoint_timer_query_webgl2'); if (!E) return 'no timer';
    for (const s of [0, 1]) { w.bodies.x[s] = x + 2 * s; w.bodies.y[s] = y + s; }
    v.beforeStep(w); v.camera.reset(); for (let i = 0; i < 40; i++) v.draw(w, 0, performance.now()); sync();
    const rb = R.renderBufferDirect; let cur = null, list = null, seq = null;
    const cat = (o) => { let q = o; while (q) { if (q.userData.cat) return q.userData.cat; q = q.parent; } return 'other'; };
    const end = () => { if (cur) { g.endQuery(E.TIME_ELAPSED_EXT); cur = null; } };
    R.renderBufferDirect = function (cam, scene, geo, mat, o, group) {
      const om = o.material, k = `${cam.isOrthographicCamera ? 'S' : 'C'} ${cat(o)} ${String(om.type).replace('Mesh', '').replace('Material', '')} ${om.name || ''} ${String(om.customProgramCacheKey?.() ?? '').slice(0, 26).replace(/\s+/g, ' ')} #${om.id} o${o.renderOrder > -1 && o.renderOrder < 0 ? 'L' : o.renderOrder}${om.transparent ? ' T' : ''}`;
      if (!cur || cur.k !== k) { end(); const q = g.createQuery(); g.beginQuery(E.TIME_ELAPSED_EXT, q); cur = { k, q }; list.push(cur); }
      const t = R.info.render.triangles; rb.call(this, cam, scene, geo, mat, o, group); cur.t = (cur.t ?? 0) + R.info.render.triangles - t;
    };
    const A = new Map(); const N = 6; const tot = [];
    for (let f = 0; f < N; f++) {
      list = []; const s = performance.now(); v.render(); end(); sync(); tot.push(performance.now() - s);
      const L = list; for (let i = 0; i < 200 && !g.getQueryParameter(L.at(-1).q, g.QUERY_RESULT_AVAILABLE); i++) await new Promise((ok) => setTimeout(ok, 10));
      const F = new Map();
      L.forEach((e, i) => { const ms = g.getQueryParameter(e.q, g.QUERY_RESULT) / 1e6; g.deleteQuery(e.q); const r = F.get(e.k) ?? { ms: 0, t: 0, at: i }; r.ms += ms; r.t += e.t; F.set(e.k, r); });
      for (const [k, r] of F) (A.get(k) ?? A.set(k, []).get(k)).push(r);
    }
    R.renderBufferDirect = rb;
    const rows = [...A].map(([k, l]) => { const m = l.map((r) => r.ms).sort((a, b) => a - b); return { k, ms: m[m.length >> 1], t: l[0].t, at: l[0].at }; });
    const sum = (c) => rows.filter((r) => r.k[0] === c).reduce((s, r) => s + r.ms, 0).toFixed(1);
    return `frame ${tot.map((t) => t.toFixed(0))}  shadow ${sum('S')} colour ${sum('C')} ms GPU\n` + rows.sort((a, b) => b.ms - a.ms).slice(0, 18).map((r) => `  ${r.ms.toFixed(2).padStart(6)} ms ${String(r.t).padStart(8)} @${String(r.at).padStart(3)}  ${r.k}`).join('\n');
  }, paths[n[0]].points[Number(n.slice(2))]));
} finally { await b?.close(); stop(); }
