// usage: node scripts/kit-lod.mjs [name ...] [--dry] [--error 0.01] [--floor 0.06] [--out dir] [--force]
// Thins the kit models' meshes for the game camera: each game/content/generated/meshy/kit/<name>.glb (every one by
// default) is simplified with meshoptimizer until the surface has moved by --error of the model's size (default 1%:
// under a pixel at the game's view distance) or it is down to --floor of its triangles, and written back in place
// (or to --out, to compare first). Textures and materials are untouched. A model already thinned (its asset.extras
// says from how many triangles) is skipped; --force thins it again from what it is now, so for a fresh start run
// tools/kit/slim.py on it first (the full-size originals are in meshy/kit-full/). --dry only prints the counts.
// Run it after slim.py for a new or refitted model. why: docs/decisions/code/2026-12-10-courtyard-frame-time.md
import { readdirSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const GAME = resolve(fileURLToPath(new URL('..', import.meta.url)));
const KIT = join(GAME, 'content/generated/meshy/kit');
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf('--' + n); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = (n, d) => { const i = args.indexOf('--' + n); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const dry = flag('dry'), force = flag('force'), error = Number(opt('error', '0.01')), floor = Number(opt('floor', '0.06')), out = opt('out', '');
const names = args.length ? args : readdirSync(KIT).filter((f) => f.endsWith('.glb')).map((f) => basename(f, '.glb'));

const tris = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);

await MeshoptSimplifier.ready;
const io = new NodeIO();
let before = 0, after = 0;
for (const name of names) {
  const file = join(KIT, `${name}.glb`);
  const doc = await io.read(file);
  const extras = doc.getRoot().getAsset().extras ?? {};
  const n0 = tris(doc);
  if (extras.lodFrom && !force) { console.log(`${name}: already thinned (${extras.lodFrom} -> ${n0})`); before += n0; after += n0; continue; }
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: floor, error }));
  const n1 = tris(doc);
  before += n0; after += n1;
  doc.getRoot().getAsset().extras = { ...extras, lodFrom: extras.lodFrom ?? n0 };
  let kb = '';
  if (!dry) {
    const to = join(out || KIT, `${name}.glb`);
    await io.write(to, doc);
    kb = `, ${Math.round(statSync(file).size / 1024)} -> ${Math.round(statSync(to).size / 1024)} kB`;
  }
  console.log(`${name}: ${n0} -> ${n1} triangles (${Math.round((100 * n1) / n0)}%)${kb}`);
}
console.log(`${names.length} models: ${before} -> ${after} triangles`);
