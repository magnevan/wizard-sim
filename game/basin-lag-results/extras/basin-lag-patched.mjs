// throwaway: node scripts/basin-lag.mjs [--gpu] [--size 1920x1200] [--dpr 1] [--out f.json] [--parts live,spots] [--query q]
import { writeFileSync } from 'node:fs';
import { ROOT, launchChrome, startPreview } from './serve.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const gpu = process.argv.includes('--gpu'), quick = process.argv.includes('--quick');
const [width, height] = arg('size', gpu ? '1920x1200' : '480x300').split('x').map(Number), dpr = Number(arg('dpr', '1'));
const parts = arg('parts', 'spots,live').split(',');
const stop = await startPreview();
const browser = await launchChrome({ headless: true, protocolTimeout: 3600000, args: [...(gpu ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), `--window-size=${width},${height}`] });
const out = {};
try {
  const p = await browser.newPage();
  p.on('pageerror', (e) => console.log('page error:', e.message));
  await p.setViewport({ width, height, deviceScaleFactor: dpr });
  await p.goto(`${ROOT}?at=water&timerloop=1${gpu ? '' : '&shadows=low&msaa=0'}${arg('query') ? `&${arg('query')}` : ''}#opening`);
  await p.waitForFunction(() => !!window.wizardSim?.spikes && !window.wizardSim.view.busy, { timeout: 900000, polling: 200 });
  out.gpu = await p.evaluate(() => window.__bench.gpu()); console.log(JSON.stringify(out.gpu));
  await p.evaluate(() => { const w = window.wizardSim.world; window.__hold = setInterval(() => { for (let s = 0; s < 4; s++) if (w.seats.active[s]) { w.bodies.hp[s] = w.bodies.maxHp[s]; w.bodies.downed[s] = 0; } }, 50); });
  if (parts.includes('spots')) {
    await new Promise((r) => setTimeout(r, 4000));
    const spots = { pin: [124, -60.8], 'by the fire': [137, -59], 'at the stone': [148, -44], 'ramp foot': [108, -66], 'up the road': [108, -90] };
    out.spots = {};
    for (const [name, at] of Object.entries(spots).filter(([n]) => !arg('only') || arg('only').split(',').includes(n.replace(/ /g, '-')))) {
      await p.evaluate(([x, y]) => { const w = window.wizardSim.world; clearInterval(window.__at); window.__at = setInterval(() => { for (let s = 0; s < 4; s++) if (w.seats.active[s]) { w.bodies.x[s] = x + s; w.bodies.y[s] = y; } }, 15); }, at);
      await new Promise((r) => setTimeout(r, gpu ? 6000 : 25000));
      const r = await p.evaluate((reps, n, pick) => {
        const W = window.wizardSim, v = W.view, w = W.world, g = v.renderer.getContext(), px = new Uint8Array(4), sync = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
        const time = () => { sync(); const s = performance.now(); for (let i = 0; i < n; i++) v.render(); sync(); return (performance.now() - s) / n; };
        const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
        // every group of effect meshes with a shader of its own: by name, or the nearest named parent
        const groups = new Map();
        const label = (o) => { for (let q = o; q; q = q.parent) if (q.name) return q === o ? q.name : `${q.name}>`; return '?'; };
        const seen = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
        const roots = new Set(); for (const c of Object.values(v)) if (c?.isScene) roots.add(c); if (v.scene) roots.add(v.scene);
        for (const c of Object.values(v)) if (c && typeof c === 'object') for (const d of Object.values(c)) if (d?.isScene) roots.add(d);
        for (const R of roots) R.traverse((o) => { if (!o.isMesh && !o.isPoints) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m?.isShaderMaterial || !seen(o) || !o.layers.mask) return; const k = `${label(o)}#${m.id}`; (groups.get(k) ?? groups.set(k, []).get(k)).push(o); });
        time(); const base = [], cpu = [];
        for (let i = 0; i < 15; i++) { const s = performance.now(); v.render(); cpu.push(performance.now() - s); sync(); }
        const row = { counts: {}, calls: v.info?.calls, tris: v.info?.triangles, groups: {}, cats: {}, roots: roots.size, surfFire: 0 };
        for (const k of w.surf.kind) if (k === 3) row.surfFire++;
        for (let i = 0; i < 5; i++) base.push(time()); row.ms = med(base); row.cpu = med(cpu);
        const ab = (off, on) => { const d = []; for (let i = 0; i < reps; i++) { const a = time(); off(); const b = time(), c = time(); on(); const e = time(); d.push((a + e - b - c) / 2); } return +med(d).toFixed(2); };
        const hide = (os) => { const was = os.map((o) => o.layers.mask); return [() => os.forEach((o) => { o.layers.mask = 0; }), () => os.forEach((o, i) => { o.layers.mask = was[i]; })]; };
        const all = [...groups.values()].flat(); if (all.length) row['all effect shaders'] = ab(...hide(all));
        for (const [k, os] of groups) if (!pick || pick.split(',').some((q) => k.startsWith(q))) row.groups[`${k} x${os.length}`] = ab(...hide(os));
        for (const c of pick ? [] : ['foliage', 'water', 'ground', 'bodies', 'props', 'effects', 'buildings', 'shadows']) { try { row.cats[c] = ab(() => v.switches.hide(c, true), () => v.switches.hide(c, false)); } catch (e) { row.cats[c] = String(e.message).slice(0, 60); } }
        const t = []; for (let i = 0; i < 20; i++) { const s = performance.now(); v.draw(w, 0, performance.now()); t.push(performance.now() - s); sync(); } row.drawCpu = med(t);
        return row;
      }, quick ? 1 : 5, quick ? 1 : 8, arg('pick', ''));
      r.groups = Object.fromEntries(Object.entries(r.groups).sort((a, b) => b[1] - a[1]).slice(0, 14));
      out.spots[name] = r; console.log(name, JSON.stringify(r, null, 1));
      if (arg('shots')) await p.screenshot({ path: `${arg('shots')}-${name.replace(/\W/g, '-')}.png` });
    }
    await p.evaluate(() => clearInterval(window.__at));
  }
  if (parts.includes('live')) {
    if (parts.includes('spots')) await p.reload(), await p.waitForFunction(() => !!window.wizardSim?.spikes && !window.wizardSim.view.busy, { timeout: 900000, polling: 200 });
    out.live = await p.evaluate((limit) => new Promise((done) => {
      const g = window.wizardSim, v = g.view, w = g.world, b = w.bodies, st = w.basin.state, draw = v.draw.bind(v), bs = v.beforeStep.bind(v), as = v.afterStep.bind(v), rows = [];
      const way = [[108, -66], [124, -60.8], [137, -61], [137, -58], [124, -61], [112, -62], [124, -60.8], [139, -59], [148, -43], [139, -59]];
      let last = performance.now(), leg = 0, along = 0, step = 0, ss = 0, t0 = last, moved = false, x = way[0][0], y = way[0][1];
      v.beforeStep = (...a) => { ss = performance.now(); return bs(...a); }; v.afterStep = (...a) => { const r = as(...a); step += performance.now() - ss; return r; };
      v.draw = (...a) => {
        const d0 = performance.now(); draw(...a); const now = performance.now(), dt = now - last; last = now;
        rows.push([+(now - t0).toFixed(0), +dt.toFixed(1), +(now - d0).toFixed(1), +step.toFixed(1), st[0], +b.x[0].toFixed(1), +b.y[0].toFixed(1)]); step = 0;
        const s = Math.min(0.1, dt / 1000);
        for (let k = 0; k < 4; k++) if (w.seats.active[k]) { b.hp[k] = b.maxHp[k]; b.downed[k] = 0; }
        if (leg < way.length - 1) { along += 5.5 * s; const [x0, y0] = way[leg], [x1, y1] = way[leg + 1], d = Math.hypot(x1 - x0, y1 - y0), k = Math.min(1, along / d); x = x0 + (x1 - x0) * k; y = y0 + (y1 - y0) * k; if (k === 1) { leg++; along = 0; } }
        else if (!moved && st[0] === 1) { moved = true; st[0] = 2; st[1] = 0; }
        else { st[3] = 1; const r = st[4] - 1; if (r >= 0 && w.basin.tag[r] === 3) { const dx = b.x[r] - x, dy = b.y[r] - y, d = Math.hypot(dx, dy); if (d > 5) { const q = Math.min(d - 5, 6.5 * s); x += (dx / d) * q; y += (dy / d) * q; } } }
        for (let k = 0; k < 4; k++) if (w.seats.active[k]) { b.x[k] = x + k; b.y[k] = y; }
        if (st[0] === 6 || now - t0 > limit) { v.draw = draw; v.beforeStep = bs; v.afterStep = as; setTimeout(() => done({ rows, spikes: g.spikes.text() }), 1500); }
      };
    }), Number(arg('limit', '110000')));
    const rows = out.live.rows, med = (a) => a.sort((m, n) => m - n)[a.length >> 1];
    console.log('live, by phase and 3 s:  t  n  ms p50 p95 max | draw cpu p50 | steps ms p50 | where');
    for (let t = 0; t < rows.at(-1)[0]; t += 3000) { const r = rows.filter((q) => q[0] >= t && q[0] < t + 3000); if (!r.length) continue; const m = r.map((q) => q[1]).sort((a, c) => a - c); console.log(`p${r[0][4]} ${String(t / 1000).padStart(4)} ${String(r.length).padStart(4)}  ${m[m.length >> 1]} ${m[Math.floor(m.length * 0.95)]} ${m.at(-1)} | ${med(r.map((q) => q[2]))} | ${med(r.map((q) => q[3]))} | ${r[0][5]},${r[0][6]}`); }
    console.log(out.live.spikes);
  }
  if (arg('out')) writeFileSync(arg('out'), JSON.stringify(out));
} finally { await browser.close(); await stop(); }
