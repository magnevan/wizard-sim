// usage: node scripts/walk-spikes.mjs [--gpu] [--walks S,A,B,C,D,E] [--speed 11] [--step 2] [--times 1] [--room opening] [--query "norehearse=1"] [--out file.txt] [--size 1920x1080] [--nobuild]
// Walks the party along the opening's route (walk-guide-paths.json) after the real loading screen and prints the lag
// spikes the game itself logged (client spike-log.ts), with their causes: what a player would have felt, and where.
// --gpu draws on the graphics card, at --speed sim u a second (a wizard walks 5.5); times mean something only there.
// Without it (a cloud session) the party moves --step u every drawn frame, and only the counts and the causes hold.
// --times 2 walks it twice in one visit: what is gone the second time was a first use. The party can't be hurt.
// Needs a build: it makes one unless --nobuild.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const gpu = process.argv.includes('--gpu');
const [width, height] = arg('size', gpu ? '1920x1080' : '480x270').split('x').map(Number);
const paths = JSON.parse(readFileSync(new URL('../packages/client/src/walk-guide-paths.json', import.meta.url), 'utf8'));
const once = arg('walks', 'S,A,B,C,D,E').split(',').flatMap((k) => { if (!paths[k]) throw new Error(`no walk ${k}: ${Object.keys(paths)}`); return paths[k].points; });
const route = Array.from({ length: Number(arg('times', '1')) }, () => once).flat();
if (!process.argv.includes('--nobuild') && spawnSync('npm', ['run', 'build'], { cwd: new URL('..', import.meta.url), shell: true, stdio: 'ignore' }).status) throw new Error('the build failed');

const stop = await startPreview();
const browser = await launchChrome({
  headless: true, protocolTimeout: 1800000,
  args: [...(gpu ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), `--window-size=${width},${height}`],
});
try {
  const p = await browser.newPage();
  p.on('pageerror', (e) => { console.log('page error:', e.message); process.exitCode = 1; });
  await p.setViewport({ width, height });
  await p.goto(`${ROOT}?timerloop=1&farshaders=0${gpu ? '' : '&shadows=low&msaa=0'}${arg('query') ? `&${arg('query')}` : ''}#${arg('room', 'opening')}`);
  await p.waitForFunction(() => !!window.wizardSim?.spikes && !window.wizardSim.view.busy, { timeout: 900000, polling: 200 });
  const r = await p.evaluate((route, speed, step) => new Promise((done) => {
    const g = window.wizardSim, draw = g.view.draw.bind(g.view), t0 = performance.now(), walls = [];
    let leg = 0, along = 0, last = t0, frames = 0;
    g.view.draw = (...a) => {
      draw(...a);
      const now = performance.now(); walls.push(now - last);
      along += step || speed * Math.min(0.1, (now - last) / 1000); last = now; frames++;
      for (;;) {
        const [x0, y0] = route[leg], [x1, y1] = route[leg + 1], d = Math.hypot(x1 - x0, y1 - y0);
        if (along > d) { along -= d; if (++leg >= route.length - 1) break; continue; }
        const k = d ? along / d : 0, b = g.world.bodies;
        g.world.seats.active.forEach((on, s) => { if (on) { b.x[s] = x0 + (x1 - x0) * k + s; b.y[s] = y0 + (y1 - y0) * k; b.hp[s] = b.maxHp[s]; } });
        return;
      }
      g.view.draw = draw;
      walls.sort((m, n) => m - n);
      // (the browser's own account of the last long frames comes a moment later)
      setTimeout(() => done({ frames, secs: (now - t0) / 1000, p50: walls[walls.length >> 1], p99: walls[Math.floor(walls.length * 0.99)], text: g.spikes.text(), gpu: window.__bench.gpu().renderer }), 1500);
    };
  }), route, Number(arg('speed', '11')), gpu ? 0 : Number(arg('step', '2')));
  const out = `${r.gpu}\n${r.frames} frames in ${r.secs.toFixed(0)} s, usually ${r.p50.toFixed(0)} ms, one in a hundred over ${r.p99.toFixed(0)} ms\n${r.text}`;
  console.log(out);
  if (arg('out')) writeFileSync(arg('out'), out);
} finally { await browser.close(); await stop(); }
