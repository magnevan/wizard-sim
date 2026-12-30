/** Fits the bench's wizard to a person: six packs that Magne fought on the roads (replayed from his reports), with what each cost him, against pilots of several paces (PILOT=person PACES=90 for the nearest to him). Rows go to shots/tmp/human-<k>.jsonl. */
import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { loadRoom } from '../../packages/sim/src';
import { PILOTS, many } from './bench';
import { REAL } from './real';
const [k, n] = (process.env.SHARD ?? '0/1').split('/').map(Number);
it('human', async () => {
  await loadRoom('foes'); const out = `shots/tmp/human-${k}.jsonl`; writeFileSync(out, '');
  let i = 0;
  for (const [name, pack] of REAL) for (const pace of (process.env.PACES ?? '8,60,120,180').split(',').map(Number)) for (const mix of [1, 2, 3]) if (i++ % n === k)
    appendFileSync(out, `${JSON.stringify({ name, pace, mix, ...many(pack, { ...PILOTS[(process.env.PILOT ?? 'human') as 'human'], pace, mix }, Number(process.env.N ?? 4), 75) })}\n`);
}, 900_000);
