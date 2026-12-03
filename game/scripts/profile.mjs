// usage: node scripts/profile.mjs (npm run profile --) <bench> [<bench> ...] [--label name] [--warm] [--nosync] [--ticks N]
//          [--shots 4] [--trace] [--cpuprof] [--query "scale=0.5&shadows=low"] [--size 1920x1080] [--swiftshader] [--nobuild] [--out dir]
//        node scripts/profile.mjs --compare <run-a.json> <run-b.json>
// Plays benchmarks (client bench.ts: a recording from the F7 panel, or a scripted scene; a path, or a name in game/bench/)
// on the 3D page in headless Chrome on the real GPU, one tick a frame with the GPU waited on at each frame's end, the
// profiler on (client profiler.ts). For each it prints the summary (frame time spread, each part's self time, GPU
// passes, counters, the worst frames and why) and writes to shots/profile/<bench>/:
//   <label>.json    the run: page, GPU, options, summary, every frame (the profiler's dump)
//   <label>.html    the report: the frames stacked by part over the run, the parts table, the worst frames
//   <label>.trace.json  with --trace: a Chrome trace (DevTools › Performance › Load profile), the scopes on its Timings track
//   <label>.cpuprofile  with --cpuprof: a JS sampling profile (DevTools, or speedscope.app); its heaviest functions are
//                    printed, mapped to their source files (the sim's systems among them)
// --label names the run (default: the git commit, plus -dirty); run the same bench before and after a change, then
// --compare the two .json files (or open both reports). --warm plays it once untimed first (shaders compiled).
// --nosync lets frames queue on the GPU as in play (each frame's time is then the CPU's only). --query adds URL options
// (Tune › URL options: scale, msaa, shadows, foliage, ...). It builds its own unminified client with source maps into
// shots/profile/build (--nobuild reuses it) and serves it on PREVIEW_PORT (default 4199).
import { execSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { findChrome, CLIENT } from './serve.mjs';
import { reportHtml } from './profile-report.mjs';

const GAME = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf('--' + n); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = (n, d) => { const i = args.indexOf('--' + n); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };

if (flag('compare')) {
  const [a, b] = args.map((p) => JSON.parse(readFileSync(p, 'utf8')));
  if (!a || !b) { console.log('usage: node scripts/profile.mjs --compare <run-a.json> <run-b.json>'); process.exit(1); }
  const { compareText } = await loadStats();
  console.log(compareText(a.summary, b.summary, a.label, b.label));
  process.exit(0);
}

const warm = flag('warm'), sync = !flag('nosync'), trace = flag('trace'), cpuprof = flag('cpuprof'), soft = flag('swiftshader'), nobuild = flag('nobuild');
const ticksArg = opt('ticks'), ticks = ticksArg ? Number(ticksArg) : undefined;
const shots = Number(opt('shots', '4'));
const query = opt('query', ''), size = opt('size', '1920x1080').split('x').map(Number);
const outRoot = resolve(opt('out', join(GAME, 'shots/profile')));
const label = opt('label', gitLabel());
const benches = args.filter((a) => !a.startsWith('--'));
if (!benches.length) { console.log('usage: node scripts/profile.mjs <bench.json | name in game/bench/> [...] (see the top of the file)'); process.exit(1); }
const benchPath = (b) => (existsSync(b) ? b : join(GAME, 'bench', b.endsWith('.json') ? b : `${b}.json`));

function gitLabel() {
  try {
    const sha = execSync('git rev-parse --short HEAD', { cwd: GAME }).toString().trim();
    const dirty = execSync('git status --porcelain -- packages', { cwd: GAME }).toString().trim() ? '-dirty' : '';
    return sha + dirty;
  } catch { return 'run'; }
}

/** The client's profile-stats.ts, loaded through vite (it's TypeScript): the same summary the panel shows. */
async function loadStats() {
  const { createServer } = await import('vite');
  const server = await createServer({ root: GAME, logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try { return await server.ssrLoadModule('/packages/client/src/profile-stats.ts'); } finally { await server.close(); }
}

const BUILD = join(outRoot, 'build');
if (!nobuild || !existsSync(join(BUILD, 'index.html'))) {
  console.log('building the client (unminified, with source maps)...');
  const r = spawnSync('npx', ['vite', 'build', '--minify', 'false', '--sourcemap', '--outDir', BUILD, '--emptyOutDir'], { cwd: CLIENT, shell: true, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const PORT = Number(process.env.PREVIEW_PORT) || 4199, ROOT = `http://localhost:${PORT}/`;
try { await fetch(ROOT); console.log(`port ${PORT} is in use: set PREVIEW_PORT`); process.exit(1); } catch { /* free */ }
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--outDir', BUILD], { cwd: CLIENT, shell: true, stdio: 'ignore' });
const stopServer = () => { if (server.exitCode === null) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); else server.kill(); } };
process.on('exit', stopServer);

try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(ROOT)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 300)); }
  const gl = soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
  const browser = await puppeteer.launch({
    executablePath: findChrome(), headless: true, protocolTimeout: 1800000,
    args: [...gl, '--disable-gpu-vsync', '--disable-frame-rate-limit', '--enable-webgl-draft-extensions', '--enable-privileged-webgl-extensions', '--enable-precise-memory-info', `--window-size=${size[0]},${size[1]}`],
  });
  const { summaryText } = await loadStats();
  for (const b of benches) {
    const file = JSON.parse(readFileSync(benchPath(b), 'utf8'));
    const name = file.name ?? basename(b, '.json'), dir = join(outRoot, name);
    mkdirSync(dir, { recursive: true });
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log('page error:', e.message));
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warn') console.log(`page ${m.type()}:`, m.text()); });
    await page.setViewport({ width: size[0], height: size[1] });
    await page.goto(`${ROOT}index.html?bench=1&room=${encodeURIComponent(file.room)}${query ? '&' + query : ''}`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600000, polling: 500 });
    const err = await page.evaluate(() => window.__error);
    if (err) throw new Error(err);
    const gpu = await page.evaluate(() => window.__bench.gpu());
    console.log(`\n== ${name}: ${file.note ?? ''}\n   ${gpu.renderer}, ${gpu.size.join('x')}, timer queries ${gpu.timerQueries ? 'yes' : 'no'}${sync ? '' : ', no GPU sync'}${warm ? ', warmed' : ''}`);
    const cdp = await page.createCDPSession();
    if (cpuprof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
    if (trace) await page.tracing.start({ path: join(dir, `${label}.trace.json`) });
    const t0 = Date.now();
    const res = await page.evaluate((f, o) => window.__bench.run(f, o), file, { sync, warm, ticks, trace, shots });
    // the thumbnails as files too (<label>-tick<N>.jpg), to look at without the report
    res.shots.forEach((s) => writeFileSync(join(dir, `${label}-tick${s.tick}.jpg`), Buffer.from(s.url.split(',')[1], 'base64')));
    const secs = (Date.now() - t0) / 1000;
    if (trace) { await page.tracing.stop(); console.log(`   trace: ${join(dir, `${label}.trace.json`)}`); }
    let hot = null;
    if (cpuprof) {
      const { profile } = await cdp.send('Profiler.stop');
      writeFileSync(join(dir, `${label}.cpuprofile`), JSON.stringify(profile));
      hot = await hotFunctions(profile);
      console.log(`   cpu profile: ${join(dir, `${label}.cpuprofile`)}`);
    }
    const run = { label, bench: name, note: file.note ?? '', made: new Date().toISOString(), gpu, options: { sync, warm, ticks: res.ticks, query, size }, seconds: secs, diverged: res.diverged, shots: res.shots, summary: res.summary, hot, dump: res.dump };
    writeFileSync(join(dir, `${label}.json`), JSON.stringify(run));
    writeFileSync(join(dir, `${label}.html`), reportHtml(run));
    console.log(summaryText(res.summary, `${res.ticks} ticks in ${secs.toFixed(0)} s`));
    if (res.diverged !== null) console.log(`\n   note: the replay played differently from its recording from tick ${res.diverged} on (the sim changed since); its frames still count, but they show a different fight`);
    if (hot) { console.log('\nheaviest functions (self ms over the run)'); for (const h of hot.slice(0, 25)) console.log(`${h.ms.toFixed(0).padStart(7)}  ${h.fn.padEnd(32).slice(0, 32)} ${h.at}`); }
    console.log(`\n   report: ${join(dir, `${label}.html`)}`);
    await page.close();
  }
  await browser.close();
} finally { stopServer(); }

/** Self time per function from a CDP sampling profile, mapped through the build's source maps to the source files. */
async function hotFunctions(profile) {
  const { SourceMapConsumer } = await import('source-map-js');
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  profile.samples.forEach((id, k) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[k] ?? 0) / 1000));
  const maps = new Map();
  const mapFor = (url) => {
    if (!url.startsWith(ROOT) || !url.endsWith('.js')) return null;
    if (!maps.has(url)) {
      const p = join(BUILD, url.slice(ROOT.length).split('?')[0] + '.map');
      maps.set(url, existsSync(p) ? new SourceMapConsumer(JSON.parse(readFileSync(p, 'utf8'))) : null);
    }
    return maps.get(url);
  };
  const agg = new Map();
  for (const [id, ms] of self) {
    const cf = byId.get(id)?.callFrame;
    if (!cf) continue;
    let at = cf.url ? `${basename(cf.url)}:${cf.lineNumber + 1}` : '(browser)';
    const m = cf.url ? mapFor(cf.url) : null;
    if (m) {
      const o = m.originalPositionFor({ line: cf.lineNumber + 1, column: cf.columnNumber });
      if (o.source) at = `${o.source.replace(/^(\.\.\/)+/, '').replace(/^.*node_modules\//, 'node_modules/')}:${o.line}`;
    }
    const key = `${cf.functionName || '(anonymous)'}|${at}`;
    agg.set(key, (agg.get(key) ?? 0) + ms);
  }
  return [...agg].map(([k, ms]) => { const [fn, at] = k.split('|'); return { fn, at, ms }; }).sort((a, b) => b.ms - a.ms).slice(0, 60);
}
