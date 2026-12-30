// usage: node scripts/fade-clip.mjs [out.mp4] --from x,y --to x,y [--room opening] [--shot trip3 --near x0,y0,x1,y1] [--speed 4.2] [--hold 1.5] [--fps 30] [--cam 34] [--gpu]
// A clip of two wizards walking side by side in a straight line from one sim point to another, the camera following,
// to judge how what stands in front of them fades out of the way and back (view3d/fade.ts). Time in the clip is the
// game's: each frame is drawn at its own clock (1/fps on from the last), however long the screenshot takes. They stand
// `hold` seconds at each end, so the fade can be seen settling. Frames go to <out>-frames/, then ffmpeg makes the mp4.
// --shot: start from that shot (client shots.ts) instead of the room's; --near: build only the kit pieces in that box (sim u).
// Serves the dev server on DEV_PORT (default 5297), or uses DEV_URL if one is running. --gpu asks Chrome for the real GPU.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchChrome } from './serve.mjs';
import { startLab, takeOpt } from './lab-page.mjs';

const args = process.argv.slice(2);
const gpu = args.includes('--gpu');
if (gpu) args.splice(args.indexOf('--gpu'), 1);
const room = takeOpt(args, 'room', 'opening'), cam = takeOpt(args, 'cam', '34');
const shot = takeOpt(args, 'shot', room === 'district' ? 'district' : `${room}-start`), near = takeOpt(args, 'near', '');
const pt = (s) => s.split(',').map(Number);
const from = pt(takeOpt(args, 'from', '')), to = pt(takeOpt(args, 'to', ''));
const speed = Number(takeOpt(args, 'speed', '4.2')), hold = Number(takeOpt(args, 'hold', '1.5')), fps = Number(takeOpt(args, 'fps', '30'));
if (from.length !== 2 || to.length !== 2 || from.concat(to).some((v) => !Number.isFinite(v))) throw new Error('give --from x,y and --to x,y (sim units)');
const out = resolve(args.shift() ?? 'shots/fade-clip.mp4'), frames = out.replace(/\.mp4$/, '') + '-frames';
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });

const ext = process.env.DEV_URL;
const lab = ext ? { url: (qs) => `${ext}/index.html?${qs}`, stop: () => {} } : await startLab('index', 5297, 'DEV_URL');
try {
  const gl = gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await launchChrome({ headless: true, protocolTimeout: 900000, args: gl });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(lab.url(`shot=${shot}&cam=${cam}${near ? `&kitnear=${near}&local=0` : ''}`), { waitUntil: 'load', timeout: 300000 });
  await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 900000, polling: 2000 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error(err);
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]), walk = len / speed, total = walk + 2 * hold, n = Math.ceil(total * fps);
  const ux = (to[0] - from[0]) / (len || 1), uy = (to[1] - from[1]) / (len || 1);
  let clock = await page.evaluate(() => performance.now());
  for (let k = 0; k <= n; k++) {
    const t = Math.min(walk, Math.max(0, k / fps - hold)), x = from[0] + ux * speed * t, y = from[1] + uy * speed * t;
    clock += 1000 / fps;
    await page.evaluate((x, y, ux, uy, clock) => {
      const { world, view } = window.wizardSim, b = world.bodies;
      const face = ((Math.atan2(uy, ux) / (2 * Math.PI)) % 1 + 1) % 1, side = [[-uy * 1.2, ux * 1.2], [uy * 1.2, -ux * 1.2]];
      for (let s = 0; s < 2; s++) { b.x[s] = x + side[s][0]; b.y[s] = y + side[s][1]; b.face[s] = face; }
      view.beforeStep(world);
      view.camera.reset();
      view.draw(world, 1, clock);
    }, x, y, ux, uy, clock);
    await page.screenshot({ path: `${frames}/${String(k).padStart(4, '0')}.png` });
  }
  await browser.close();
  const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${frames}/%04d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', out], { stdio: 'inherit' });
  if (ff.status !== 0) throw new Error(`ffmpeg failed (${ff.status ?? ff.error})`);
  console.log(`${n + 1} frames, ${total.toFixed(1)} s -> ${out}`);
} finally { lab.stop(); }
