// The loading screen in real Chrome: it covers the page at boot, the sim waits while the view is busy (scene, art,
// shaders), the screen goes once the view is ready and the world then runs; a room switch (key 1) is held the same way.
// Screenshots of the screen mid-load and of the first frame after it. Prints each load's time by stage (load-timing.ts);
// --query adds URL options, such as norehearse=1, to compare; --profile keeps Chrome's profile (and its shader cache) in dir, so a second run shows a returning visit.
// Usage (after npm run build): node scripts/loading-check.mjs [--out dir] [--gpu] [--query "norehearse=1"] [--profile dir] [--room name] [--every ms]
// (--every: a screenshot of the screen that often while it loads)
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const outArg = process.argv.indexOf('--out');
const out = resolve(outArg > 0 ? process.argv[outArg + 1] : 'shots');
mkdirSync(out, { recursive: true });
const gpu = process.argv.includes('--gpu');
const profileArg = process.argv.indexOf('--profile');
const userDataDir = profileArg > 0 ? resolve(process.argv[profileArg + 1]) : undefined;
const roomArg = process.argv.indexOf('--room');
const room = roomArg > 0 ? process.argv[roomArg + 1] : 'court';
const queryArg = process.argv.indexOf('--query');
const query = queryArg > 0 ? `&${process.argv[queryArg + 1]}` : '';
const everyArg = process.argv.indexOf('--every');
const shotEvery = everyArg > 0 ? Number(process.argv[everyArg + 1]) : 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };

const stop = await startPreview();
const args = gpu ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] :['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await launchChrome({ headless: true, args, userDataDir });
try {
  const p = await browser.newPage();
  p.on('pageerror', (e) => fail('page error: ' + e.message));
  // the page's own timing lines, printed once each load is ready
  p.on('console', (m) => { if (m.text().startsWith('[load]')) console.log(m.text()); });
  await p.setViewport({ width: 1280, height: 800 });
  const t0 = Date.now();
  await p.goto(`${ROOT}?timerloop=1${query}#${room}`);
  const covering = () => { const el = document.querySelector('[role=status]'); return el ? getComputedStyle(el).display !== 'none' && el.style.opacity !== '0' : false; };
  const cover = () => p.evaluate(covering);
  // the screen goes on the first frame after the view is ready; under SwiftShader a frame can take over half a second
  const gone = () => p.waitForFunction(`!(${covering})()`, { timeout: 20000, polling: 50 }).then(() => true, () => false);
  await p.waitForFunction(() => !!document.querySelector('[role=status]'), { timeout: 30000, polling: 50 });
  await sleep(300);
  if (!(await cover())) fail('the loading screen is not up at boot');
  await p.screenshot({ path: `${out}/loading-screen-1280.png` });
  // every stage the load enters is read off the screen (from a timer in the page, so a freeze skips but never blocks it)
  const seen = p.evaluate(() => new Promise((ok) => {
    const names = new Set();
    const look = () => {
      const row = document.querySelector('.ld-row.now b');
      if (row) names.add(row.textContent);
      if (window.wizardSim && !window.wizardSim.view.busy) ok([...names]); else setTimeout(look, 10);
    };
    look();
  }));
  if (shotEvery) {
    for (let k = 0; !(await p.evaluate(() => !!window.wizardSim && !window.wizardSim.view.busy)); k++) { await p.screenshot({ path: `${out}/loading-${String(k).padStart(3, '0')}.png` }); await sleep(shotEvery); }
  }

  // loaded: the game exists (its scene and art are in); ready: its view is no longer busy (the shaders are compiled)
  await p.waitForFunction(() => !!window.wizardSim, { timeout: 180000, polling: 50 });
  const loadedMs = Date.now() - t0;
  await p.waitForFunction(() => !window.wizardSim.view.busy, { timeout: 180000, polling: 50 });
  const readyMs = Date.now() - t0;
  console.log(`scene loaded after ${loadedMs} ms, shaders compiled ${readyMs - loadedMs} ms later`);
  const stages = await seen;
  console.log(`stages seen on the screen: ${stages.join(', ')}`);
  // (the quick ones can come and go between two looks)
  for (const name of ['Compiling shaders', 'First frames', ...(query.includes('norehearse=1') ? [] : ['Casting every spell once'])]) if (!stages.includes(name)) fail(`the loading screen never named the stage "${name}"`);
  const once = async (when) => { const n = await p.evaluate(() => window.wizardSim.view.spells.stage.madeAgain); if (n) fail(`${n} floor shaders were compiled twice ${when} (view3d.ts LATE_LIGHT)`); };
  await once('at boot');
  const programs = await p.evaluate(() => window.wizardSim.view.renderer.info.programs?.length ?? 0);
  await p.evaluate(() => { window.wizardSim.perf.frame.length = 0; });
  await sleep(500);
  if (!(await gone())) fail('the loading screen stayed up after the view was ready');
  const worst = await p.evaluate(() => Math.max(0, ...window.wizardSim.perf.frame));
  console.log(`worst frame in the first 0.5 s after the screen: ${worst.toFixed(1)} ms`);
  // the world runs: its clock moves on within 20 s (under SwiftShader a frame can take over half a second)
  const a = await p.evaluate(() => window.wizardSim.world.clock[0]);
  const ran = await p.waitForFunction((t) => window.wizardSim.world.clock[0] > t, { timeout: 20000, polling: 50 }, a).then(() => true, () => false);
  const b = await p.evaluate(() => window.wizardSim.world.clock[0]);
  console.log(`ready after ${readyMs} ms, ${programs} shader programs compiled; ticks ${a} -> ${b}`);
  if (!ran) fail('the world did not run after loading');
  await p.screenshot({ path: `${out}/loading-after-1280.png` });
  const gl = await p.evaluate(() => { const g = window.wizardSim.view.renderer.getContext(), ext = g.getExtension('WEBGL_debug_renderer_info'); return ext ? String(g.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown'; });
  console.log(`GPU: ${gl}`);
  const timed = () => p.evaluate(() => window.wizardSim.loads.length);
  if (!(await timed())) fail('the boot load was never timed');
  // and F4 Stats lists it
  await p.keyboard.press('F4');
  if (!(await p.waitForFunction(() => document.body.innerText.includes('load total'), { timeout: 20000, polling: 100 }).then(() => true, () => false))) fail('F4 Stats never listed the stages of the load');
  await p.screenshot({ path: `${out}/loading-stats-1280.png` });
  await p.keyboard.press('F4');

  // a room switch: the view gets busy and, offline, the world waits for it
  await p.keyboard.press('Digit1');
  const sw = Date.now();
  let sawBusy = false, heldTick = true, tickAtBusy = -1;
  while (Date.now() - sw < 120000) {
    const s = await p.evaluate(() => ({ busy: window.wizardSim.view.busy, tick: window.wizardSim.world.clock[0], room: window.wizardSim.world.def.id }));
    if (s.busy) { sawBusy = true; if (tickAtBusy < 0) tickAtBusy = s.tick; else if (s.tick > tickAtBusy + 1) heldTick = false; }
    else if (sawBusy) break;
    await sleep(30);
  }
  console.log(`room switch: busy seen ${sawBusy}, world held ${heldTick}, ${Date.now() - sw} ms`);
  if (!sawBusy) fail('switching rooms never made the view busy');
  if (!heldTick) fail('the world ran on while the new room loaded');
  if (!(await gone())) fail('the loading screen stayed up after the room switch');
  if ((await timed()) < 2) fail('the room switch was never timed');
  await once('after the room switch');
} finally {
  await browser.close();
  stop();
}
