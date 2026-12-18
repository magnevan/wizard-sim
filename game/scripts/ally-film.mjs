// usage: node scripts/ally-film.mjs [out-dir] [--gpu] [--cam 12] [--every 4] [--ticks 600]
// The ally soldier fighting three goblins (index.html ?shot=ally-fight), a frame every `every` ticks: his swings,
// flinches and fall, to check his clips at play zoom. Frames: <out-dir>/fNNN.png (default shots/ally-film).
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchChrome } from './serve.mjs';
import { startLab, takeOpt } from './lab-page.mjs';

const args = process.argv.slice(2);
const gpu = args.includes('--gpu');
if (gpu) args.splice(args.indexOf('--gpu'), 1);
const cam = takeOpt(args, 'cam', '12'), every = +takeOpt(args, 'every', '4'), ticks = +takeOpt(args, 'ticks', '600');
const out = resolve(args[0] ?? 'shots/ally-film');
mkdirSync(out, { recursive: true });
const ext = process.env.DEV_URL;
const lab = ext ? { url: (qs) => `${ext}/index.html?${qs}`, stop: () => {} } : await startLab('index', 5294, 'DEV_URL');
try {
  const gl = gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await launchChrome({ headless: true, protocolTimeout: 900000, args: gl });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(lab.url(`shot=ally-fight&cam=${cam}&local=0`), { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 600000, polling: 2000 });
  for (let k = 0, f = 0; k < ticks; k += every, f++) {
    await page.evaluate((n) => window.__advance(n), every);
    await page.screenshot({ path: `${out}/f${String(f).padStart(3, '0')}.png` });
    console.log('frame', f, 'tick', k + every, new Date().toISOString());
  }
  await browser.close();
  console.log('frames ->', out);
} finally { lab.stop(); }
