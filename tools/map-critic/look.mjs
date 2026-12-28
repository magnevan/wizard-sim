/**
 * Takes the pictures the map critics look at: a dealt land whole, each of its places from above, and spots on it as a player sees them.
 *   node tools/map-critic/look.mjs <land> --out <dir> [--port 5460] [--only land,place,spot] [--spots 36] [--at "x,y x,y"] [--ways] [--jobs 2]
 * --ways: for a round about roads and footpaths, their ends, bends and crossings instead of places and things.
 * The land has to lie in game/packages/client/public/lands with its weather (.json and .bin; game/scripts/deal-lands.mjs --ids <land> --keep makes both).
 * Writes <dir>/pictures/*.jpg, which is all a critic may see, and <dir>/key/*.json: where each picture is and what stands where in it, for trace.mjs.
 * About 100 s to load and 10 to 25 s a picture without a graphics card, so two browsers share the work (5 GB each: three ran 15 GB out of memory). A run that was cut off goes on where it stopped.
 */
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLab } from '../../game/scripts/lab-page.mjs';
import { launchChrome } from '../../game/scripts/serve.mjs';
import { heightOf, shotsOf, wayShots } from './shots.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), LANDS = join(HERE, '../../game/packages/client/public/lands');
const args = process.argv.slice(2), arg = (name, or) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : or; };
const land = args[0], out = arg('out'), only = arg('only', 'land,place,spot').split(',');
if (!land || !out) throw new Error('look.mjs <land> --out <dir>');
for (const ext of ['json', 'bin']) if (!existsSync(join(LANDS, `${land}.${ext}`))) throw new Error(`${land}.${ext} isn't in ${LANDS}${ext === 'bin' ? ': without its weather the ground looks rougher than in the game (node tools/wilds/settle.mjs --lands)' : ''}`);
const laid = readFileSync(join(LANDS, `${land}.json`), 'utf8'), { room, kit } = JSON.parse(laid);
const at = arg('at'); // (the sim's x,y, points parted by spaces: pictures of only those)
const shots = at ? at.split(' ').map((p) => p.split(',').map(Number)).map(([x, y]) => ({ scale: 'spot', name: `at_${Math.round(x)}_${Math.round(y)}`, x, y, h: heightOf(kit, x, y), wizard: [x, y + 3.5], why: 'asked for' })) : args.includes('--ways') ? wayShots({ room, kit, spots: Number(arg('spots', 30)) }) : shotsOf({ room, kit, spots: Number(arg('spots', 36)) }).filter((s) => only.includes(s.scale));
for (const d of ['pictures', 'key']) mkdirSync(join(out, d), { recursive: true });
// (a folder holds one laying of one land: the pictures in it, and what critics said of them, are used again)
const mark = `${land} ${createHash('sha1').update(laid).digest('hex')}`, marked = join(out, 'laying.txt');
if (existsSync(marked) && readFileSync(marked, 'utf8') !== mark) throw new Error(`${out} holds pictures of another land, or of this one before it was dealt again: give a new --out`);
writeFileSync(marked, mark);
const jobs = Number(arg('jobs', 2)), [mine, of] = arg('part', '0/1').split('/').map(Number);
if (jobs > 1 && !args.includes('--part')) {
  const ends = await Promise.all(Array.from({ length: jobs }, (_, n) => new Promise((done) => spawn(process.execPath, [fileURLToPath(import.meta.url), ...args, '--part', `${n}/${jobs}`, '--port', String(Number(arg('port', 5460)) + n)], { stdio: 'inherit' }).on('close', done))));
  process.exit(ends.some(Boolean) ? 1 : 0);
}

const W = 1280, H = 960, t0 = Date.now(), since = () => ((Date.now() - t0) / 1000).toFixed(0);
const lab = await startLab('index', Number(args[args.lastIndexOf('--port') + 1]) || 5460);
const browser = await launchChrome({ headless: true, protocolTimeout: 900_000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], renderSlot: false });
const todo = shots.filter((s, i) => i % of === mine && !existsSync(join(out, 'key', `${s.name}.json`)));
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.setViewport({ width: W, height: H });
  // (groundbake=0: the ground's cache takes 30 s to fill at each new place without a graphics card, and leaves seams when seen from high up)
  await page.goto(lab.url(`shot=${land}&hud=0&groundbake=0`), { waitUntil: 'load', timeout: 300_000 });
  await page.waitForFunction('window.__ready===true||!!window.__error', { timeout: 600_000, polling: 500 });
  const broken = await page.evaluate(() => window.__error);
  if (broken) throw new Error(`the page failed: ${broken}`);
  console.log(`${land} loaded after ${since()} s, ${todo.length} pictures to take`);
  await page.evaluate((W, H) => {
    const { view } = window.wizardSim, c = view.camera, slant = (46 * Math.PI) / 180, far = 250, lens = c.place, project = c.cam.updateProjectionMatrix;
    window.T = performance.now();
    c.follow = () => {};
    window.critic = { slant, lens: () => { c.place = lens; c.cam.updateProjectionMatrix = project; c.cam.updateProjectionMatrix(); },
      // no lens: the game's slant, but as far as you like without the edges leaning
      flat: (k) => {
        c.cam.updateProjectionMatrix = () => {};
        c.place = function () {
          const t = this.target, e = this.cam.projectionMatrix.elements, n = 20, f = 600;
          this.cam.position.set(t.x, t.y + Math.sin(slant) * far, t.z + Math.cos(slant) * far); this.cam.lookAt(t.x, t.y, t.z);
          e.fill(0); e[0] = (2 * k) / W; e[5] = (2 * k) / H; e[10] = -2 / (f - n); e[14] = -(f + n) / (f - n); e[15] = 1;
          this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert(); this.cam.updateMatrixWorld();
        };
      } };
  }, W, H);
  const things = kit.instances.filter((i) => /^(dress|setpiece|house|building|fence)\./.test(i.p)).map((i) => [i.p, i.src ?? i.id ?? '', i.x ?? i.pts?.[0]?.[0], i.y ?? i.pts?.[0]?.[1], i.h ?? 0]).filter((t) => Number.isFinite(t[2]));
  for (const b of kit.buildings ?? []) { const poly = b.volumes[0].poly; things.push([`house.${b.building}`, b.src, poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length, b.h ?? 0]); }
  let first = true;
  for (const s of todo) {
    const t1 = Date.now();
    const got = await page.evaluate(async (s, first, things, W, H) => {
      const { world, view } = window.wizardSim, c = view.camera, b = world.bodies, [w, h] = view.kit.data.size;
      if (s.k) window.critic.flat(s.k); else window.critic.lens();
      // (the two wizards stand in a spot's picture, for the size of things; from above they'd only be dots)
      const [px, py] = s.wizard ?? [-w, -h];
      for (let i = 0; i < 2; i++) { b.x[i] = px + i * 2.4 - 1.2; b.y[i] = py; b.face[i] = 0.25; }
      view.beforeStep(world);
      c.target.set(s.x + w / 2, s.h ?? 0, s.y + h / 2); c.place();
      view.ground.budget = 1e9;
      const draw = (ago) => { view.lastDraw = window.T - ago; view.draw(world, 1, window.T); };
      draw(1000); view.renderer.getContext().finish();
      await new Promise((r) => setTimeout(r, first ? 8000 : 60));
      if (first) draw(16);
      const url = view.canvas.toDataURL('image/jpeg', 0.86), v = c.target.clone(), seen = [];
      for (const [p, src, x, y, up] of things) { v.set(x, up, y).project(c.cam); if (Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02) seen.push([p, src, Math.round(((v.x + 1) / 2) * W), Math.round(((1 - v.y) / 2) * H), Math.round(x - w / 2), Math.round(y - h / 2)]); }
      return { url, seen };
    }, s, first, things, W, H);
    first = false;
    writeFileSync(join(out, 'pictures', `${s.name}.jpg`), Buffer.from(got.url.split(',')[1], 'base64'));
    writeFileSync(join(out, 'key', `${s.name}.json`), JSON.stringify({ land, ...s, seen: got.seen }));
    console.log(`${s.name}  ${s.why}  ${((Date.now() - t1) / 1000).toFixed(1)} s`);
  }
  console.log(`${todo.length} pictures after ${since()} s`);
} finally { await browser.close(); lab.stop(); }
process.exit(0);
