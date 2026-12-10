// usage: node scripts/gpu-parts.mjs [--room court] [--at "91.5,95.5"] [--query "msaa=2"] [--frames 30] [--size 1920x1080] [--min 0.3] [--only regex] [--json out.json] [--eval file.js]
// What each part of a still scene costs on the real GPU: loads the 3D page in headless Chrome (the profiler's build,
// shots/profile/build: run `npm run profile` once first, and again after a change), stands two wizards at --at
// (scene u), and times the frame (GPU waited on) with one thing changed at a time, each against a baseline measured
// right before and after it:
//   - the scene's meshes grouped by material and kind, each group hidden (its triangles and draw calls listed);
//   - the passes: no shadow pass, a frozen shadow map, no MSAA, half resolution, no effects scene.
// It prints a table sorted by ms saved (groups saving under --min ms are summed) and can write it as JSON.
// A group's saving is what the frame loses without it, not its share: overdraw and shared state make the parts overlap.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { findChrome, CLIENT } from './serve.mjs';

const GAME = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const room = opt('room', 'court'), at = opt('at', '91.5,95.5').split(',').map(Number), query = opt('query', '');
const frames = Number(opt('frames', '30')), size = opt('size', '1920x1080').split('x').map(Number), min = Number(opt('min', '0.3'));
const only = opt('only', ''), jsonOut = opt('json', ''), evalFile = opt('eval', '');
const BUILD = join(GAME, 'shots/profile/build');
if (!existsSync(join(BUILD, 'index.html'))) { console.log('no build in shots/profile/build: run `npm run profile -- court-idle --ticks 1` first'); process.exit(1); }

const PORT = Number(process.env.PREVIEW_PORT) || 4198, ROOT = `http://localhost:${PORT}/`;
try { await fetch(ROOT); console.log(`port ${PORT} is in use: set PREVIEW_PORT`); process.exit(1); } catch { /* free */ }
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--outDir', BUILD], { cwd: CLIENT, shell: true, stdio: 'ignore' });
const stopServer = () => { if (server.exitCode === null) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); else server.kill(); } };
process.on('exit', stopServer);

/** In the page: the timing loop, the scene's groups and the experiments, on window.__parts. */
function setup() {
  const { view, world } = window.wizardSim;
  const stage = view.spells.stage;
  const gl = view.renderer.getContext(), px = new Uint8Array(4);
  let clock = performance.now();
  const frame = () => {
    clock += 1000 / 60;
    const t = performance.now();
    view.draw(world, 0, clock);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return performance.now() - t;
  };
  const med = (n) => { const a = []; for (let i = 0; i < n; i++) a.push(frame()); a.sort((x, y) => x - y); return a[a.length >> 1]; };
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const tris = (m) => {
    const g = m.geometry; if (!g) return 0;
    const n = g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0;
    const dr = Number.isFinite(g.drawRange.count) ? Math.min(n, g.drawRange.count) : n;
    let inst = 1;
    if (m.isInstancedMesh) inst = m.count; else if (g.isInstancedBufferGeometry) inst = Number.isFinite(g.instanceCount) ? g.instanceCount : 1;
    return (dr / 3) * inst;
  };
  const texName = (t) => { const s = t?.name || t?.image?.src || t?.image?.currentSrc || ''; return s ? s.split('/').pop().split('?')[0].replace(/-[A-Za-z0-9_-]{8}\.(\w+)$/, '.$1').slice(0, 28) : ''; };
  const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const label = (m) => {
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    const kind = m.isBatchedMesh ? 'batched' : m.isInstancedMesh ? 'instanced' : m.isSkinnedMesh ? 'skinned' : m.isPoints ? 'points' : m.isLine ? 'line' : 'mesh';
    const flags = [m.userData.foliage && 'foliage', m.userData.floor && 'floor', mat?.transparent && 'transparent', mat?.alphaTest > 0 && 'cutout', own(mat, 'onBeforeCompile') && 'custom'].filter(Boolean).join(' ');
    const name = mat?.name || texName(mat?.map) || (mat?.color ? '#' + mat.color.getHexString() : '');
    // a custom shader's cache key tells one unnamed material from another (the triplanar stone from the laid stones)
    let key = '';
    try { key = own(mat, 'customProgramCacheKey') ? String(mat.customProgramCacheKey()).slice(0, 40) : ''; } catch { /* no key */ }
    return `${(mat?.type ?? '?').replace('Material', '')} ${name} [${kind}${flags ? ' ' + flags : ''}]${key ? ' key ' + key : ''}`;
  };
  const groups = new Map();
  for (const [where, scene] of [['world', view.scene], ['fx', stage.scene]]) {
    scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine) || !shown(o)) return;
      const k = `${where}: ${label(o)}`;
      let g = groups.get(k); if (!g) groups.set(k, (g = { key: k, objs: [], tris: 0, cast: 0 }));
      g.objs.push(o); g.tris += tris(o); if (o.castShadow) g.cast++;
    });
  }
  let saved;
  // three's classes, from the scene's own objects (the page exports no THREE)
  const T = { MeshBasicMaterial: null, MeshLambertMaterial: null };
  const eachMaterial = (f) => { const seen = new Set(); view.scene.traverse((o) => { for (const m of [o.material].flat()) if (m && !seen.has(m)) { seen.add(m); f(m); } }); };
  eachMaterial((m) => { if (m.type === 'MeshBasicMaterial') T.MeshBasicMaterial ??= m.constructor; if (m.type === 'MeshLambertMaterial') T.MeshLambertMaterial ??= m.constructor; });
  const eachTexture = (f) => { const seen = new Set(); const take = (t) => { if (t?.isTexture && !seen.has(t)) { seen.add(t); f(t); } }; eachMaterial((m) => { for (const v of Object.values(m)) take(v); for (const u of Object.values(m.uniforms ?? {})) take(u?.value); }); };
  const tests = {
    'pass: no shadow pass (shadows gone)': [() => { view.sun.castShadow = false; }, () => { view.sun.castShadow = true; }],
    'pass: shadow map frozen (not redrawn)': [() => { view.renderer.shadowMap.autoUpdate = false; }, () => { view.renderer.shadowMap.autoUpdate = true; view.renderer.shadowMap.needsUpdate = true; }],
    'pass: shadow map 2048': [() => { view.setShadowSize(2048); }, () => { view.setShadowSize(4096); }],
    'pass: nothing casts shadows, the pass still runs': [() => { saved = []; view.scene.traverse((o) => { if (o.castShadow && !o.isLight) { saved.push(o); o.castShadow = false; } }); }, () => { for (const o of saved) o.castShadow = true; }],
    'pass: no MSAA': [() => { saved = stage.samples; stage.samples = 0; }, () => { stage.samples = saved; }],
    'pass: MSAA 2x': [() => { saved = stage.samples; stage.samples = 2; }, () => { stage.samples = saved; }],
    'pass: half resolution': [() => { view.setRenderScale(0.5); }, () => { view.setRenderScale(1); }],
    'pass: 70% resolution': [() => { view.setRenderScale(0.7); }, () => { view.setRenderScale(1); }],
    'pass: no effects scene': [() => { stage.scene.visible = false; }, () => { stage.scene.visible = true; }],
    'pass: no kit scene at all': [() => { view.kit.root.visible = false; }, () => { view.kit.root.visible = true; }],
    // the shading's share: the same pixels with less to work out for each
    'shade: every surface flat colour (no lighting, no textures)': [() => { view.scene.overrideMaterial = new T.MeshBasicMaterial({ color: 0x808080 }); }, () => { view.scene.overrideMaterial = null; }],
    'shade: every surface plain Lambert (sun, shadow, no textures)': [() => { view.scene.overrideMaterial = new T.MeshLambertMaterial({ color: 0x808080 }); }, () => { view.scene.overrideMaterial = null; }],
    'shade: no environment light': [() => { saved = view.scene.environment; view.scene.environment = null; }, () => { view.scene.environment = saved; }],
    'shade: textures without anisotropic filtering': [() => { saved = []; eachTexture((t) => { if (t.anisotropy > 1) { saved.push([t, t.anisotropy]); t.anisotropy = 1; t.needsUpdate = true; } }); }, () => { for (const [t, a] of saved) { t.anisotropy = a; t.needsUpdate = true; } }],
    'shade: no normal maps': [() => { saved = []; eachMaterial((m) => { if (m.normalMap) { saved.push([m, m.normalMap]); m.normalMap = null; m.needsUpdate = true; } }); }, () => { for (const [m, n] of saved) { m.normalMap = n; m.needsUpdate = true; } }],
    'shade: nothing receives shadows': [() => { saved = []; view.scene.traverse((o) => { if (o.receiveShadow) { saved.push(o); o.receiveShadow = false; } }); eachMaterial((m) => { m.needsUpdate = true; }); }, () => { for (const o of saved) o.receiveShadow = true; eachMaterial((m) => { m.needsUpdate = true; }); }],
  };
  for (const g of groups.values()) tests[g.key] = [() => { for (const o of g.objs) o.visible = false; }, () => { for (const o of g.objs) o.visible = true; }];
  const run = (name, n) => {
    const [on, off] = tests[name];
    med(4);
    const base = med(n);
    on(); med(8);
    const ms = med(n), info = { ...view.info };
    off(); med(4);
    const base2 = med(Math.max(8, n >> 1));
    return { base: (base + base2) / 2, drift: base2 - base, ms, calls: info.calls, tris: info.triangles };
  };
  window.__parts = { med, run, view, names: Object.keys(tests), groups: [...groups.values()].map((g) => ({ key: g.key, n: g.objs.length, tris: Math.round(g.tris), cast: g.cast })) };
}

try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(ROOT)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 300)); }
  const browser = await puppeteer.launch({
    executablePath: findChrome(), headless: true, protocolTimeout: 1800000,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', `--window-size=${size[0]},${size[1]}`],
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.setViewport({ width: size[0], height: size[1] });
  await page.goto(`${ROOT}index.html?bench=1&room=${room}${query ? '&' + query : ''}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600000, polling: 500 });
  const gpu = await page.evaluate(() => window.__bench.gpu());
  console.log(`${room} at ${at.join(', ')}: ${gpu.renderer}, ${gpu.size.join('x')}${query ? ', ' + query : ''}`);
  // the bench's own loader builds the world and stands the wizards (its `place` op takes scene u)
  await page.evaluate((room, at) => window.__bench.run({ kind: 'wizard-sim-bench', v: 1, name: 'parts', room, players: 2, ticks: 30, setup: [`place 0 ${at[0]} ${at[1]}`, `place 1 ${at[0] + 7} ${at[1]}`] }, { sync: true }), room, at);
  await page.evaluate(setup);
  const { names, groups } = await page.evaluate(() => ({ names: window.__parts.names, groups: window.__parts.groups }));
  const base = await page.evaluate((n) => { const P = window.__parts; P.med(20); const ms = P.med(n); return { ms, ...P.view.info }; }, frames);
  console.log(`baseline: ${base.ms.toFixed(1)} ms a frame, ${base.calls} draw calls, ${(base.triangles / 1e6).toFixed(2)} M triangles (all passes), ${groups.length} groups\n`);
  if (evalFile) {
    // a one-off question: the file's text is a function body run in the page (window.__parts, window.wizardSim), its result printed
    const out = await page.evaluate(`(async () => { ${readFileSync(evalFile, 'utf8')} })()`);
    console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 1));
    // (a picture the file left as a data URL in window.__shot lands beside the build)
    const shot = await page.evaluate(() => window.__shot);
    if (shot) { const f = join(GAME, 'shots/profile/eval.jpg'); writeFileSync(f, Buffer.from(shot.split(',')[1], 'base64')); console.log('picture ->', f); }
    await browser.close();
    process.exit(0);
  }
  const rx = only ? new RegExp(only, 'i') : null;
  const rows = [];
  for (const name of names) {
    if (rx && !rx.test(name)) continue;
    const g = groups.find((x) => x.key === name);
    const r = await page.evaluate((name, n) => window.__parts.run(name, n), name, frames);
    rows.push({ name, saved: r.base - r.ms, base: r.base, drift: r.drift, calls: base.calls - r.calls, tris: base.triangles - r.tris, n: g?.n ?? 0, cast: g?.cast ?? 0 });
    process.stdout.write('.');
  }
  console.log('\n');
  rows.sort((a, b) => b.saved - a.saved);
  console.log('ms saved  (drift)   calls   tris k   meshes  casters  what is taken away');
  const small = (r) => Math.abs(r.saved) < min && !r.name.startsWith('pass:');
  for (const r of rows) {
    if (small(r)) continue;
    console.log(`${r.saved.toFixed(2).padStart(8)}  ${('(' + r.drift.toFixed(1) + ')').padStart(7)}  ${String(r.calls).padStart(6)}  ${(r.tris / 1000).toFixed(0).padStart(7)}  ${String(r.n).padStart(7)}  ${String(r.cast).padStart(7)}  ${r.name}`);
  }
  const rest = rows.filter(small);
  console.log(`\n${rest.length} groups under ${min} ms each (sum ${rest.reduce((a, r) => a + r.saved, 0).toFixed(1)} ms, ${(rest.reduce((a, r) => a + r.tris, 0) / 1000).toFixed(0)} k triangles)`);
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ room, at, gpu, query, base, rows }, null, 1));
  await browser.close();
} finally { stopServer(); }
