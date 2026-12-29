/** Whole packs against each other, from in front and with some behind you: SHARD=k/n, npx vitest run --config vitest.probe.config.ts tools/packs/mixes.probe.ts. Rows go to shots/tmp/mixes-<k>.jsonl; mixes.py prints them. WAYS=person,human for other pilots. */
import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ARCH, EL, loadRoom } from '../../packages/sim/src';
import { PILOTS, many, type Who } from './bench';
const A = ARCH, of = (...q: [Who, number][]): Who[] => q.flatMap(([a, n]) => Array<Who>(n).fill(a)), [k, n] = (process.env.SHARD ?? '0/1').split('/').map(Number), N = Number(process.env.N ?? 8);
const ONLY = new RegExp(process.env.ONLY ?? '.'), PACE = Number(process.env.PACE ?? PILOTS.human.pace), MIX = Number(process.env.MIX ?? PILOTS.human.mix);
const mends: Who = [A.shaman, EL.life], burns: Who = [A.shaman, EL.fire];
/** Its name, those in front, those behind. */
const PACKS: [string, Who[], Who[]?][] = [
  ['10 goblins', of([A.swarmer, 10])],
  ['16 goblins', of([A.swarmer, 16])],
  ['today: camp', of([A.swarmer, 3], [A.shieldbearer, 1], [A.grabber, 2], [A.shaman, 1], [A.caster, 1])],
  ['today: overlook', of([A.caster, 2], [A.shieldbearer, 2], [A.grabber, 1])],
  ['today: callers', of([mends, 1], [A.shieldbearer, 2], [A.grabber, 1], [A.swarmer, 1])],
  ['4 archers, 4 goblins', of([A.caster, 4], [A.swarmer, 4])],
  ['4 archers, 2 wheels, 2 goblins', of([A.caster, 4], [A.wheeler, 2], [A.swarmer, 2])],
  ['4 archers, 2 shields, 2 goblins', of([A.caster, 4], [A.shieldbearer, 2], [A.swarmer, 2])],
  ['4 archers, 2 grabbers, 2 goblins', of([A.caster, 4], [A.grabber, 2], [A.swarmer, 2])],
  ['4 archers, 2 goblins | 2 grabbers', of([A.caster, 4], [A.swarmer, 2]), of([A.grabber, 2])],
  ['brute, 6 goblins', of([A.brute, 1], [A.swarmer, 6])],
  ['brute, 2 grabbers, 4 goblins', of([A.brute, 1], [A.grabber, 2], [A.swarmer, 4])],
  ['brute, 4 goblins | 2 grabbers', of([A.brute, 1], [A.swarmer, 4]), of([A.grabber, 2])],
  ['brute, mender, 4 goblins', of([A.brute, 1], [mends, 1], [A.swarmer, 4])],
  ['brute, mender, 2 archers, 2 goblins', of([A.brute, 1], [mends, 1], [A.caster, 2], [A.swarmer, 2])],
  ['brute, drummer, 6 goblins', of([A.brute, 1], [A.drummer, 1], [A.swarmer, 6])],
  ['drummer, 3 grabbers, 4 goblins', of([A.drummer, 1], [A.grabber, 3], [A.swarmer, 4])],
  ['ballista, 2 shields, 4 goblins', of([A.boltcart, 1], [A.shieldbearer, 2], [A.swarmer, 4])],
  ['ballista, 2 goblins | 3 grabbers', of([A.boltcart, 1], [A.swarmer, 2]), of([A.grabber, 3])],
  ['burner, 2 shields, 4 goblins', of([burns, 1], [A.shieldbearer, 2], [A.swarmer, 4])],
  ['2 pots, 2 grabbers, 4 goblins', of([A.firepot, 2], [A.grabber, 2], [A.swarmer, 4])],
  ['3 archers, 2 wheels, 2 grabbers', of([A.caster, 3], [A.wheeler, 2], [A.grabber, 2])],
  ['3 archers, 2 shields, 2 grabbers', of([A.caster, 3], [A.shieldbearer, 2], [A.grabber, 2])],
  ['brute, mender, 2 grabbers, 2 goblins', of([A.brute, 1], [mends, 1], [A.grabber, 2], [A.swarmer, 2])],
  ['brute, 2 archers, 2 grabbers', of([A.brute, 1], [A.caster, 2], [A.grabber, 2])],
  ['rider, mender, 2 grabbers', of([A.carrier, 1], [mends, 1], [A.grabber, 2])],
  ['one of each', of([A.shieldbearer, 1], [A.grabber, 1], [A.caster, 1], [A.firepot, 1], [A.drummer, 1], [mends, 1], [A.swarmer, 2])],
  ['knight, 6 skeletons', of([A.deadKnight, 1], [A.skeleton, 6])],
  ['necromancer, 6 skeletons', of([A.necromancer, 1], [A.skeleton, 6])],
  ['4 rootwalkers', of([A.rootwalker, 4])],
  ['3 boars', of([A.boar, 3])],
  ['big boar, 3 boars', of([A.greatBoar, 1], [A.boar, 3])],
  ['big boar, 2 boars', of([A.greatBoar, 1], [A.boar, 2])],
  ['2 bruisers, 4 cultists', of([A.cultBruiser, 2], [A.cultist, 4])],
  ['2 bruisers, priest, 4 cultists', of([A.cultBruiser, 2], [A.cultPriest, 1], [A.cultist, 4])],
];
it('mixes', async () => {
  await loadRoom('foes'); const out = `shots/tmp/mixes-${k}.jsonl`; writeFileSync(out, '');
  let i = 0;
  for (const [name, pack, behind] of PACKS.filter((q) => ONLY.test(q[0]))) for (const way of (process.env.WAYS ?? 'bursts,human,back,circles').split(',') as (keyof typeof PILOTS)[]) if (i++ % n === k)
    appendFileSync(out, `${JSON.stringify({ name, way, ...many(pack, way === 'back' ? { ...PILOTS.human, pace: PACE, mix: MIX, aim: 'back' } : way === 'human' ? { ...PILOTS.human, pace: PACE, mix: MIX } : PILOTS[way], N, way === 'circles' ? 25 : 75, behind) })}\n`);
}, 900_000);
