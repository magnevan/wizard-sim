/**
 * The same enemies standing differently: PART=sides (one side, two, all round; open ground and a way 6 u wide), spread (archers close
 * together or apart), count (more and more goblins) or film (six of these fights for the storyboard). WAYS=person for other pilots in `sides`. SHARD=k/n, npx vitest run --config vitest.probe.config.ts tools/packs/places.probe.ts.
 * Rows go to shots/tmp/places-<PART>-<k>.jsonl; places.py prints them.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ARCH, loadRoom, type World } from '../../packages/sim/src';
import { Camera } from '../fights/film';
import { PILOTS, fight, many, type Ground, type Who } from './bench';
const A = ARCH, of = (...q: [Who, number][]): Who[] => q.flatMap(([a, n]) => Array<Who>(n).fill(a)), [k, n] = (process.env.SHARD ?? '0/1').split('/').map(Number), N = Number(process.env.N ?? 10), PART = process.env.PART ?? 'sides';
type Way = keyof typeof PILOTS;
/** In rows across the way to them, the first row `far` off. `wide` of them to a row, `gap` apart. */
const rows = (i: number, of: number, far: number, wide: number, gap: number, rnd: () => number) => { const r = Math.floor(i / wide), m = Math.min(wide, of - r * wide); return [far + r * gap + (rnd() - 0.5) * 0.5, ((i % wide) - (m - 1) / 2) * gap + (rnd() - 0.5) * 0.5] as const; };
const FAR = 10, HALF = 3;
const SIDES: Record<string, Ground['spots']> = {
  one: (i, m, _b, rnd) => rows(i, m, FAR, 4, 1.3, rnd),
  two: (i, m, _b, rnd) => { const [x, y] = rows(i >> 1, i % 2 ? m >> 1 : (m + 1) >> 1, FAR, 4, 1.3, rnd); return i % 2 ? [-x, y] : [x, y]; },
  round: (i, m, _b, rnd) => { const a = ((i + (rnd() - 0.5) * 0.4) / m) * 2 * Math.PI; return [Math.cos(a) * FAR, Math.sin(a) * FAR]; },
};
// from edge to edge of the room: a shorter one lets the wizard slip out at an end and come round
const WAY: Ground['walls'] = [-HALF, HALF].flatMap((y) => Array.from({ length: 16 }, (_, j) => [-32 + j * 4, y, -28 + j * 4, y] as const));
// each kind is listed in pairs, so two sides get the same
const PACKS: [string, Who[]][] = [
  ['8 goblins', of([A.swarmer, 8])], ['16 goblins', of([A.swarmer, 16])],
  ['4 archers', of([A.caster, 4])],
  ['4 archers, 6 goblins', of([A.caster, 4], [A.swarmer, 6])],
  ['2 shields, 2 archers, 4 goblins', of([A.shieldbearer, 2], [A.caster, 2], [A.swarmer, 4])],
  ['2 brutes, 4 goblins', of([A.brute, 2], [A.swarmer, 4])],
  ['4 grabbers, 4 goblins', of([A.grabber, 4], [A.swarmer, 4])],
];
it('places', async () => {
  await loadRoom('foes'); const out = `shots/tmp/places-${PART}-${k}.jsonl`; writeFileSync(out, '');
  let i = 0;
  // one fight of each, filmed for the storyboard (tools/fights/board.mjs): the one that cost nearest to the mean of N
  const film = (name: string, pack: Who[], way: Way, ground: Ground) => { const all = Array.from({ length: N }, (_, q) => fight(pack, PILOTS[way], 11 + q * 7, 75, [], ground).lost), mean = all.reduce((a, q) => a + q, 0) / N, best = all.indexOf(all.reduce((a, q) => (Math.abs(q - mean) < Math.abs(a - mean) ? q : a))); let cam!: Camera, at!: World; fight(pack, PILOTS[way], 11 + best * 7, 75, [], ground, (w) => (at = w, cam = new Camera(w, undefined, true))); writeFileSync(`shots/tmp/film-${name}.json`, JSON.stringify(cam.ground(at))); };
  const row = (what: object, pack: Who[], way: Way, ground: Ground) => { if (i++ % n === k) appendFileSync(out, `${JSON.stringify({ ...what, way, ...many(pack, PILOTS[way], N, way === 'circles' ? 25 : 75, [], ground) })}\n`); };
  if (PART === 'sides') for (const [name, pack] of PACKS) for (const side of ['one', 'two', 'round']) for (const narrow of (side === 'round' ? [false] : [false, true]).filter((q) => !process.env.NARROW || q)) for (const way of (process.env.WAYS?.split(',') ?? (narrow ? ['bursts', 'holds', 'pushes'] : ['bursts', 'holds', 'circles'])) as Way[])
    row({ name, side, narrow }, pack, way, { spots: SIDES[side], walls: narrow ? WAY : undefined });
  if (PART === 'film') {
    const mix = of([A.caster, 4], [A.swarmer, 6]), arc = (gap: number): Ground => ({ spots: (j, m, _b, rnd) => { const a = ((j - (m - 1) / 2) * gap) / 11; return [Math.cos(a) * 11 + (rnd() - 0.5) * 0.4, Math.sin(a) * 11 + (rnd() - 0.5) * 0.4]; } });
    const todo: [string, Who[], Way, Ground][] = [['one-side', mix, 'bursts', { spots: SIDES.one, walls: WAY }], ['two-sides', mix, 'bursts', { spots: SIDES.two, walls: WAY }], ['together', of([A.caster, 4]), 'bursts', arc(1)], ['spread', of([A.caster, 4]), 'bursts', arc(4.5)], ['goblins-8', of([A.swarmer, 8]), 'bursts', { spots: SIDES.two }], ['goblins-32', of([A.swarmer, 32]), 'bursts', { spots: SIDES.two }]];
    todo.forEach((q, j) => { if (j % n === k) film(...q); });
  }
  if (PART === 'spread') for (const m of [4, 6]) for (const goblins of [0, 4]) for (const gap of [1, 2, 3, 4.5, 6, 9]) for (const way of ['snipes', 'bursts'] as const)
    row({ name: `${m} archers, ${goblins} goblins`, gap }, of([A.caster, m], [A.swarmer, goblins]), way, { spots: (j, _m, back, rnd) => { if (!back) return rows(j - m, goblins, 7, 4, 1.3, rnd); const a = ((j - (m - 1) / 2) * gap) / 11; return [Math.cos(a) * 11 + (rnd() - 0.5) * 0.4, Math.sin(a) * 11 + (rnd() - 0.5) * 0.4]; } });
  if (PART === 'count') for (const m of [2, 4, 6, 8, 12, 16, 20, 24, 32]) for (const side of ['one', 'two', 'round']) for (const archers of [0, 2]) for (const way of ['bursts'] as const)
    row({ name: `${m} goblins${archers ? ', 2 archers' : ''}`, m, archers, side }, of([A.swarmer, m], [A.caster, archers]), way, { spots: (j, all, back, rnd) => (back ? [FAR + 2, (j % 2 ? 1 : -1) * 4] : SIDES[side](j, all - archers, back, rnd)) });
}, 900_000);
