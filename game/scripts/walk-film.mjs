// usage: node scripts/walk-film.mjs [out-dir] [--warm] [--gpu] [--only S,A,...] [--frames 3,7-9] [--at x,y[,deg];...] [--near [margin]] [--draft] [--size 1280x720] [--settle 1] [--paths paths.json] [--every 22] [--cam 34] [--room district [--shot buildings]] [--mood morning] [--qs groundbake=0]   (npm run film:walks)
// Films the opening's grey walk (the `district` room) as a player walks it: for each of the seven walks (tools/opening-
// paper-map/make.py WALKS), the shortest path walk_check.py finds through the built room, a point about every `--every` u,
// and at each point seats 0 and 1 side by side facing along the walk, the camera snapped to them at the game's distance
// (cam 34, as the district shots), one frame as <walk>-<nn>.png in out-dir (default shots/walk-film). A caption in the
// corner names the walk, the frame and the sim point. The paths come from `python ../tools/opening-paper-map/walk_check.py
// --paths`, run here unless --paths names a file it wrote; its answer is kept (by the room file and --every) and reused.
// --mood names the scene's hour (world/mood.ts), day without it. --room opening films the one world of built places instead (the same coordinates; loaded by its shot opening-start).
// Fewer frames: --only names walks, --frames picks frames of each by number (3,7-9), --at films only the given sim points
// (x,y facing deg, 0 = +x, 90 = +y; default 0), as at-<n>.png.
// Faster (game/docs/renders.md, says when each fits):
//   --warm   sends the job to this worktree's warm render server (scripts/render-server.mjs), starting it in the background
//            if it isn't running: the first run loads the room as usual, later ones skip the load. The call blocks until
//            the frames are written.
//   --draft  960x540 frames, captioned DRAFT: for placement and layout loops, never for a look check (full HD is the default).
//   --near [margin]  builds only the kit pieces within margin u (default 40) of the frames' points (?kitnear=): faster
//            loading; what stands outside is missing, its shadows too, so not for look checks either.
// --size sets the frame (default 1920x1080): a basic GPU can fail its shaders at full HD and film white frames.
// --settle: frames drawn at each point, the last saved (default 1: the ground bakes and the fades land whole in it).
// Serves the dev server on DEV_PORT (default 5296), or uses DEV_URL if one is running. --gpu asks Chrome for the real GPU.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { takeOpt } from './lab-page.mjs';
import { openRenderer, viaServer } from './render-server.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); if (i >= 0) args.splice(i, 1); return i >= 0; };
const gpu = flag('gpu'), warm = flag('warm'), draft = flag('draft');
const only = takeOpt(args, 'only', '');
const pick = takeOpt(args, 'frames', '');
const at = takeOpt(args, 'at', '');
const every = takeOpt(args, 'every', '22');
const cam = takeOpt(args, 'cam', '34');
const room = takeOpt(args, 'room', 'district');
const shot = takeOpt(args, 'shot', room === 'district' ? 'district' : `${room}-start`);   // the shot that loads the room
const mood = takeOpt(args, 'mood', '');
let qs = takeOpt(args, 'qs', '');   // more page options, joined with &
const settle = Number(takeOpt(args, 'settle', '1'));
// --near takes an optional margin
const ni = args.indexOf('--near');
const near = ni < 0 ? 0 : Number(/^\d+(\.\d+)?$/.test(args[ni + 1] ?? '') ? args.splice(ni, 2)[1] : (args.splice(ni, 1), 40));
const [W, H] = takeOpt(args, 'size', draft ? '960x540' : '1920x1080').split('x').map(Number);   // the frame, px (a basic GPU may fail its shaders at full HD)
let pathsFile = takeOpt(args, 'paths', '');
const out = resolve(args.shift() ?? 'shots/walk-film');
mkdirSync(out, { recursive: true });
const t0 = Date.now();

/** "3,7-9" -> a test for frame numbers; empty: every frame. */
const picked = (spec) => {
  if (!spec) return () => true;
  const set = new Set();
  for (const part of spec.split(',')) { const [a, b = a] = part.split('-').map(Number); for (let k = a; k <= b; k++) set.add(k); }
  return (k) => set.has(k);
};

// the stations: each frame's file, point, heading and caption
const stations = [];
const tag = draft || W * H < 1920 * 1080 ? `  DRAFT ${W}x${H}` : '';
if (at) {
  at.split(';').filter(Boolean).forEach((s, k) => {
    const [x, y, deg = 0] = s.split(',').map(Number), a = (deg * Math.PI) / 180;
    stations.push({ file: `${out}/at-${String(k).padStart(2, '0')}.png`, x, y, ux: Math.cos(a), uy: Math.sin(a), caption: `at ${k}  sim (${x.toFixed(0)}, ${y.toFixed(0)}) facing ${deg}${tag}` });
  });
} else {
  if (!pathsFile) {
    // walk_check reads the district room and the sheet: its answer for the same files and spacing is reused
    const inputs = ['../../tools/opening-paper-map/walk_check.py', '../../tools/opening-paper-map/make.py', '../content/generated/rooms/district.room.json'].map((f) => join(here, f));
    const h = createHash('sha1').update(every);
    for (const f of inputs) h.update(existsSync(f) ? readFileSync(f) : f);
    const cached = join(tmpdir(), 'wizard-sim-walk-paths', `${h.digest('hex').slice(0, 16)}.json`);
    pathsFile = join(out, 'paths.json');
    if (existsSync(cached)) copyFileSync(cached, pathsFile);
    else {
      const py = spawnSync(process.env.PYTHON || 'python', [join(here, '../../tools/opening-paper-map/walk_check.py'), '--paths', pathsFile, '--every', every], { stdio: 'inherit' });
      if (py.status !== 0 && py.status !== 1) throw new Error(`walk_check.py failed (${py.status ?? py.error})`);
      // (status 1: a walk failed its check; not kept, so the next run says so again)
      if (py.status === 0) { mkdirSync(dirname(cached), { recursive: true }); copyFileSync(pathsFile, cached); }
    }
  }
  const want = picked(pick);
  for (const [id, walk] of Object.entries(JSON.parse(readFileSync(pathsFile, 'utf8')))) {
    if (only && !only.split(',').includes(id)) continue;
    const pts = walk.points;
    for (let k = 0; k < pts.length; k++) {
      if (!want(k)) continue;
      const [x, y] = pts[k];
      // facing along the walk: towards the next point (the last frame keeps the last leg's heading)
      const [ax, ay] = k + 1 < pts.length ? pts[k] : pts[k - 1], [bx, by] = k + 1 < pts.length ? pts[k + 1] : pts[k];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
      stations.push({ file: `${out}/${id}-${String(k).padStart(2, '0')}.png`, x, y, ux: dx / len, uy: dy / len, caption: `walk ${id} ${String(k).padStart(2, '0')}/${pts.length - 1}  sim (${x.toFixed(0)}, ${y.toFixed(0)})  ${walk.name}${tag}` });
    }
  }
}
if (!stations.length) throw new Error('no frames to film (check --only, --frames, --at)');
if (near > 0) {
  const xs = stations.map((s) => s.x), ys = stations.map((s) => s.y);
  qs = [qs, `kitnear=${[Math.min(...xs) - near, Math.min(...ys) - near, Math.max(...xs) + near, Math.max(...ys) + near].map((v) => Math.round(v)).join(',')}`].filter(Boolean).join('&');
}
const job = { shot, cam, mood, qs, size: [W, H], settle, stations };

/** Prints one result line from the renderer; throws on an error. */
const show = (o) => {
  if (o.error) throw new Error(o.error);
  if (o.loaded) console.log(o.loadS > 2 ? `loaded in ${o.loadS} s` : 'page already loaded');
  else if (o.frame) console.log('frame', o.frame, `(${(o.ms / 1000).toFixed(1)} s)`);
  else if (o.done) console.log(`${o.frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
};

if (warm) await viaServer(job, show, gpu);
else {
  const r = await openRenderer({ gpu, devPort: Number(process.env.DEV_PORT) || 5296, devUrl: process.env.DEV_URL ?? '' });
  try { await r.run(job, show); } finally { await r.close(); }
}
