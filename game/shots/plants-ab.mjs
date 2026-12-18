// usage: node shots/plants-ab.mjs <paths.json> <spots> [toggles] : on/off cost of plant rendering parts, plus stills
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
process.env.PREVIEW_PORT = '4207';
const { ROOT, launchChrome, startPreview } = await import('../scripts/serve.mjs');
const paths = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const spots = process.argv[3].split(',').map((n) => [n, paths[n[0]].points[Number(n.slice(2))]]);
const only = (process.argv[4] ?? '').split(',').filter(Boolean);
mkdirSync('shots/plants', { recursive: true });
const stop = await startPreview(); let b;
try {
  b = await launchChrome({ headless: true, protocolTimeout: 1200000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1200 });
  p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 400)); });
  await p.goto(`${ROOT}index.html?shot=opening-start`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__ready === true || !!window.__error', { timeout: 900000, polling: 500 });
  for (const [name, at] of spots) {
    const { pics, ...r } = await p.evaluate(([x, y], only) => {
      const W = window.wizardSim, v = W.view, w = W.world, R = v.renderer, g = R.getContext(), px = new Uint8Array(4), stage = v.spells.stage;
      const sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
      for (const s of [0, 1]) { w.bodies.x[s] = x + 2 * s; w.bodies.y[s] = y + s; }
      v.beforeStep(w); v.camera.reset(); for (let i = 0; i < 40; i++) v.draw(w, 0, performance.now()); sync();
      const cards = [], proxies = [];
      v.scene.traverseVisible((o) => {
        if (!o.isMesh || Array.isArray(o.material)) return;
        if (o.material.customProgramCacheKey().startsWith('foliage-cards')) cards.push(o);
        else if (o.material.isMeshBasicMaterial && o.material.colorWrite === false && o.castShadow) proxies.push(o);
      });
      const cheapOf = (window.__cheap ??= new Map());
      const cheap = (m) => {
        if (cheapOf.has(m)) return cheapOf.get(m);
        const c = m.clone(); c.customProgramCacheKey = () => m.customProgramCacheKey() + '-cheap';
        c.onBeforeCompile = (sh, r2) => { m.onBeforeCompile(sh, r2); sh.fragmentShader = sh.fragmentShader.replace('if (diffuseColor.a < 0.02) discard;', 'if (diffuseColor.a < 0.02) discard; if (diffuseColor.a >= 0.02) { gl_FragColor = vec4(0.1, 0.18, 0.05, diffuseColor.a); return; }'); };
        cheapOf.set(m, c); return c;
      };
      const mats = new Map(cards.map((o) => [o, o.material])), samples = stage.samples;
      const T = {
        'plant shadows off': (on) => { for (const o of proxies) o.castShadow = !on; },
        'plant shadow shapes gone (both passes)': (on) => { for (const o of proxies) o.visible = !on; },
        'all shadows not redrawn': (on) => { R.shadowMap.autoUpdate = !on; },
        'leaf cards gone': (on) => { for (const o of cards) o.visible = !on; },
        'leaf cards flat colour': (on) => { for (const o of cards) o.material = on ? cheap(mats.get(o)) : mats.get(o); },
        'leaf cards receive no shadow': (on) => { for (const o of cards) o.receiveShadow = !on; },
        'msaa 2': (on) => { stage.samples = on ? 2 : samples; },
        'msaa 0': (on) => { stage.samples = on ? 0 : samples; },
        'effects off': (on) => { stage.noEffects = on; },
      };
      // the cards near to far along the fixed view, inside each mesh and mesh by mesh
      const F = [0, -Math.sin(46 * Math.PI / 180), -Math.cos(46 * Math.PI / 180)], idx = (window.__idx ??= new Map());
      const near = new Map();
      for (const o of cards) {
        if (!idx.has(o)) {
          const P = o.geometry.attributes.position, I = o.geometry.index.array, e = o.matrixWorld.elements, n = I.length / 6, k = new Float32Array(n);
          for (let i = 0; i < n; i++) { const j = I[i * 6], X = P.getX(j), Y = P.getY(j), Z = P.getZ(j); k[i] = (e[1] * X + e[5] * Y + e[9] * Z + e[13]) * F[1] + (e[2] * X + e[6] * Y + e[10] * Z + e[14]) * F[2]; }
          const ord = Array.from({ length: n }, (_, i) => i).sort((a, b) => k[a] - k[b]), out = new I.constructor(I.length);
          ord.forEach((c, i) => out.set(I.subarray(c * 6, c * 6 + 6), i * 6));
          idx.set(o, { was: I.slice(), sorted: out, near: n ? k[ord[0]] : 0 });
        }
        near.set(o, idx.get(o).near);
      }
      const rank = new Map([...cards].sort((a, b) => near.get(a) - near.get(b)).map((o, i) => [o, i]));
      const sortIn = (on) => { for (const o of cards) { o.geometry.index.array.set(on ? idx.get(o).sorted : idx.get(o).was); o.geometry.index.needsUpdate = true; } };
      const order = (on, base) => { for (const o of cards) o.renderOrder = on ? base + rank.get(o) / 1e4 : 0; };
      const pre = [];
      T['sorted inside'] = sortIn;
      T['sorted, drawn last'] = (on) => { sortIn(on); order(on, 0.1); };
      T['sorted, drawn first'] = (on) => { sortIn(on); order(on, -0.9); };
      T['drawn last only'] = (on) => { for (const o of cards) o.renderOrder = on ? 0.1 : 0; };
      T['depth first, sorted, last'] = (on) => {
        sortIn(on);
        if (on) for (const o of cards) { const c = o.clone(false), m = cheap(mats.get(o)); m.colorWrite = false; c.material = m; c.castShadow = false; c.renderOrder = 0.1 + rank.get(o) / 1e4; o.parent.add(c); c.matrixAutoUpdate = false; c.matrixWorld.copy(o.matrixWorld); o.renderOrder = 0.3 + rank.get(o) / 1e4; pre.push(c); }
        else { for (const c of pre.splice(0)) c.removeFromParent(); for (const o of cards) o.renderOrder = 0; }
      };
      const run = () => { for (let i = 0; i < 4; i++) { v.render(); sync(); } let c = 0, f = 0; for (let i = 0; i < 12; i++) { const s = performance.now(); v.render(); c += performance.now() - s; sync(); f += performance.now() - s; } return [c / 12, f / 12]; };
      const m = (a, i) => a.reduce((s, e) => s + e[i], 0) / a.length, se = (a, i) => Math.sqrt(a.reduce((s, e) => s + (e[i] - m(a, i)) ** 2, 0) / (a.length - 1) / a.length) * 2;
      const out = {}, pics = {}, pic = () => { v.render(); return R.domElement.toDataURL('image/png'); };
      pics.base = pic();
      let gpuName = ''; { const e = g.getExtension('WEBGL_debug_renderer_info'); gpuName = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; }
      for (const [k, set] of Object.entries(T)) {
        if (only.length && !only.some((o) => k.includes(o))) continue;
        set(true); run(); if (/shadows off|flat|msaa|no shadow|sorted|drawn/.test(k)) pics[k.replace(/\W+/g, '-')] = pic(); set(false); run();
        const d = [], base = [];
        for (let q = 0; q < 6; q++) { const r = {}; for (const st of q % 2 ? [1, 0] : [0, 1]) { set(!!st); r[st] = run(); } base.push(r[0]); d.push([r[0][0] - r[1][0], r[0][1] - r[1][1]]); }
        set(false);
        out[k] = `base ${m(base, 1).toFixed(1)}  frame saved ${m(d, 1).toFixed(1)}±${se(d, 1).toFixed(1)}  script saved ${m(d, 0).toFixed(2)}±${se(d, 0).toFixed(2)}`;
      }
      const tri = (l) => l.reduce((s, o) => s + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, 0);
      return { gpuName, cards: [cards.length, tri(cards)], proxies: [proxies.length, tri(proxies)], out, pics };
    }, at, only);
    console.log(`\n${name} cards ${r.cards} proxies ${r.proxies} ${r.gpuName}`);
    for (const [k, t] of Object.entries(r.out)) console.log(`  ${k.padEnd(40)}${t}`);
    for (const [k, u] of Object.entries(pics)) writeFileSync(`shots/plants/${name}-${k}.png`, Buffer.from(u.split(',')[1], 'base64'));
  }
} finally { await b?.close(); stop(); }
