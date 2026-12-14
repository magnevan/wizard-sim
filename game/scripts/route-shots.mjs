// usage: node scripts/route-shots.mjs --spots spots.json [--room court] [--out dir] [--size 1920x1080] [--settle 1500]
//        [--query "kitart=0"] [--gpu]   (npm run shot:route, after npm run build)
// Play-size screens along a place's journey, for the flow critic (docs/campaign/making-a-place.md, stage 2): the 3D game
// (index.html#<room>) loads once, then seat 0 is set down at each spot in turn and the game's own view is shot, as
// p<pass>-<step>.png in out-dir (default shots/route-<room>). The spots, in the room's sim units, come from the plan:
//   python ../tools/place-plans/journey_spots.py court-d --room court > spots.json        (the journey's passes)
//   python ../tools/place-plans/journey_spots.py court-d --room court --sense > sense.json (doors, flight ends, the shore)
// then `python ../tools/place-plans/route_sheets.py <out-dir>` makes one contact sheet per pass.
// Software GL (SwiftShader) by default, a few seconds a frame at 1920 x 1080; --gpu asks Chrome for the real GPU (D3D11).
// A spot inside a gate's reach takes the party to another room: the page is reloaded, the spot tried once more, then skipped.
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, launchChrome, startPreview } from './serve.mjs';

const arg = (name, dflt) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : dflt; };
const room = arg('room', 'court');
const passes = JSON.parse(readFileSync(resolve(arg('spots', 'spots.json')), 'utf8'));
const outDir = resolve(arg('out', `shots/route-${room}`));
const [vw, vh] = arg('size', '1920x1080').split('x').map(Number);
const settle = Number(arg('settle', '1500'));
const query = arg('query', '');
const gpu = process.argv.includes('--gpu');
mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const stop = await startPreview();
const browser = await launchChrome({
  headless: true,
  protocolTimeout: 300_000,
  args: gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
let shots = 0, skipped = 0;
try {
  const p = await browser.newPage();
  p.on('pageerror', (e) => { console.error('page error:', e.message); process.exitCode = 1; });
  await p.setViewport({ width: vw, height: vh });
  const load = async () => {
    await p.goto(`${ROOT}index.html?timerloop=1&sound=0${query ? '&' + query : ''}#${room}`, { waitUntil: 'load', timeout: 180_000 });
    await p.waitForFunction(() => (window.wizardSim && !window.wizardSim.view.busy) || !!window.__error, { timeout: 600_000, polling: 500 });
    const err = await p.evaluate(() => window.__error);
    if (err) throw new Error(`the page failed to boot: ${err}`);
    await sleep(2000);
  };
  await load();
  const hash = await p.evaluate(() => location.hash);
  for (const { pass, label, spots } of passes) {
    console.log(`pass ${pass}${label ? `: ${label}` : ''} (${spots.length} spots)`);
    let retried = false;
    for (let i = 0; i < spots.length; i++) {
      await p.evaluate(([x, y]) => {
        const b = window.wizardSim.world.bodies;
        b.x[0] = x; b.y[0] = y; b.vx[0] = 0; b.vy[0] = 0;
      }, spots[i]);
      await sleep(settle);
      if (await p.evaluate(() => location.hash) !== hash) {
        console.log(`  step ${i + 1} at ${spots[i]} left the room: ${retried ? 'skipped' : 'reloading'}`);
        await load();
        if (!retried) { retried = true; i--; } else { retried = false; skipped++; }
        continue;
      }
      retried = false;
      await p.waitForFunction(() => !window.wizardSim.view.busy, { timeout: 120_000, polling: 250 });
      await p.screenshot({ path: `${outDir}/p${pass}-${String(i + 1).padStart(2, '0')}.png` });
      shots++;
    }
  }
  console.log(`${shots} shots in ${outDir}${skipped ? `, ${skipped} spots skipped` : ''}`);
} finally {
  await browser.close();
  stop();
}
