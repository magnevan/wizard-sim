// variants of draw order and rock detail, GPU time by timer query over the whole colour pass, switched in turn in one page
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
process.env.PREVIEW_PORT = '4207';
const { ROOT, launchChrome, startPreview } = await import('../scripts/serve.mjs');
const paths = JSON.parse(readFileSync('shots/paths3.json', 'utf8')), spots = process.argv[2].split(',');
mkdirSync('shots/ord', { recursive: true });
const stop = await startPreview(); let b;
try {
  b = await launchChrome({ headless: true, protocolTimeout: 900000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1200 });
  await p.goto(`${ROOT}index.html?shot=opening-start`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600000, polling: 500 });
  await p.addScriptTag({ type: 'module', content: readFileSync('node_modules/meshoptimizer/meshopt_simplifier.js', 'utf8').replace(/export\s*\{[^}]*\}\s*;?/, '') + '\nwindow.MS = MeshoptSimplifier;' });
  await p.waitForFunction('!!window.MS'); await p.evaluate(() => window.MS.ready);
  for (const n of spots) {
    const r = await p.evaluate(async ([x, y]) => {
      const W = window.wizardSim, v = W.view, w = W.world, R = v.renderer, g = R.getContext(), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
      const E = g.getExtension('EXT_disjoint_timer_query_webgl2');
      for (const s of [0, 1]) { w.bodies.x[s] = x + 2 * s; w.bodies.y[s] = y + s; }
      v.beforeStep(w); v.camera.reset(); for (let i = 0; i < 40; i++) v.draw(w, 0, 100000 + i * 16); sync();
      const key = (m) => String(m?.customProgramCacheKey?.() ?? '');
      let root = v.camera && v.kit.root ? v.kit.root : null; let sc = null; const rr = R.render; R.render = function (s, c) { if (!sc) { let t = 0; s.traverse(() => t++); if (t > 3000) sc = s; } rr.call(this, s, c); }; v.render(); R.render = rr;
      const rock = [], floor = [];
      sc.traverse((o) => { if (!o.isMesh || Array.isArray(o.material)) return; const k = key(o.material); if (k.startsWith('cliff-ledges') && o.geometry.index && o.parent?.name === 'kit-batches') rock.push(o); else if (/^tp[35]m0s\d|^tp5m0s-1v4/.test(k)) floor.push(o); });
      window.LOD ??= {};
      const fr = (o) => o.geometry.boundingSphere && true;
      const mk = (o, ratio, err) => { const id = `${o.uuid}${ratio}|${err}`; if (window.LOD[id]) return window.LOD[id]; const G = o.geometry, P = G.attributes.position.array, c = G.boundingSphere.center; if (Math.hypot(c.x - v.camera.target.x, c.z - v.camera.target.z) > 110) return null; const src = o.userData.index, nv = P.length / 3, N = G.attributes.normal.array, U = G.attributes.uv.array, A = new Float32Array(nv * 5); for (let i = 0; i < nv; i++) { A[i * 5] = N[i * 3]; A[i * 5 + 1] = N[i * 3 + 1]; A[i * 5 + 2] = N[i * 3 + 2]; A[i * 5 + 3] = U[i * 2]; A[i * 5 + 4] = U[i * 2 + 1]; } const sc1 = window.MS.getScale(P, 3); const [ix, e] = window.MS.simplifyWithAttributes(src, P, 3, A, 5, [0.5, 0.5, 0.5, 1, 1], null, Math.floor(src.length * ratio / 3) * 3, err / sc1, []); return window.LOD[id] = { ix, e: e * sc1, r: ix.length / src.length }; };
      const lod = (cr, ce, sr, se) => { for (const o of rock) { const c = cr < 1 ? mk(o, cr, ce) : { ix: o.userData.index }, s = sr < 1 ? mk(o, sr, se) : c; if (!c || !s) continue; o.__ix ??= o.geometry.index; const all = new Uint32Array(c.ix.length + s.ix.length); all.set(c.ix); all.set(s.ix, c.ix.length); const k = `${cr}${ce}${sr}${se}`; o.__b ??= {}; const at = (o.__b[k] ??= new o.geometry.index.constructor(all, 1)); o.geometry.index = at; o.geometry.setDrawRange(0, c.ix.length); o.onBeforeShadow = () => o.geometry.setDrawRange(c.ix.length, s.ix.length); o.onAfterShadow = () => o.geometry.setDrawRange(0, c.ix.length); } };
      const full = () => { for (const o of rock) if (o.__ix) { o.geometry.index = o.__ix; o.geometry.setDrawRange(0, Infinity); delete o.onBeforeShadow; delete o.onAfterShadow; } };
      const ro = (l, q) => { for (const o of l) o.renderOrder = q; };
      const V = {
        'as is': () => {},
        'after': () => { ro(rock, 0.1); },
        'after shadow low': () => { ro(rock, 0.1); lod(1, 0, 0.15, 0.15); },
        'after c03 shadow low': () => { ro(rock, 0.1); lod(0.2, 0.03, 0.15, 0.15); },
        'after c06 shadow low': () => { ro(rock, 0.1); lod(0.2, 0.06, 0.15, 0.15); },
      };
      const reset = () => { ro(rock, 0); ro(floor, 0); full(); for (const o of rock) { o.visible = true; if (o.material.side !== 2) { o.material.side = 2; o.material.needsUpdate = true; } } };
      const pics = {}, T = {}; for (const k in V) T[k] = { gpu: [], f: [] };
      const gpu = async () => { const q = g.createQuery(); g.beginQuery(E.TIME_ELAPSED_EXT, q); const s = performance.now(); v.render(); g.endQuery(E.TIME_ELAPSED_EXT); sync(); const f = performance.now() - s; for (let i = 0; i < 200 && !g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE); i++) await new Promise((ok) => setTimeout(ok, 2)); const ms = g.getQueryParameter(q, g.QUERY_RESULT) / 1e6; g.deleteQuery(q); return [ms, f]; };
      const med = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];
      for (let q = 0; q < 6; q++) for (const k of q % 2 ? Object.keys(V).reverse() : Object.keys(V)) {
        reset(); V[k](); for (let i = 0; i < 3; i++) { v.render(); sync(); }
        if (!q) pics[k] = (v.render(), R.domElement.toDataURL('image/png'));
        const a = []; for (let i = 0; i < 5; i++) a.push(await gpu()); T[k].gpu.push(med(a.map((e) => e[0]))); T[k].f.push(med(a.map((e) => e[1])));
      }
      reset();
      const errs = Object.entries(window.LOD).map(([k, e]) => k.slice(36) + ' ' + e.e.toFixed(3) + ' ' + e.r.toFixed(2)).slice(-6);
      const b0 = T['as is'];
      return { pics, txt: `rock ${rock.length} floor ${floor.length} err ${errs}\n` + Object.entries(T).map(([k, t]) => { const d = t.gpu.map((e, i) => b0.gpu[i] - e).sort((a, b) => a - b), df = t.f.map((e, i) => b0.f[i] - e).sort((a, b) => a - b); return `  ${k.padEnd(20)} gpu ${med(t.gpu).toFixed(1).padStart(6)} saved ${((d[2] + d[3]) / 2).toFixed(1).padStart(5)} [${d[1].toFixed(1)}..${d[4].toFixed(1)}]  frame ${med(t.f).toFixed(1)} saved ${((df[2] + df[3]) / 2).toFixed(1)}`; }).join('\n') };
    }, paths[n[0]].points[Number(n.slice(2))]);
    console.log(n, r.txt);
    for (const [k, u] of Object.entries(r.pics)) writeFileSync(`shots/ord/${n}-${k.replace(/\W+/g, '_')}.png`, Buffer.from(u.split(',')[1], 'base64'));
  }
} finally { await b?.close(); stop(); }
