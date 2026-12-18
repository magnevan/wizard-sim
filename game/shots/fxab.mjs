import { readFileSync } from 'node:fs';
process.env.PREVIEW_PORT = '4207';
const { ROOT, launchChrome, startPreview } = await import('../scripts/serve.mjs');
const paths = JSON.parse(readFileSync('shots/paths3.json', 'utf8'));
const stop = await startPreview(); let b;
try {
  b = await launchChrome({ headless: true, protocolTimeout: 900000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1200 });
  await p.goto(`${ROOT}index.html?shot=opening-start`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600000, polling: 500 });
  for (const n of ['B-07']) console.log(n, JSON.stringify(await p.evaluate(([x, y]) => {
    const W = window.wizardSim, v = W.view, w = W.world, R = v.renderer, st = v.spells.stage, g = R.getContext(), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
    for (const s of [0, 1]) { w.bodies.x[s] = x + 2 * s; w.bodies.y[s] = y + s; }
    v.beforeStep(w); v.camera.reset(); for (let i = 0; i < 40; i++) v.draw(w, 0, performance.now()); sync();
    const dm = st.drawMask, sc = st.scene, rings = []; sc.traverseVisible((o) => { if (o.isMesh && o.parent?.name === 'standins' && o.material.isMeshBasicMaterial) rings.push(o); });
    const rr = R.render, RT = st.rt.constructor; let extra = null;
    const T = {
      'second depth resolve left out': (on) => { R.render = on ? function (sn, c) { const t = R.getRenderTarget(); if (sn === sc && t === st.rt) { t.resolveDepthBuffer = false; rr.call(R, sn, c); t.resolveDepthBuffer = true; } else rr.call(R, sn, c); } : rr; },
      'the old separate tone map put back (negative = it cost this)': (on) => { st.__o ??= st.output; if (on) { extra ??= new RT(1920, 1200, { type: 1016, depthBuffer: false }); st.output = function (r, src, box) { this.out.render(r, extra, src, 0, false); return Object.getPrototypeOf(this).output.call(this, r, src, box); }; } else delete st.output; },
    };
    const med = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];
    const run = () => { for (let i = 0; i < 5; i++) { v.render(); sync(); } const c = [], f = []; for (let i = 0; i < 15; i++) { const s = performance.now(); v.render(); c.push(performance.now() - s); sync(); f.push(performance.now() - s); } return [med(c), med(f)]; };
    const out = { rings: rings.length };
    for (const [k, set] of Object.entries(T)) {
      const d = [], bs = []; for (let q = 0; q < 12; q++) { const r = {}; for (const s of q % 2 ? [1, 0] : [0, 1]) { set(!!s); r[s] = run(); } d.push([0, 1].map((i) => r[0][i] - r[1][i])); bs.push(r[0][1]); }
      set(false);
      const q = (i) => { const a = d.map((e) => e[i]).sort((x, y) => x - y); return `${((a[5] + a[6]) / 2).toFixed(2)} [${a[3].toFixed(2)}..${a[8].toFixed(2)}]`; };
      out[k] = `base ${med(bs).toFixed(1)}  frame saved ${q(1)}  script saved ${q(0)}`;
    }
    out.batchMs = v.kit.timings; return out;
  }, paths[n[0]].points[Number(n.slice(2))]), null, 1));
} finally { await b?.close(); stop(); }
