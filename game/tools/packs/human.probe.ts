/** Fits the bench's wizard to a person: six packs that Magne fought on the roads (replayed from his reports), with what each cost him, against pilots of several paces (PILOT=person PACES=90 for the nearest to him). Rows go to shots/tmp/human-<k>.jsonl. */
import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ARCH, loadRoom } from '../../packages/sim/src';
import { PILOTS, many, type Who } from './bench';
const A = ARCH, of = (...q: [number, number][]): Who[] => q.flatMap(([a, n]) => Array<Who>(n).fill(a)), [k, n] = (process.env.SHARD ?? '0/1').split('/').map(Number);
/** The pack, and his seconds, healths lost and runes. */
export const REAL: [string, Who[], number, number, number][] = [
  ['4 archers 2 wheels', of([A.caster, 4], [A.swarmer, 3], [A.wheeler, 2], [A.grabber, 1]), 57, 1.16, 15],
  ['3 grabbers', of([A.swarmer, 2], [A.grabber, 3]), 14, 0, 6],
  ['knight 11 skeletons', of([A.deadKnight, 1], [A.skeleton, 11]), 26, 0.18, 10],
  ['15 skeletons', of([A.skeleton, 15]), 34, 0.39, 12],
  ['3 beekeepers', of([A.beekeeper, 3], [A.swarmer, 3], [A.grabber, 1], [A.caster, 1]), 50, 0.42, 19],
  ['pots grabber shield', of([A.firepot, 2], [A.grabber, 1], [A.shieldbearer, 1]), 38, 0.09, 9],
];
it('human', async () => {
  await loadRoom('foes'); const out = `shots/tmp/human-${k}.jsonl`; writeFileSync(out, '');
  let i = 0;
  for (const [name, pack] of REAL) for (const pace of (process.env.PACES ?? '8,60,120,180').split(',').map(Number)) for (const mix of [1, 2, 3]) if (i++ % n === k)
    appendFileSync(out, `${JSON.stringify({ name, pace, mix, ...many(pack, { ...PILOTS[(process.env.PILOT ?? 'human') as 'human'], pace, mix }, Number(process.env.N ?? 4), 75) })}\n`);
}, 900_000);
