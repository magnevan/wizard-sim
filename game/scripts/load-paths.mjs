// Times a room's load, first visit and return, on each of Chrome's ways to the graphics card (ANGLE's: d3d11 is what Windows
// gets by default, and compiles shaders with Microsoft's old compiler; vulkan and gl go to the card's own driver), and the
// frame rate after it. A first visit has an empty Chrome profile; the driver's own cache can't be emptied from here, so a
// path's first run on a machine is the true cold one. Every load is written to --out as it ends, so a cut run keeps what it has.
// Usage (after npm run build): node scripts/load-paths.mjs [--room court] [--paths d3d11,vulkan,gl] [--rounds 1] [--out shots/load-paths] [--headed] [--limit 400] [--dist <another build's folder>]
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const arg = (k, or) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : or; };
const room = arg('room', 'court'), rounds = Number(arg('rounds', '1')), out = resolve(arg('out', 'shots/load-paths')), limit = Number(arg('limit', '400')) * 1000;
const paths = arg('paths', process.platform === 'win32' ? 'd3d11,vulkan,gl' : 'swiftshader').split(',');
mkdirSync(out, { recursive: true });
const rows = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function load(path, visit, round, userDataDir) {
  const row = { path, visit, round, at: new Date().toISOString() };
  const browser = await launchChrome({ headless: !process.argv.includes('--headed'), userDataDir, protocolTimeout: limit, args: ['--enable-gpu', '--ignore-gpu-blocklist', `--use-angle=${path}`, ...(path === 'swiftshader' ? ['--enable-unsafe-swiftshader'] : [])] });
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
    await p.setViewport({ width: 1600, height: 900 });
    await p.goto(`${ROOT}#${room}`);
    await p.waitForFunction(() => window.wizardSim && !window.wizardSim.view.busy, { timeout: limit, polling: 100 });
    await sleep(3000);
    Object.assign(row, await p.evaluate(async () => {
      const g = window.wizardSim, gl = g.view.renderer.getContext(), l = g.loads.at(-1), ext = gl.getExtension('WEBGL_debug_renderer_info');
      const t = []; let last = performance.now();
      await new Promise((ok) => { const f = (now) => { t.push(now - last); last = now; if (t.length < 200) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); setTimeout(ok, 15000); });
      t.sort((a, b) => a - b);
      return {
        card: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER), asksReady: !!gl.getExtension('KHR_parallel_shader_compile'),
        programs: g.view.renderer.info.programs.length, total: l.total, stages: l.stages, notes: l.notes, freezes: l.freezes.slice(0, 4), files: l.files, bytes: l.bytes,
        frameMs: { median: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)] },
      };
    }));
    await p.screenshot({ path: join(out, `${path}-${visit}-${round}.png`) });
    row.errors = [...new Set(errors)].slice(0, 5);
  } catch (e) { row.failed = String(e.message ?? e).slice(0, 300); } finally { await browser.close(); }
  rows.push(row);
  writeFileSync(join(out, 'loads.json'), JSON.stringify({ room, rows }, null, 1));
  const s = row.stages ?? {};
  console.log(row.failed ? `${path} ${visit} ${round}: FAILED ${row.failed}` : `${path} ${visit} ${round}: ${(row.total / 1000).toFixed(1)} s (${Object.entries(s).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')}); ${row.programs} programs; frame ${row.frameMs.median.toFixed(1)} ms, p95 ${row.frameMs.p95.toFixed(1)}; ${row.card}${row.errors.length ? `; ${row.errors.length} errors: ${row.errors[0]}` : ''}`);
}

const stop = await startPreview(arg('dist') && resolve(arg('dist')));
try {
  for (let r = 1; r <= rounds; r++) for (const path of r % 2 ? paths : [...paths].reverse()) {
    const profile = mkdtempSync(join(tmpdir(), 'wizard-sim-load-'));
    await load(path, 'first', r, profile);
    await load(path, 'return', r, profile);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch { /* disk-tidy takes it later */ }
  }
} finally { await stop(); }
