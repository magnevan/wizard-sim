#!/usr/bin/env node
// Rebuilds every committed generated file from its sources, in dependency order. Run it after merging main (or any
// branch) instead of hand-merging generated files; the merge driver (tools/merge-generated.mjs) keeps this branch's
// copy of each so the merge never stops on them.
//
//   node tools/regen.mjs                    everything: district + plantings + opening, every kit scene, rooms, the decisions index
//   node tools/regen.mjs --scenes court,yard   only these kit scenes (the opening chain still runs when one of its places is named)
//   node tools/regen.mjs --docs             only the decisions index
//   node tools/regen.mjs --dry              print the steps, run nothing
//
// Order (each step reads what the one before wrote):
//   1. tools/opening-paper-map/greybox.py   -> tools/kit/scenes/district.scene.json
//   2. tools/opening-paper-map/planting.py  -> planting objects in the place scenes (court, infirmary, yard, start, battery)
//   3. tools/kit/compose.py opening         -> tools/kit/scenes/opening.scene.json
//   4. tools/kit/compile.py <scene> [--room] per scene with a committed world/kit-<scene>.json
//                                            -> world/kit-<scene>.json, content/generated/layouts/<scene>-stones.json,
//                                               content/generated/rooms/<scene>.room.json (when the scene has a room);
//                                            scenes with only a committed stone layout (yard, start, battery) are laid the same way
//   5. npm run content:build (in game/)     -> packages/sim/src/rooms.gen.ts, rooms/*.gen.ts
//   6. tools/docs-check/decisions.mjs       -> docs/decisions/README.md (below its marker)
// Needs Python with shapely, numpy, scipy and Pillow (stone layouts use the last two). A full run takes about 5 min.
// why: code/2026-12-21-regen-after-merge
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORLD = join(ROOT, 'game/packages/client/src/world');
const ROOMS = join(ROOT, 'game/content/generated/rooms');
// The places compose.py folds into the opening, and the scenes greybox.py / planting.py write.
const OPENING_PARTS = ['district', 'court', 'infirmary', 'yard', 'start', 'battery', 'opening'];

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const docsOnly = args.includes('--docs');
const only = (() => {
  const i = args.indexOf('--scenes');
  return i >= 0 ? (args[i + 1] || '').split(',').filter(Boolean) : null;
})();

function python() {
  for (const p of [process.env.PYTHON, 'python', 'python3'].filter(Boolean)) {
    const r = spawnSync(p, ['-c', 'import shapely, numpy, scipy, PIL'], { stdio: 'ignore' });
    if (r.status === 0) return p;
  }
  console.error('regen: no Python with shapely, numpy, scipy and Pillow (pip install shapely numpy scipy pillow, or set PYTHON).');
  process.exit(2);
}

const failed = [];
function run(label, cmd, cmdArgs, cwd = ROOT, soft = false) {
  console.log(`regen: ${label}: ${cmd} ${cmdArgs.join(' ')}`);
  if (dry) return;
  const t = Date.now();
  const r = spawnSync(cmd, cmdArgs, { cwd, stdio: ['ignore', soft ? 'inherit' : 'ignore', 'inherit'], shell: process.platform === 'win32' && cmd === 'npm' });
  if (r.status !== 0 && soft) { failed.push(label); console.error(`regen: ${label} exited ${r.status} (see above); carrying on`); return; }
  if (r.status !== 0) {
    console.error(`regen: ${label} failed (exit ${r.status}); stopping so later steps don't build on a stale file.`);
    process.exit(1);
  }
  console.log(`regen: ${label} done in ${((Date.now() - t) / 1000).toFixed(0)} s`);
}

const LAYOUTS = join(ROOT, 'game/content/generated/layouts');
const scenes = readdirSync(WORLD)
  .filter((f) => /^kit-.+\.json$/.test(f))
  .map((f) => f.slice(4, -5))
  .filter((s) => existsSync(join(ROOT, 'tools/kit/scenes', `${s}.scene.json`)))
  .sort();

if (!docsOnly) {
  const py = dry ? 'python' : python();
  const want = only ?? scenes;
  const unknown = want.filter((s) => !scenes.includes(s) && !existsSync(join(LAYOUTS, `${s}-stones.json`)));
  if (unknown.length) { console.error(`regen: no kit scene ${unknown.join(', ')} (have: ${scenes.join(', ')})`); process.exit(2); }
  if (!only || want.some((s) => OPENING_PARTS.includes(s))) {
    run('district', py, ['tools/opening-paper-map/greybox.py']);
    run('planting', py, ['tools/opening-paper-map/planting.py']);
    run('compose opening', py, ['tools/kit/compose.py', 'opening']);
  }
  // Naming one place of the opening recompiles the opening and the district too: compose folds it in.
  const compile = (only && want.some((s) => OPENING_PARTS.includes(s))
    ? [...new Set([...want, 'district', 'opening'])] : want).filter((s) => scenes.includes(s));
  for (const s of compile) {
    const room = existsSync(join(ROOMS, `${s}.room.json`)) ? ['--room'] : [];
    // compile.py exits 1 when its validators report problems, but still writes the scene; carry on and list them.
    run(`compile ${s}`, py, ['tools/kit/compile.py', s, ...room], ROOT, true);
  }
  // Scenes with a committed stone layout but no kit JSON (yard, start, battery): compile.py lays their stones; the kit
  // JSON it also writes isn't committed for them, so it goes again.
  const layoutOnly = readdirSync(LAYOUTS)
    .filter((f) => f.endsWith('-stones.json')).map((f) => f.slice(0, -'-stones.json'.length))
    .filter((s) => !scenes.includes(s) && existsSync(join(ROOT, 'tools/kit/scenes', `${s}.scene.json`)))
    .filter((s) => !only || only.includes(s) || only.some((o) => OPENING_PARTS.includes(o)) && OPENING_PARTS.includes(s));
  for (const s of layoutOnly) {
    run(`lay ${s}`, py, ['tools/kit/compile.py', s], ROOT, true);
    if (!dry) rmSync(join(WORLD, `kit-${s}.json`), { force: true });
  }
  run('rooms.gen.ts', 'npm', ['run', 'content:build'], join(ROOT, 'game'));
}
run('decisions index', process.execPath, ['tools/docs-check/decisions.mjs'], ROOT, true);
if (dry) process.exit(0);
if (failed.length) { console.error(`regen: done, but these reported problems: ${failed.join(', ')}`); process.exit(1); }
console.log('regen: done. `git status` shows what changed; commit it with the merge.');
