// usage: node scripts/walk-film.mjs [out-dir] [--gpu] [--look pitch,yaw[,dx,dy]] [--only S,A,...] [--paths paths.json] [--every 22] [--cam 34] [--room district [--shot buildings]] [--mood morning] [--qs groundbake=0] [--size 1280x720]   (npm run film:walks)
// Films the opening's grey walk (the `district` room) as a player walks it: for each of the seven walks (tools/opening-
// paper-map/make.py WALKS), the shortest path walk_check.py finds through the built room, a point about every `--every` u,
// and at each point seats 0 and 1 side by side facing along the walk, the camera snapped to them at the game's distance
// (cam 34, as the district shots), one frame as <walk>-<nn>.png in out-dir (default shots/walk-film). A caption in the
// corner names the walk, the frame and the sim point. One page load for every frame (the room is big: the first load
// takes a minute or more). The paths come from `python ../tools/opening-paper-map/walk_check.py --paths`, run here
// unless --paths names a file it wrote.
// --mood names the scene's hour (lab/mood.ts), day without it. --room opening films the one world of built places instead (the same coordinates; loaded by its shot opening-start).
// --size sets the frame (default 1920x1080): a basic GPU can fail its shaders at full HD and film white frames.
// Serves the dev server on DEV_PORT (default 5296), or uses DEV_URL if one is running. --gpu asks Chrome for the real GPU.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome } from './serve.mjs';
import { startLab, takeOpt } from './lab-page.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const gpu = args.includes('--gpu');
if (gpu) args.splice(args.indexOf('--gpu'), 1);
const only = takeOpt(args, 'only', '');
const every = takeOpt(args, 'every', '22');
const cam = takeOpt(args, 'cam', '34');
const room = takeOpt(args, 'room', 'district');
const shot = takeOpt(args, 'shot', room === 'district' ? 'district' : `${room}-start`);   // the shot that loads the room
const mood = takeOpt(args, 'mood', '');
const qs = takeOpt(args, 'qs', '');   // more page options, joined with &
// --look pitch,yaw[,dx,dy] (degrees; sim u): a seam close-up's camera, lower than the game's 46 degrees, turned by yaw, aimed dx, dy from the pair
const look = takeOpt(args, 'look', '').split(',').filter(Boolean).map(Number);
const [W, H] = takeOpt(args, 'size', '1920x1080').split('x').map(Number);   // the frame, px (a basic GPU may fail its shaders at full HD)
let pathsFile = takeOpt(args, 'paths', '');
const out = resolve(args.shift() ?? 'shots/walk-film');
mkdirSync(out, { recursive: true });

if (!pathsFile) {
  pathsFile = join(out, 'paths.json');
  const py = spawnSync(process.env.PYTHON || 'python', [join(here, '../../tools/opening-paper-map/walk_check.py'), '--paths', pathsFile, '--every', every], { stdio: 'inherit' });
  if (py.status !== 0 && py.status !== 1) throw new Error(`walk_check.py failed (${py.status ?? py.error})`);
}
const walks = Object.entries(JSON.parse(readFileSync(pathsFile, 'utf8'))).filter(([id]) => !only || only.split(',').includes(id));

const ext = process.env.DEV_URL;
const lab = ext ? { url: (qs) => `${ext}/index.html?${qs}`, stop: () => {} } : await startLab('index', 5296, 'DEV_URL');
const t0 = Date.now();
try {
  const gl = gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await launchChrome({ headless: true, protocolTimeout: 900000, args: gl });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text().slice(0, 800)); });
  await page.setViewport({ width: W, height: H });
  await page.goto(lab.url(`shot=${shot}&cam=${cam}${mood ? `&mood=${mood}` : ''}${qs ? `&${qs}` : ''}`), { waitUntil: 'load', timeout: 300000 });
  await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 900000, polling: 2000 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error(err);
  console.log(`loaded in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await page.evaluate(() => {
    const c = document.createElement('div');
    c.id = 'walk-caption';
    Object.assign(c.style, { position: 'fixed', left: '12px', top: '12px', padding: '6px 10px', background: 'rgba(0,0,0,0.6)', color: '#fff', font: '20px monospace', zIndex: '99', pointerEvents: 'none' });
    document.body.append(c);
  });
  let n = 0;
  for (const [id, walk] of walks) {
    const pts = walk.points;
    for (let k = 0; k < pts.length; k++) {
      const [x, y] = pts[k];
      // facing along the walk: towards the next point (the last frame keeps the last leg's heading)
      const [ax, ay] = k + 1 < pts.length ? pts[k] : pts[k - 1], [bx, by] = k + 1 < pts.length ? pts[k + 1] : pts[k];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
      const caption = `walk ${id} ${String(k).padStart(2, '0')}/${pts.length - 1}  sim (${x.toFixed(0)}, ${y.toFixed(0)})  ${walk.name}`;
      await page.evaluate(async (x, y, ux, uy, caption, look) => {
        const { world, view } = window.wizardSim, b = world.bodies;
        const face = ((Math.atan2(uy, ux) / (2 * Math.PI)) % 1 + 1) % 1;
        // side by side across the heading, 1.2 u either side of the path
        const side = [[-uy * 1.2, ux * 1.2], [uy * 1.2, -ux * 1.2]];
        for (let s = 0; s < 2; s++) { b.x[s] = x + side[s][0]; b.y[s] = y + side[s][1]; b.face[s] = face; }
        view.beforeStep(world);   // the drawn position is the new one, not eased from the last frame
        view.camera.reset();
        if (look.length) {
          const c = view.camera, [pd, yd, dx = 0, dy = 0] = look, P = (pd * Math.PI) / 180, Y = (yd * Math.PI) / 180;
          c.place = function () {
            const tx = this.target.x + dx, tz = this.target.z + dy, dist = (this.span() * Math.sin(P)) / (2 * Math.tan((14 * Math.PI) / 180));
            this.cam.position.set(tx + Math.sin(Y) * Math.cos(P) * dist, this.target.y + Math.sin(P) * dist, tz + Math.cos(Y) * Math.cos(P) * dist);
            this.cam.lookAt(tx, this.target.y, tz); this.cam.updateMatrixWorld();
          };
        }
        document.getElementById('walk-caption').textContent = caption;
        // a few frames, so the fading of what stands in front settles
        for (let f = 0; f < 6; f++) { view.draw(world, 1, performance.now()); await new Promise((r) => setTimeout(r, 60)); }
      }, x, y, dx / len, dy / len, caption, look);
      const file = `${out}/${id}-${String(k).padStart(2, '0')}.png`;
      await page.screenshot({ path: file });
      n++;
      console.log('frame', file);
    }
  }
  console.log(`${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await browser.close();
} finally { lab.stop(); }
