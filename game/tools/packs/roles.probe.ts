/** What each role adds to four goblins (PART=add), whom it pays to go for (order), and how two roles work together (pairs; WAY=human or circles, print with pairs.py): SHARD=k/n PART=add npx vitest run --config vitest.probe.config.ts tools/packs/roles.probe.ts. Rows go to shots/tmp/packs-<part><way>-<k>.jsonl. */
import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ARCH, EL, loadRoom } from '../../packages/sim/src';
import { PILOTS, many, type Pilot, type Who } from './bench';
const A = ARCH, g = A.swarmer, [k, n] = (process.env.SHARD ?? '0/1').split('/').map(Number), PART = process.env.PART ?? 'add', N = Number(process.env.N ?? 6);
const ROLES: Record<string, Who> = {
  goblin: g, grabber: A.grabber, archer: A.caster, shield: A.shieldbearer, wheel: A.wheeler, brute: A.brute, rider: A.carrier, pots: A.firepot, drummer: A.drummer, ballista: A.boltcart, bees: A.beekeeper,
  'shaman fire': [A.shaman, EL.fire], 'shaman cold': [A.shaman, EL.cold], 'shaman life': [A.shaman, EL.life], 'shaman shield': [A.shaman, EL.shield],
};
const arch = (q: Who) => (typeof q === 'number' ? q : q[0]);
type Job = [name: string, pilot: string, pack: Who[], p: Pilot, cap: number];
const jobs: Job[] = [];
const base = [g, g, g, g], ways = (['circles', 'front', 'back', 'leaves'] as const);
if (PART === 'add') for (const [r, q] of [['none', null], ...Object.entries(ROLES), ['2 goblins', [g, g]], ['4 goblins', [g, g, g, g]]] as [string, any][]) for (const wy of ways)
  jobs.push([r, wy, q === null ? base : r.includes('goblins') ? [...base, ...q] : [...base, q], PILOTS[wy], 45]);
if (PART === 'order') for (const [r, q] of Object.entries(ROLES)) if (r !== 'goblin') for (const o of ['first', 'last'] as const)
  jobs.push([r, o, [...base, g, g, q], { ...PILOTS.front, [o]: arch(q) }, 60]);
if (PART === 'pairs') {
  const rs = Object.entries(ROLES).slice(1).filter(([r]) => r !== 'shaman cold' && r !== 'shaman shield'), six = [...base, g, g], wy = (process.env.WAY ?? 'human') as 'human' | 'circles', cap = wy === 'human' ? 60 : 20;
  jobs.push(['none', wy, six, PILOTS[wy], cap]);
  for (let a = 0; a < rs.length; a++) { jobs.push([rs[a][0], wy, [...six, rs[a][1]], PILOTS[wy], cap]); for (let b = a; b < rs.length; b++) jobs.push([`${rs[a][0]} + ${rs[b][0]}`, wy, [...six, rs[a][1], rs[b][1]], PILOTS[wy], cap]); }
}
it('roles', async () => {
  await loadRoom('foes');
  const out = `shots/tmp/packs-${PART}${process.env.WAY ?? ''}-${k}.jsonl`; writeFileSync(out, '');
  for (const [i, [name, way, pack, p, cap]] of jobs.entries()) if (i % n === k) appendFileSync(out, `${JSON.stringify({ name, way, ...many(pack, p, N, cap) })}\n`);
}, 900_000);
