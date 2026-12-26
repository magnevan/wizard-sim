// Plants faults of known kinds in moves that are fine, and expects the measurements to find each: node --test tools/motion-check/faults.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { aboutModel, openChecker } from './check.mjs';

const MODEL = (s) => fileURLToPath(new URL(`../../game/content/assets/models/${s}.glb`, import.meta.url));
/** what each planted fault must be flagged as */
const NAMED = { flat: 'flat', slip: 'grip', slow: 'slow', snap: 'snap', seam: 'seam', slide: 'slide', sink: 'sink', float: 'float' };
const MOVES = [
  ['dead-knight', 'attack0', ['flat', 'slip', 'slow', 'snap', 'sink', 'slide']],
  ['guard', 'attack0', ['flat', 'slip', 'slow', 'snap', 'sink', 'slide']],
  ['skeleton', 'attack0', ['slip', 'snap', 'sink', 'slide']],
  ['dead-knight', 'walk', ['seam', 'float']],
  ['goblin-firepot', 'walk', ['seam', 'float']],
];
let checker;
before(async () => { checker = await openChecker(); });
after(async () => { await checker.close(); });

const flags = async (slug, clip, fault) => {
  const about = { ...aboutModel(slug)[clip] };
  if (fault === 'slow') about.hit *= 2.2; // the fault stretches the clip by as much
  const r = await checker.look(MODEL(slug), { clips: [clip], pictures: false, about: { [clip]: about }, fault: fault && { kind: fault, at: aboutModel(slug)[clip]?.hit ?? 0.5 } });
  return r.moves[0].flags.map((f) => f.id);
};
for (const [slug, clip, faults] of MOVES) {
  test(`${slug} / ${clip} as it is: nothing flagged`, async () => assert.deepEqual(await flags(slug, clip, null), []));
  for (const f of faults) test(`${slug} / ${clip} made ${f}`, async () => assert.ok((await flags(slug, clip, f)).includes(NAMED[f])));
}
