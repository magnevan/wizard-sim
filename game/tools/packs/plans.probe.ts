/**
 * The same pack met with different plans, to see whether the best one depends on the fight: SHARD=k/n, npx vitest run --config vitest.probe.config.ts
 * tools/packs/plans.probe.ts. Every plan meets the same N starts. Rows go to shots/tmp/plans-<k>.jsonl; plans.py reads them.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ARCH, EL, loadRoom } from '../../packages/sim/src';
import { PILOTS, fight, type Ground, type Who } from './bench';
const A = ARCH, of = (...q: [Who, number][]): Who[] => q.flatMap(([a, n]) => Array<Who>(n).fill(a)), [k, n] = (process.env.SHARD ?? '0/1').split('/').map(Number), N = Number(process.env.N ?? 24);
const PLANS = (process.env.WAYS ?? 'stand,person,kite,snipe,dive,breakout').split(',') as (keyof typeof PILOTS)[], ONLY = new RegExp(process.env.ONLY ?? '.');
const mends: Who = [A.shaman, EL.life];
const PACKS: [string, Who[]][] = [
  ['12 goblins', of([A.swarmer, 12])],
  ['4 archers, 6 goblins', of([A.caster, 4], [A.swarmer, 6])],
  ['2 shields, 2 archers, 4 goblins', of([A.shieldbearer, 2], [A.caster, 2], [A.swarmer, 4])],
  ['4 archers, 2 grabbers, 2 goblins', of([A.caster, 4], [A.grabber, 2], [A.swarmer, 2])],
  ['2 brutes, 4 goblins', of([A.brute, 2], [A.swarmer, 4])],
  ['brute, 2 menders, 2 goblins', of([A.brute, 1], [mends, 2], [A.swarmer, 2])],
  ['drummer, brute, 6 goblins', of([A.drummer, 1], [A.brute, 1], [A.swarmer, 6])],
  ['knight, 6 skeletons', of([A.deadKnight, 1], [A.skeleton, 6])],
];
const row = (i: number, m: number, far: number, rnd: () => number) => { const r = Math.floor(i / 4), wide = Math.min(4, m - r * 4); return [far + r * 1.3 + (rnd() - 0.5) * 0.5, ((i % 4) - (wide - 1) / 2) * 1.3 + (rnd() - 0.5) * 0.5] as const; };
const WALLS: Ground['walls'] = [-3, 3].flatMap((y) => Array.from({ length: 16 }, (_, j) => [-32 + j * 4, y, -28 + j * 4, y] as const));
/** Those who fight from behind stand 3 u behind the rest. */
const one: Ground['spots'] = (i, m, back, rnd) => { const [x, y] = row(i, m, 9, rnd); return [back ? x + 3 : x, y]; };
const two: Ground['spots'] = (i, m, back, rnd) => { const [x, y] = row(i >> 1, i % 2 ? m >> 1 : (m + 1) >> 1, 9, rnd), z = back ? x + 3 : x; return i % 2 ? [-z, y] : [z, y]; };
const GROUNDS: Record<string, Ground> = { open: { spots: one }, 'two sides': { spots: two }, 'corridor, both ends': { spots: two, walls: WALLS } };
it('plans', async () => {
  await loadRoom('foes'); const out = `shots/tmp/plans-${k}.jsonl`; writeFileSync(out, '');
  let i = 0;
  for (const [name, pack] of PACKS.filter((q) => ONLY.test(q[0]))) for (const [where, ground] of Object.entries(GROUNDS)) for (const way of PLANS) if (i++ % n === k)
    appendFileSync(out, `${JSON.stringify({ name, where, way, fights: Array.from({ length: N }, (_, q) => { const f = fight(pack, PILOTS[way], 11 + q * 7, 75, [], ground); return { lost: +f.lost.toFixed(3), healed: +f.healed.toFixed(3), fell: f.fell, won: f.won, secs: +f.secs.toFixed(1), runes: f.runes }; }) })}\n`);
}, 900_000);
