// Stills of the lobby with its wizards, for looking at: opens one page per player (BroadcastChannel, same machine) and
// photographs the first one's window at each size. Usage:
//   node scripts/lobby-shot.mjs <out dir> [--players 3] [--sizes 1600x900,1100x700,390x844] [--at 1,4] [--guest] [--pick practice] [--more] [--dpr 2]
// --at: seconds after the wizards are up (the idles are under way at 1.5 s and later). --guest: the last player's page.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchChrome } from './serve.mjs';
import { startLab, takeOpt } from './lab-page.mjs';

const args = process.argv.slice(2), flag = (f) => { const i = args.indexOf(f); return i >= 0 && !!args.splice(i, 1); };
const dpr = Number(takeOpt(args, 'dpr', 1));
const players = Number(takeOpt(args, 'players', 3)), sizes = takeOpt(args, 'sizes', '1600x900').split(',').map((s) => s.split('x').map(Number));
const at = takeOpt(args, 'at', '2').split(',').map(Number), pick = takeOpt(args, 'pick', ''), guest = flag('--guest'), more = flag('--more'), out = args[0] ?? 'shots/lobby';
const NAMES = ['Ada', 'Bo', 'Cy', 'Didrik the Magnificent'];
mkdirSync(out, { recursive: true });
const lab = await startLab('index', 5393);
const browser = await launchChrome({ headless: true, protocolTimeout: 120_000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling'] });
try {
  let code = 'new', shown;
  for (let i = 0; i < players; i++) {
    const p = await browser.newPage(), subject = guest ? i === players - 1 : i === 0;
    p.on('pageerror', (e) => console.log(`page error: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error' || /lobby:/.test(m.text())) console.log(m.text().slice(0, 300)); });
    if (subject) { shown = p; await p.setViewport({ width: sizes[0][0], height: sizes[0][1], deviceScaleFactor: dpr }); }
    await p.goto(`${lab.url(`net=bc&join=${code}${subject ? '' : '&norender=1'}`)}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await p.waitForSelector('.lb-code', { timeout: 60_000 });
    await p.$eval('#lb-name', (e, n) => { e.value = n; e.dispatchEvent(new Event('input')); }, NAMES[i]);
    code = await p.$eval('.lb-code', (e) => e.textContent);
  }
  await shown.bringToFront();
  if (pick) await shown.$eval(`[data-scenario="${pick}"]`, (e) => e.click());
  if (more) await shown.$eval('.lb-more', (e) => e.click());
  await shown.waitForSelector('.lb-court canvas.up', { timeout: 90_000 });
  const t0 = Date.now();
  for (const s of at) {
    await new Promise((r) => setTimeout(r, Math.max(0, s * 1000 - (Date.now() - t0))));
    for (const [width, height] of sizes) {
      await shown.setViewport({ width, height, deviceScaleFactor: dpr });
      await new Promise((r) => setTimeout(r, 700));
      const file = join(out, `lobby-${players}p-${width}x${height}-${s}s${guest ? '-guest' : ''}.png`);
      await shown.screenshot({ path: file, fullPage: false });
      console.log(file);
    }
  }
} finally { await browser.close(); lab.stop(); }
