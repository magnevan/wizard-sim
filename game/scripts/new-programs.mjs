// Which shader programs are still built after the loading screen: loads a room as the game does (loading screen and all),
// stands the party at spots along a walk (sim u) in turn, and lists every program three makes on the way, with the ms the
// frame that made it took. One made mid-walk compiles while the player waits. Exits 1 when a ground program, or one of a
// piece cut away in front of a wizard, is among them. Counts hold on any GPU; times only on a real one.
// why: code/2026-12-22-ground-programs, code/2026-12-22-shader-wait
// With --bench it plays a fight (game/bench/) in the bench's room instead of walking, and exits 1 on any program at all.
// (one handed over in the background, on a mesh called kept, is listed but no failure: fx/first-use.ts)
// why: code/2026-12-22-fight-programs
// Usage (after npm run build): node scripts/new-programs.mjs --bench court-horde [--ticks 1800] [--gpu] [--query ...]
//        node scripts/new-programs.mjs [--gpu] [--room opening] [--at "140,-124 157,-124 ..."] [--query "norehearse=1"]
import { readFileSync } from 'node:fs';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const gpu = process.argv.includes('--gpu'), bench = arg('--bench') && JSON.parse(readFileSync(new URL(`../bench/${arg('--bench')}.json`, import.meta.url), 'utf8')), room = bench?.room ?? arg('--room') ?? 'opening', query = arg('--query') ? `&${arg('--query')}` : '';
/** From west of the arched bridge by the battery to east of it (#417). */
const at = (arg('--at') ?? '140,-124 150,-124 158,-124 168,-124 175,-124 184,-124 191,-124 200,-124').split(' ').map((p) => p.split(',').map(Number));
if (!bench && room !== 'opening' && !arg('--at')) { console.log('--room needs --at: the default walk is the opening\'s'); process.exit(1); }
const stop = await startPreview();
const args = gpu ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await launchChrome({ headless: true, args, protocolTimeout: 600000 });
try {
  const p = await browser.newPage();
  p.on('console', (m) => { if (m.text().startsWith('[load]')) console.log(m.text()); });
  p.on('pageerror', (e) => { console.log('page error:', e.message); process.exitCode = 1; });
  await p.setViewport(gpu ? { width: 1920, height: 1080 } : { width: 640, height: 400 });
  await p.goto(`${ROOT}?timerloop=1&farshaders=0${gpu ? '' : '&shadows=low&msaa=0'}${query}#${room}`);
  await p.waitForFunction(() => !!window.wizardSim && !window.wizardSim.view.busy, { timeout: 600000, polling: 200 });
  const rows = await p.evaluate(async (spots, secs, fight, ticks) => {
    const g = window.wizardSim, r = g.view.renderer, gl = r.getContext(), out = [];
    const known = new Set(r.info.programs.map((x) => x.id)), start = known.size;
    const frame = () => new Promise((ok) => setTimeout(ok, 0));
    // who wears a program: the first object drawn with it, named with its parents'
    const wearer = (q) => {
      let who = '';
      for (const sc of [g.view.scene, g.view.spells.stage.scene, g.view.spells.fields.kept, g.view.spells.standins.wards.kept]) sc.traverse((o) => {
        if (who) return;
        for (const [m, as] of [...[].concat(o.material ?? []).map((m) => [m, '']), [o.customDepthMaterial, ' (shadow)']]) {
          if (!m || r.properties.get(m).currentProgram !== q) continue;
          const names = []; for (let a = o; a && names.length < 5; a = a.parent) names.push(a.name || a.type);
          who = `${m.type} on ${names.join(' < ')}${as}`;
        }
      });
      return who || 'a pass of its own, or the shadow map';
    };
    if (fight) {
      // one tick in three is drawn, which is enough to meet every material
      const draw = g.view.draw.bind(g.view); let n = 0;
      g.view.draw = (...a) => {
        if (n++ % 3) return;
        const t0 = performance.now(); draw(...a);
        for (const q of r.info.programs) if (!known.has(q.id)) {
          known.add(q.id);
          out.push({ tick: g.world.clock[0], ms: performance.now() - t0, ...((what) => ({ what, kind: /\bkept\b/.test(what) ? '' : 'IN THE FIGHT' }))(wearer(q)), kb: Math.round((gl.getShaderSource(q.fragmentShader) ?? '').length / 1024) });
        }
      };
      await window.__bench.run(fight, { ticks });
      return { start, out };
    }
    for (const [x, y] of spots) {
      const w = g.world;
      w.seats.active.forEach((on, s) => { if (on) { w.bodies.x[s] = x + s; w.bodies.y[s] = y; } });
      // (the camera eases over, and the ground bakes a few tiles a frame: on until it has none left)
      const until = performance.now() + secs * 1000;
      while (performance.now() < until || (g.view.ground.baked > 0 && performance.now() < until + 30000)) {
        const t0 = performance.now();
        await frame();
        const ms = Math.max(performance.now() - t0, g.perf.frame.at(-1) ?? 0);
        for (const q of r.info.programs) {
          if (known.has(q.id)) continue;
          known.add(q.id);
          const key = String(q.cacheKey), ground = /tpm[^|]*/.exec(key), src = gl.getShaderSource(q.fragmentShader) ?? '';
          const kind = /\bcutVol\b/.test(src) ? 'CUT PIECE' : ground ? 'GROUND' : '';
          out.push({ x, ms, kind, what: ground ? ground[0] : wearer(q), kb: Math.round(src.length / 1024) });
        }
      }
    }
    return { start, out, at: [g.world.bodies.x[0], g.world.bodies.y[0]] };
  }, at, gpu ? 2 : 6, bench, Number(arg('--ticks') ?? bench?.ticks));
  console.log(`${rows.start} programs when ready; ${rows.out.length} more ${bench ? 'in the fight' : `on the walk (ended at ${rows.at.map((v) => v.toFixed(0)).join(', ')})`}`);
  for (const o of rows.out) console.log(`  at ${bench ? `tick ${o.tick}` : `x ${o.x}`}: ${o.what} (${o.kb} KB), frame ${o.ms.toFixed(0)} ms${o.kind ? `  ${o.kind}` : ''}`);
  if (rows.out.some((o) => o.kind)) { console.log(bench ? 'FAIL: programs were built after the loading screen' : 'FAIL: ground programs or cut pieces\' were built after the loading screen'); process.exitCode = 1; }
} finally { await browser.close(); await stop(); }
