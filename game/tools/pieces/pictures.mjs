// The library's pictures, out of the game itself: each enemy close up, and each set piece in a fight.
// Usage (after npm run build): node tools/pieces/pictures.mjs [--only goblin,stone] [--out tools/pieces/pictures]
// An enemy is held up the screen from the wizard, whom it faces, and the picture cut to it; for a set piece the wizard stands at `at` and the fight runs for `secs`.
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { ROOT, launchChrome, startPreview } from '../../scripts/serve.mjs';

const here = dirname(fileURLToPath(import.meta.url)), arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const out = resolve(arg('out', join(here, 'pictures'))), only = arg('only')?.split(',');
mkdirSync(out, { recursive: true });
/** `kind`: an archetype's id, `nth` of them in the fight. `cam`: u of ground from top to bottom. */
const ENEMIES = [
  { name: 'goblin', fight: 'six-goblins', kind: 'swarmer' }, { name: 'skeleton', fight: 'bone-callers', kind: 'skeleton' }, { name: 'archer', fight: 'bows-open', kind: 'caster' },
  { name: 'shieldbearer', fight: 'guard-post', kind: 'shieldbearer' }, { name: 'brute', fight: 'two-brutes', kind: 'brute', cam: 11 }, { name: 'dead-knight', fight: 'the-gravedigger', kind: 'dead-knight', cam: 10, secs: 1 },
  { name: 'cult-bruiser', fight: 'who-heals-whom', kind: 'cult-bruiser', cam: 10 }, { name: 'grabber', fight: 'hooks-in-front', kind: 'grabber' }, { name: 'drummer', fight: 'drummer-between', kind: 'drummer' },
  { name: 'fire-shaman', fight: 'walls-of-fire', kind: 'shaman', cam: 10, top: 42 }, { name: 'healer', fight: 'two-menders', kind: 'shaman', cam: 10, top: 42 }, { name: 'necromancer', fight: 'the-gravedigger', kind: 'necromancer', cam: 10 },
  { name: 'cultist', fight: 'who-heals-whom', kind: 'cultist' }, { name: 'keg', fight: 'powder-runners', kind: 'swarmer', keg: true },
];
const PIECES = [
  { name: 'hero', fight: 'one-door', at: [0, 5], secs: 21.5, cam: 13 },
  { name: 'stone', fight: 'hold-the-stone', at: [0, 2.2], secs: 8 }, { name: 'ring', fight: 'the-bright-ring', at: [0, 1], secs: 5 }, { name: 'hedge', fight: 'closing-hedge', at: [0, 3], secs: 9, cam: 24 },
  { name: 'volleys', fight: 'volleys', at: [0, 4], secs: 6, cam: 24 }, { name: 'kegs', fight: 'powder-runners', at: [0, 4], secs: 2.6, cam: 18 }, { name: 'callers', fight: 'bone-callers', at: [-9, -2], secs: 6, cam: 22 },
  { name: 'drum', fight: 'far-drum', at: [5, -3.5], secs: 3, cam: 15 }, { name: 'light', fight: 'light-to-light', at: [-2.5, 25], secs: 3, cam: 16 }, { name: 'hatch', fight: 'guard-post', at: [14, -2], secs: 114, cam: 15 }, { name: 'post', fight: 'guard-post', at: [10.5, 2.3], secs: 54, cam: 17 },
];
const load = async (file) => { const r = await rolldown({ input: join(here, '../../packages/sim/src', file), logLevel: 'silent' }), { output } = await r.generate({ format: 'esm', codeSplitting: false }); return import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64')); };
const { ARCHETYPES } = await load('archetypes.ts'), { CHALLENGES } = await load('challenges/index.ts'), { MAX_SEATS } = await load('world.ts');
const stop = await startPreview(), b = await launchChrome({ headless: true, protocolTimeout: 1800000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
try {
  for (const s of [PIECES[0], ENEMIES[4], ...PIECES.slice(1), ...ENEMIES.filter((e, k) => k !== 4)].filter((q) => !only || only.includes(q.name))) {
    const p = await b.newPage(), w = s.kind ? 640 : 1120, h = 640, big = s.cam > 9;
    p.on('pageerror', (e) => console.error(s.name, 'page error:', e.message));
    await p.setViewport({ width: w, height: h, deviceScaleFactor: s.kind ? 2.5 : 1 });
    await p.goto(`${ROOT}?timerloop=1&cam=${s.kind ? (big ? 20 : 12) : s.cam ?? 18}&at=${s.fight}#challenge`);
    await p.waitForFunction(() => window.wizardSim?.menu && !window.wizardSim.view.busy && document.querySelector('.cf')?.innerText.includes('How hard'), { timeout: 240000, polling: 200 });
    await p.addStyleTag({ content: 'body>*:not(#app){visibility:hidden!important}' });
    const arch = ARCHETYPES.findIndex((a) => a.id === s.kind), start = CHALLENGES.find((c) => c.id === s.fight).start;
    await p.evaluate((q) => {
      const W = window.wizardSim.world, B = W.bodies, x0 = B.x[0], y0 = B.y[0], alive = () => [...B.kind.keys()].filter((i) => i >= q.seats && B.kind[i] && B.hp[i] > 0); let it = -1;
      setInterval(() => {
        B.hp[0] = B.maxHp[0];
        if (q.at) { B.x[0] = x0 - q.start[0] + q.at[0]; B.y[0] = y0 - q.start[1] + q.at[1]; }
        if (!q.kind) return;
        if (it < 0 || B.hp[it] <= 0) it = alive().find((i) => B.arch[i] === q.arch && !!W.twist?.has[i] === !!q.keg) ?? -1;
        B.x[0] = x0; B.y[0] = y0;
        for (const i of alive()) if (i !== it) { B.x[i] = x0; B.y[i] = y0 + 30; }
        if (it >= 0) { B.x[it] = x0; B.y[it] = y0 - q.up; }
      }, 8);
    }, { ...s, arch, start, up: big ? 4.5 : 4, seats: MAX_SEATS });
    await p.keyboard.press('4');
    await p.waitForFunction((t) => window.wizardSim.world.clock[0] > t, { timeout: 1200000, polling: 50 }, Math.round((s.secs ?? 2) * 60) + 10);
    await p.evaluate(() => { const big = window.wizardSim.view.renderer?.domElement ?? [...document.querySelectorAll('#app canvas')].find((c) => c.getContext('webgl2')); for (const e of document.querySelectorAll('body *')) if (e !== big && !e.contains(big)) e.style.setProperty('visibility', 'hidden', 'important'); });
    await p.screenshot({ path: join(out, `${s.name}.webp`), type: 'webp', quality: 82, ...(s.kind ? { clip: big ? { x: 255, y: s.top ?? 60, width: 130, height: 130 } : { x: 260, y: 24, width: 120, height: 120 } } : {}) });
    console.log(s.name);
    await p.close();
  }
} finally { await b.close(); await stop?.(); }
