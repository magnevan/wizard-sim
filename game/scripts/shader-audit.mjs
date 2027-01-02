// Lists the shader programs a loaded room has compiled: grouped by program name, with how many variants, each one's
// fragment source size and how often it was used. Shows where the programs (and compile time) go.
// Usage (after npm run build): node scripts/shader-audit.mjs [--gpu] [--room name] [--query "norehearse=1"] [--out file.json]
import { writeFileSync } from 'node:fs';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const gpu = process.argv.includes('--gpu');
const room = arg('--room') ?? 'court';
const query = arg('--query') ? `&${arg('--query')}` : '';
const stop = await startPreview();
const args = gpu ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await launchChrome({ headless: true, args });
try {
  const p = await browser.newPage();
  await p.setViewport({ width: 1280, height: 800 });
  await p.goto(`${ROOT}?timerloop=1&farshaders=0${query}#${room}`);
  await p.waitForFunction(() => !!window.wizardSim, { timeout: 300000, polling: 100 });
  await p.waitForFunction(() => !window.wizardSim.view.busy, { timeout: 300000, polling: 100 });
  await new Promise((r) => setTimeout(r, 2000));
  const list = await p.evaluate(() => {
    const r = window.wizardSim.view.renderer, gl = r.getContext();
    const v = window.wizardSim.view, who = new Map();
    const scenes = { world: v.scene, fx: v.spells.stage.scene, distort: v.spells.stage.distort };
    for (const [label, s] of Object.entries(scenes)) s.traverse((o) => {
      for (const m of [].concat(o.material ?? [])) {
        const pr = r.properties.get(m).currentProgram;
        if (pr && !who.has(pr)) who.set(pr, label + ' ' + m.type + (m.name ? ' ' + m.name : ''));
      }
    });
    return (r.info.programs ?? []).map((pr) => {
      const frag = gl.getShaderSource(pr.fragmentShader) ?? '', vert = gl.getShaderSource(pr.vertexShader) ?? '';
      return { name: who.get(pr) ?? 'unattached', used: pr.usedTimes, frag: frag.length, vert: vert.length, key: String(pr.cacheKey).slice(0, 300) };
    });
  });
  const groups = new Map();
  for (const x of list) { const g = groups.get(x.name) ?? { name: x.name, n: 0, frag: 0, used: 0 }; g.n++; g.frag += x.frag; g.used += x.used; groups.set(x.name, g); }
  const rows = [...groups.values()].sort((a, b) => b.frag - a.frag);
  console.log(`${list.length} programs, ${(list.reduce((s, x) => s + x.frag, 0) / 1024).toFixed(0)} KB fragment source in ${groups.size} names (${room})`);
  console.log('name'.padEnd(34), 'n'.padStart(4), 'fragKB'.padStart(8), 'avgKB'.padStart(7), 'used'.padStart(7));
  for (const g of rows.slice(0, 40)) console.log(g.name.padEnd(34), String(g.n).padStart(4), (g.frag / 1024).toFixed(0).padStart(8), (g.frag / g.n / 1024).toFixed(1).padStart(7), String(g.used).padStart(7));
  const out = arg('--out');
  if (out) writeFileSync(out, JSON.stringify(list, null, 1));
} finally { await browser.close(); await stop(); }
