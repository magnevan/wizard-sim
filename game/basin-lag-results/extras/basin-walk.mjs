// temporary: node scripts/basin-walk.mjs [--gpu] [--url http://...] [--size 1920x1200] [--out f] [--query q] [--step u per frame]
// Walks a wizard down from the shield fight's ramp to the burning Water well, through its beats, after the runner and on into the
// guards' yard, and prints each long frame with what the page asked of the graphics card in it (calls that blocked, programs and shapes
// drawn for the first time, bytes sent), and every program drawn for the first time.
import { writeFileSync } from 'node:fs';
import { ROOT, launchChrome, startPreview } from './serve.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const gpu = process.argv.includes('--gpu'), url = arg('url', ''), step = Number(arg('step', gpu ? 0 : 1.2));
const [width, height] = arg('size', gpu ? '1920x1200' : '320x200').split('x').map(Number);
const stop = url ? async () => {} : await startPreview();
const browser = await launchChrome({ headless: true, protocolTimeout: 3600000, args: [...(gpu ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--enable-precise-memory-info', `--window-size=${width},${height}`] });
try {
  const p = await browser.newPage();
  p.on('pageerror', (e) => console.log('page error:', e.message));
  await p.setViewport({ width, height });
  await p.evaluateOnNewDocument(() => {
    const G = window.__g = { slow: [], first: [], tex: 0, buf: 0, made: 0 }, P = WebGL2RenderingContext.prototype, seen = new Set(), ids = new Map();
    let cur = null, fbo = null; const drawnTo = new WeakMap(); let nf = 0;
    const wrap = (n, before) => { const f = P[n]; P[n] = function (...a) { before?.apply(this, a); const t = performance.now(), r = f.apply(this, a), ms = performance.now() - t; if (ms > 8) G.slow.push([n, +ms.toFixed(0)]); return r; }; };
    const size = (x) => (typeof x === 'number' ? x : x?.byteLength ?? 0);
    wrap('useProgram', (x) => { cur = x; }); wrap('bindFramebuffer', (_, x) => { fbo = x; if (x && !drawnTo.has(x)) drawnTo.set(x, ++nf); });
    wrap('linkProgram', (x) => { G.made++; ids.set(x, ids.size + 1); });
    const first = () => { if (!cur) return; const k = ids.get(cur); if (!seen.has(k)) { seen.add(k); G.first.push(cur); } };
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) wrap(n, first);
    wrap('bufferData', (_, d) => { G.buf += size(d); }); wrap('bufferSubData', (_, __, d, ___, n) => { G.buf += n ? n * (d.BYTES_PER_ELEMENT ?? 1) : size(d); });
    for (const n of ['texImage2D', 'texSubImage2D', 'texSubImage3D', 'texImage3D']) wrap(n, (...a) => { const o = a.at(-1), q = a.at(-2); G.tex += size(o) || (o?.width ? o.width * o.height * 4 : q?.byteLength ?? 0); });
    for (const n of ['compressedTexImage2D', 'compressedTexSubImage2D']) wrap(n, (...a) => { G.tex += size(a.find((x) => x?.byteLength)); });
    for (const n of ['getProgramParameter', 'getProgramInfoLog', 'getShaderParameter', 'getUniformLocation', 'getActiveUniform', 'readPixels', 'generateMipmap', 'finish', 'clientWaitSync', 'getQueryParameter', 'getError', 'compileShader', 'texStorage2D', 'clear', 'blitFramebuffer']) wrap(n);
  });
  await p.goto(`${url || ROOT}?at=shield&timerloop=1${gpu ? '' : '&shadows=low&msaa=0'}${arg('query') ? `&${arg('query')}` : ''}#opening`);
  await p.waitForFunction(() => !!window.wizardSim?.spikes && !window.wizardSim.view.busy, { timeout: 900000, polling: 200 });
  // --trace f: 25 s of Chrome's own timeline from the well on; what held any of its threads for over 150 ms goes to f
  const traced = arg('trace') ? (async () => {
    while (!(await p.evaluate(() => window.__nearWell).catch(() => false))) await new Promise((ok) => setTimeout(ok, 500));
    const cdp = await p.createCDPSession(), ev = [];
    cdp.on('Tracing.dataCollected', ({ value }) => { for (const e of value) if (e.ph === 'M' || (e.dur ?? 0) > 150000) ev.push(e); });
    const over = new Promise((ok) => cdp.once('Tracing.tracingComplete', ok));
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordUntilFull', includedCategories: ['toplevel', 'base', 'gpu', 'v8', 'v8.gc', 'disabled-by-default-v8.gc', 'devtools.timeline', 'blink.user_timing', 'cc', 'viz'] } });
    await new Promise((ok) => setTimeout(ok, 25000));
    await cdp.send('Tracing.end'); await over;
    const nm = {}; for (const e of ev) if (e.ph === 'M' && e.args?.name) nm[e.name === 'process_name' ? e.pid : `${e.pid}/${e.tid}`] = e.args.name;
    const x = ev.filter((e) => e.ph === 'X').sort((m, n) => m.ts - n.ts), z = x[0]?.ts ?? 0;
    writeFileSync(arg('trace'), x.map((e) => `${((e.ts - z) / 1e6).toFixed(2)}s ${(e.dur / 1000).toFixed(0)}ms cpu ${e.tdur === undefined ? '?' : (e.tdur / 1000).toFixed(0)}ms ${nm[e.pid] ?? e.pid} / ${nm[`${e.pid}/${e.tid}`] ?? e.tid} : ${e.name} ${JSON.stringify(e.args ?? {}).slice(0, 220)}`).join('\n'));
  })() : null;
  const r = await p.evaluate((step, gpu) => new Promise((done) => {
    const g = window.wizardSim, v = g.view, w = g.world, b = w.bodies, st = w.basin.state, G = window.__g, R = v.renderer, draw = v.draw.bind(v), bs = v.beforeStep.bind(v), as = v.afterStep.bind(v), rows = [], long = [], firsts = [], recent = [];
    w.flame.state[0] = 2; for (const k of Object.keys(w.flame.state)) if (Number(k) > 0) break;
    const way = [[45, -118], [45, -88], [51, -78], [59, -63], [108, -63], [131, -61], [138, -59], [131, -61], [138, -59], [148, -43], [139, -59]];
    const on = [[141, -45], [126, -35], [104, -21], [82, 0], [66, 11], [47, 20], [0, 20], [-30, 21], [-58, 34]];
    let leg = 0, along = 0, last = performance.now(), t0 = last, x = way[0][0], y = way[0][1], tail = 0, wait = 60, ss = 0, sim = 0, mode = 0, list = way;
    const known = new Map(R.info.programs.map((m) => [m.id, m.cacheKey])), born = [];
    const why = () => { for (const m of R.info.programs) if (!known.has(m.id)) { const k = m.cacheKey.split(','); let best = null, bd = 1e9; for (const o of known.values()) { const q = o.split(','); if (Math.abs(q.length - k.length) > 6) continue; let d = 0; for (let i = 0; i < Math.max(q.length, k.length); i++) if (q[i] !== k[i]) d++; if (d < bd) { bd = d; best = q; } } known.set(m.id, m.cacheKey); born.push([`${b.x[0].toFixed(0)},${b.y[0].toFixed(0)} p${st[0]}`, name(m.program), bd, best ? k.map((c, i) => (c === best[i] ? null : `#${i} ${String(best[i]).slice(0, 90)} -> ${c.slice(0, 90)}`)).filter(Boolean).slice(0, 4).join(' ; ') : 'nothing like it']); } };
    const name = (q) => { for (const m of R.info.programs) if (m.program === q) { let who = ''; for (const sc of [v.scene, v.spells?.stage?.scene]) sc?.traverse((o) => { if (who) return; for (const m2 of [].concat(o.material ?? [], o.customDepthMaterial ?? [])) if ([...(R.properties.get(m2).programs?.values() ?? [])].includes(m)) { const n = []; for (let a = o; a && n.length < 4; a = a.parent) if (a.name) n.push(a.name); who = `${m2.name || m2.type} on ${n.join(' < ') || o.type}`; break; } }); const src = R.getContext().getShaderSource(m.fragmentShader) ?? ''; return `${who || m.name || 'pass'} ${Math.round(src.length / 1024)}KB`; } return 'not three\'s'; };
    v.beforeStep = (...a) => { ss = performance.now(); return bs(...a); }; v.afterStep = (...a) => { const q = as(...a); sim += performance.now() - ss; return q; };
    v.draw = (...a) => {
      const d0 = performance.now(); draw(...a); const now = performance.now(), dt = now - last; last = now;
      const usual = [...recent].sort((m, n) => m - n)[recent.length >> 1] ?? dt; recent.push(dt); if (recent.length > 60) recent.shift();
      if (b.x[0] > 125) window.__nearWell = true;
      why(); const f = G.first.map(name), at = `${((now - t0) / 1000).toFixed(1)}s ${b.x[0].toFixed(0)},${b.y[0].toFixed(0)} basin ${st[0]} yard ${w.yardFire?.state?.[0]}`;
      const row = { at, ms: Math.round(dt), usual: Math.round(usual), draw: Math.round(now - d0), sim: Math.round(sim), slow: G.slow.splice(0), first: f, tex: +(G.tex / 1e6).toFixed(1), buf: +(G.buf / 1e6).toFixed(1), made: G.made }; G.first.length = 0; G.tex = G.buf = G.made = 0;
      rows.push([Math.round(now - t0), Math.round(dt), row.draw, row.sim, st[0], Math.round(b.x[0]), Math.round(b.y[0])]); sim = 0;
      if (f.length) firsts.push([at, ...f]);
      if (dt > usual + 40 || row.tex > 4 || row.buf > 8) long.push(row);
      const go = step || 5.5 * Math.min(0.1, dt / 1000);
      for (let s = 0; s < 4; s++) if (w.seats.active[s]) { b.hp[s] = b.maxHp[s]; b.downed[s] = 0; }
      if (wait > 0) wait--;
      else if (leg < list.length - 1) { along += go; const [x0, y0] = list[leg], [x1, y1] = list[leg + 1], d = Math.hypot(x1 - x0, y1 - y0), k = Math.min(1, along / d); x = x0 + (x1 - x0) * k; y = y0 + (y1 - y0) * k; if (k === 1) { leg++; along = 0; } }
      else if (mode === 0) { mode = 1; if (st[0] === 1) { st[0] = 2; st[1] = 0; } }
      else if (mode === 1) { st[3] = 1; const q = st[4] - 1; if (q >= 0) { mode = 2; list = on; leg = 0; along = 0; } }
      else if (++tail > (gpu ? 300 : 40)) { v.draw = draw; v.beforeStep = bs; v.afterStep = as; setTimeout(() => done({ born, rows, long, firsts, spikes: g.spikes.text(), gpu: window.__bench.gpu().renderer, heap: performance.memory?.usedJSHeapSize }), 1500); return; }
      for (let s = 0; s < 4; s++) if (w.seats.active[s]) { b.x[s] = x + s; b.y[s] = y; }
    };
  }), step, gpu);
  await traced;
  const med = (a) => [...a].sort((m, n) => m - n)[a.length >> 1];
  const L = [r.gpu, `${r.rows.length} frames in ${r.rows.at(-1)[0] / 1000} s, heap ${(r.heap / 1e6).toFixed(0)} MB`, '', 'every 3 s: t, frames, ms p50 / p95 / worst, draw p50, sim p50, basin phase, where'];
  for (let t = 0; t < r.rows.at(-1)[0]; t += gpu ? 3000 : 20000) { const q = r.rows.filter((z) => z[0] >= t && z[0] < t + (gpu ? 3000 : 20000)); if (!q.length) continue; const m = q.map((z) => z[1]).sort((a, c) => a - c); L.push(`${t / 1000}  ${q.length}  ${med(m)} / ${m[Math.floor(m.length * 0.95)]} / ${m.at(-1)}  draw ${med(q.map((z) => z[2]))} sim ${med(q.map((z) => z[3]))}  p${q[0][4]}  ${q[0][5]},${q[0][6]}`); }
  L.push('', 'programs made:', ...r.born.map((q) => q.join(' | ')), '', 'long frames, or much sent:', ...r.long.map((q) => `${q.at}: ${q.ms} ms (usual ${q.usual}; draw ${q.draw}, sim ${q.sim}) sent ${q.tex} MB pictures ${q.buf} MB shapes, ${q.made} programs made${q.slow.length ? `; blocked: ${q.slow.map(([n, m]) => `${n} ${m}`).join(', ')}` : ''}${q.first.length ? `; first drawn: ${q.first.join(' | ')}` : ''}`), '', 'programs first drawn:', ...r.firsts.map((q) => q.join(' | ')), '', r.spikes);
  console.log(L.join('\n')); if (arg('out')) writeFileSync(arg('out'), L.join('\n'));
} finally { await browser.close(); await stop(); }
