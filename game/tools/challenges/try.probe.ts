/**
 * Plays the fights to rate with scripted wizards that follow different plans, to have something to rest a guess on:
 * FIGHTS=id,id (default: the newest round for one wizard; party.probe.ts plays those for two) WAYS=person,bare N=8 npx vitest run --config vitest.probe.config.ts tools/challenges/try.probe.ts
 * `lost` counts healths, a fall and the health got back after it too. README.md beside this file says how far to trust it.
 */
import { it } from 'vitest';
import { firstFoe, isRival, ARCHETYPES, CHALLENGES, KIND, MAX_SEATS, NO_INPUT, ROUNDS, challengeNow, createWorld, loadRoom, step } from '../../packages/sim/src';
import { PILOTS, newMem, pilot, type Pilot } from '../packs/bench';

const ids = process.env.FIGHTS?.split(',') ?? ROUNDS.find((r) => !r.players)!.fights.map((f) => f.id), N = Number(process.env.N ?? 8), CAP = 120;
/** s a try of this fight may take: one that is held until help comes takes as long as it does. */
const most = (id: string): number => { const f = CHALLENGES.find((q) => q.id === id)!; return f.post ? (f.ready ?? 0) + f.post.help + 10 : CAP; };
const ways = (process.env.WAYS?.split(',') ?? ['person', 'bare', 'snipes', 'holds', 'pushes']) as (keyof typeof PILOTS)[];

function play(id: string, p: Pilot, seed: number) {
  const w = createWorld(seed, 1, { room: 'challenge', checkpoint: id }), b = w.bodies, mem = newMem(seed % 2 ? 1 : -1), by: Record<string, number> = {};
  mem.warded = !!p.wards;
  // (a step off the mark: from the very same spot every seed gives nearly the same fight)
  b.x[0] += ((seed * 7) % 5) * 0.4 - 0.8; b.y[0] += ((seed * 3) % 5) * 0.3 - 0.6;
  let lost = 0, falls = 0, t = 0;
  for (; t < most(id) * 60 && !challengeNow(w)!.over; t++) {
    const foes: number[] = [];
    for (let i = firstFoe(w); i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) foes.push(i);
    const was = Math.max(0, b.hp[0]);
    step(w, [foes.length && !b.downed[0] ? pilot(w, p, foes, mem) : NO_INPUT, ...Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT)]);
    lost += Math.max(0, was - Math.max(0, b.hp[0])) / b.maxHp[0];
    for (const e of w.events) {
      if (e.who === 0 && e.text === 'downed') falls++;
      const from = e.by ?? e.src ?? -1;
      if (e.kind === 'hit' && e.who === 0 && e.amount && (from >= MAX_SEATS || isRival(w, from))) { const k = ARCHETYPES[b.arch[from]].name; by[k] = (by[k] ?? 0) + e.amount / b.maxHp[0]; }
    }
  }
  return { secs: t / 60, over: challengeNow(w)!.over, lost, falls, by };
}

it('try', async () => {
  await loadRoom('challenge');
  for (const id of ids) {
    if (!CHALLENGES.some((f) => f.id === id)) throw new Error(`no fight ${id}`);
    console.log(`\n${id}`);
    for (const way of ways) {
      const all = Array.from({ length: N }, (_, k) => play(id, PILOTS[way], 11 + k * 7)), mean = (g: (q: (typeof all)[0]) => number) => all.reduce((a, q) => a + g(q), 0) / N;
      const by: Record<string, number> = {}; for (const q of all) for (const [k, v] of Object.entries(q.by)) by[k] = (by[k] ?? 0) + v / N;
      console.log(`  ${way.padEnd(8)} won ${all.filter((q) => q.over === 'won').length}/${N}, lost ${all.filter((q) => q.over === 'lost').length}, ${mean((q) => q.secs).toFixed(0)} s, ${mean((q) => q.lost).toFixed(2)} healths, ${mean((q) => q.falls).toFixed(1)} falls  ${Object.entries(by).sort((a, c) => c[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}`);
    }
  }
}, 900_000);
