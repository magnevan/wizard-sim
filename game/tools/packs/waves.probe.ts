/**
 * The same enemies all at once and in three waves, met with different plans: SHARD=k/n, npx vitest run --config vitest.probe.config.ts
 * tools/packs/waves.probe.ts. Rows go to shots/tmp/plans-<k>.jsonl, in the form plans.py reads.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ARCH, loadRoom } from '../../packages/sim/src';
import { PILOTS, fight, type Ground, type Later, type Who } from './bench';
const A = ARCH, of = (...q: [Who, number][]): Who[] => q.flatMap(([a, n]) => Array<Who>(n).fill(a)), [k, n] = (process.env.SHARD ?? '0/1').split('/').map(Number), N = Number(process.env.N ?? 16);
const PLANS = (process.env.WAYS ?? 'person,saver,lingerer,snipe,dive,kite').split(',') as (keyof typeof PILOTS)[], ONLY = new RegExp(process.env.ONLY ?? '.');
const small = of([A.swarmer, 6]), mixed = of([A.caster, 2], [A.swarmer, 4]), big = of([A.brute, 1], [A.caster, 2]), bones = of([A.skeleton, 6]);
const SETS: [string, Who[][]][] = [['goblins, archers, then a brute', [small, mixed, big]], ['a brute, archers, then goblins', [big, mixed, small]], ['skeletons twice, then the knight', [bones, bones, of([A.deadKnight, 1], [A.caster, 2])]]];
/** From one side or, for every other wave, the other; those who fight from behind 3 u further off. The third wave comes in 6 u beside where the first did. */
const from = (side: 1 | -1, up = 0): Ground['spots'] => (i, m, back, rnd) => { const r = Math.floor(i / 4), wide = Math.min(4, m - r * 4); return [side * (11 + r * 1.3 + (back ? 3 : 0) + (rnd() - 0.5) * 0.5), ((i % 4) - (wide - 1) / 2) * 1.3 + up + (rnd() - 0.5) * 0.5]; };
const WHEN: Record<string, (wave: number) => Pick<Later, 'at' | 'left'>> = { 'all at once': () => ({ at: 0 }), 'every 8 s': (q) => ({ at: q * 8 }), 'every 16 s': (q) => ({ at: q * 16 }), 'at two left': () => ({ left: 2 }), 'when all are beaten': () => ({}) };
it('waves', async () => {
  await loadRoom('foes'); const out = `shots/tmp/plans-${k}.jsonl`; writeFileSync(out, '');
  let i = 0;
  for (const [name, [first, ...rest]] of SETS.filter((q) => ONLY.test(q[0]))) for (const [where, when] of Object.entries(WHEN)) for (const way of PLANS) if (i++ % n === k) {
    const ground: Ground = { spots: from(1), later: rest.map((who, q) => ({ who, spots: q % 2 ? from(1, 6) : from(-1), ...when(q + 1) })) };
    appendFileSync(out, `${JSON.stringify({ name, where, way, fights: Array.from({ length: N }, (_, q) => { const f = fight(first, PILOTS[way], 11 + q * 7, 150, [], ground); return { lost: +f.lost.toFixed(3), healed: +f.healed.toFixed(3), fell: f.fell, won: f.won, secs: +f.secs.toFixed(1), runes: f.runes }; }) })}\n`);
  }
}, 900_000);
