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
      const lod = (ratio, err) => { for (const o of rock) { const id = `${o.uuid}${ratio}`; if (!window.LOD[id]) { const G = o.geometry, P = G.attributes.position.array, c = G.boundingSphere.center; if (Math.hypot(c.x - v.camera.target.x, c.z - v.camera.target.z) > 70) continue; const src = o.userData.index; const t = Math.floor(src.length * ratio / 3) * 3; const [ix, e] = window.MS.simplify(src, P, 3, t, err / window.MS.getScale(P, 3), []); window.LOD[id] = { ix: new G.index.constructor(ix, 1), e: e * window.MS.getScale(P, 3) }; } o.__ix ??= o.geometry.index; o.geometry.index = window.LOD[id].ix; } };
      const full = () => { for (const o of rock) if (o.__ix) o.geometry.index = o.__ix; };
      const ro = (l, q) => { for (const o of l) o.renderOrder = q; };
      const V = {
        'as is': () => {},
        'floors last': () => ro(floor, 0.6),
        'rock, floors last': () => { ro(rock, 0.5); ro(floor, 0.6); },
        'floors, rock last': () => { ro(rock, 0.7); ro(floor, 0.6); },
        'rock front side': () => { for (const o of rock) { o.material.side = 0; o.material.needsUpdate = true; } },
        'rock 1/2': () => lod(0.5, 0.05),
        'rock 1/4': () => lod(0.25, 0.1),
        'no rock': () => { for (const o of rock) o.visible = false; },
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
      const errs = Object.entries(window.LOD).map(([k, e]) => e.e.toFixed(3)).slice(-6);
      const b0 = T['as is'];
      return { pics, txt: `rock ${rock.length} floor ${floor.length} err ${errs}\n` + Object.entries(T).map(([k, t]) => { const d = t.gpu.map((e, i) => b0.gpu[i] - e).sort((a, b) => a - b), df = t.f.map((e, i) => b0.f[i] - e).sort((a, b) => a - b); return `  ${k.padEnd(20)} gpu ${med(t.gpu).toFixed(1).padStart(6)} saved ${((d[2] + d[3]) / 2).toFixed(1).padStart(5)} [${d[1].toFixed(1)}..${d[4].toFixed(1)}]  frame ${med(t.f).toFixed(1)} saved ${((df[2] + df[3]) / 2).toFixed(1)}`; }).join('\n') };
    }, paths[n[0]].points[Number(n.slice(2))]);
    console.log(n, r.txt);
    for (const [k, u] of Object.entries(r.pics)) writeFileSync(`shots/ord/${n}-${k.replace(/\W+/g, '_')}.png`, Buffer.from(u.split(',')[1], 'base64'));
  }
} finally { await b?.close(); stop(); }
