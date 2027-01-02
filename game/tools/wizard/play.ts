/** One process's share of the fights (run.mjs starts them): node <bundle> '{"fights":[...],"skills":[...],"n":4,"shard":0,"of":4}'. A line of JSON for each fight. */
import { firstFoe, EL, NO_INPUT, MAX_SEATS, KIND, challengeNow, createWorld, loadRoom, overrides, step } from '../../packages/sim/src';
import { CHALLENGE_MODE } from '../../packages/sim/src/challenge';
import { CHALLENGES } from '../../packages/sim/src/challenges';
import { checkpointOf, fightFlaws, readMade } from '../../packages/sim/src/made';
import { playBy, trialNamed } from '../../packages/client/src/trial-rules';
import * as config from '../../packages/sim/src/config';
import { ARCHETYPES } from '../../packages/sim/src/archetypes';
import { TWIST } from '../../packages/sim/src/twists';
import { STRAW, strawNow } from '../../packages/sim/src/straw';
import { RIVAL } from '../../packages/sim/src/rival-tiers';
import { PILOTS, fight, newMem, pilot, type Pilot } from '../packs/bench';
import { REAL } from '../packs/real';
import { Mind, skillOf, type Learned, type Skill } from './mind';
import { writeFileSync } from 'node:fs';
import { Camera, rockOf } from '../fights/film';
import { plainInput } from '../../packages/client/src/match-log';
import { taper } from './tape';
import { watcher, type Seen } from './watch';
import { ARM_ELS, OFF_HAND, sayGear } from '../../packages/sim/src/gear';

/** --gear spear,sword,bulwark: what each has in hand, on the back and in the off hand, said as the fight begins (a trial with FRONT.gear 3). */
const ARMS_BY = ['sword', 'maul', 'spear', 'bow', 'whip'];
const o = JSON.parse(process.argv[2]) as { gear?: string; fights: string[]; skills: string[]; n: number; /** How many times each player plays each fight, keeping what it has found out. */ again?: number; /** When to give a fight up as unfinished. */ secs?: number; rules?: Record<string, number>; shard: number; of: number; set?: Partial<Skill>; packs?: boolean; /** A folder to write each fight's film to (tools/fights/film.ts). */ film?: string; /** A folder to write each fight's recording to, as a match log's leg: replayLeg (packages/client/src/match-replay.ts) plays it again on the same build. */ tape?: string; /** Fights in no list, as JSON, in place of `fights`. */ made?: string[]; /** How many wizards fight together; a made fight's own number if left out. */ players?: number; /** The trial whose rules they go by. */ trial?: string };
if (o.trial) { const t = trialNamed(o.trial); if (!t) throw new Error(`no trial ${o.trial}`); playBy(t); }
// other rules for this run: any number of config.ts, TWIST or STRAW by its path, how many runes of each element the wizard has, how tough everybody is
const { runes, tough, ...numbers } = o.rules ?? {};
for (const [path, v] of Object.entries(numbers)) { const at = path.split('.'), last = at.pop()!, t = at.reduce((q, k) => (q as Record<string, unknown>)?.[k], { ...config, TWIST, STRAW, RIVAL, ARCHETYPES: Object.fromEntries(ARCHETYPES.map((a) => [a.id, a])) } as unknown) as Record<string, number> | undefined; if (!at.length || typeof t?.[last] !== 'number') throw new Error(`no number ${path} in one of config.ts's tables, TWIST, STRAW or RIVAL`); const was = JSON.stringify(overrides()), old = t[last]; t[last] = v; if (o.tape && v !== old && JSON.stringify(overrides()) === was) throw new Error(`a recording keeps only numbers that Tune has (F2): not ${path}`); }
if (tough) for (const f of CHALLENGES) (f as { tough?: number }).tough = (f.tough ?? 1) * tough;
if (runes) { const was = CHALLENGE_MODE.runeMax!; (CHALLENGE_MODE as { runeMax: typeof was }).runeMax = (w, i, id) => (id !== EL.sigil && id !== EL.shield && was(w, i, id)! > 0 ? runes : was(w, i, id)); }
await loadRoom('challenge');
/** Where each made fight's room begins. */
const at = new Map<string, string>();
/** How many wizards it is made for. */
const made = new Map<string, number>();
if (o.made) {
  const bare = createWorld(1, 1, { room: 'challenge' });
  o.fights = o.made.map((text) => {
    const f = readMade(text), flaws = typeof f === 'string' ? [f] : fightFlaws(f, bare);
    if (typeof f === 'string' || flaws.length) { if (!o.shard) console.log(`Not a fight yet:\n${flaws.map((q) => `- ${q}`).join('\n')}`); process.exit(0); }
    at.set(f.id, checkpointOf(f)); made.set(f.id, f.players ?? 1);
    return f.id;
  });
}
/** What each did, as one: health lost by each, falls of them all, and the rest of it the mean. */
function together(all: Seen[]): Seen {
  const mean = (of: (q: Seen) => number): number => +(all.reduce((n, q) => n + of(q), 0) / all.length).toFixed(3), by: Seen['by'] = {};
  for (const q of all) for (const [k, n] of Object.entries(q.by)) by[k] = +((by[k] ?? 0) + n / all.length).toFixed(3);
  return all.length === 1 ? all[0] : { ...all[0], by, lost: mean((q) => q.lost), falls: all.reduce((n, q) => n + q.falls, 0), still: mean((q) => q.still), casting: mean((q) => q.casting), close: mean((q) => q.close), near: mean((q) => q.near), speed: mean((q) => q.speed), turns: mean((q) => q.turns), aim: mean((q) => q.aim) };
}
let i = 0;
// the packs one player met on the roads, for a check on fights no skill was fitted to
if (o.packs) {
  await loadRoom('foes');
  for (let k = 0; k < o.n; k++) for (const [id, pack, , lost] of REAL) for (const who of o.skills) if (i++ % o.of === o.shard) {
    const seed = 11 + k * 7, at = performance.now(), f = skillOf(who) ? fight(pack, PILOTS.person, seed, 120, [], undefined, undefined, (w, fresh) => new Mind(w, { ...skillOf(who)!, ...o.set }, seed, 0, fresh)) : fight(pack, PILOTS[who as keyof typeof PILOTS], seed, 120);
    console.log(JSON.stringify({ id, who, seed, over: f.won ? 'won' : f.fell ? 'lost' : undefined, secs: f.secs, lost: f.lost, falls: +f.fell, by: f.by, person: lost, took: +((performance.now() - at) / 1000).toFixed(1), casts: [] }));
  }
  process.exit(0);
}
for (let k = 0; k < o.n; k++) for (const id of o.fights) for (const who of o.skills) if (i++ % o.of === o.shard) { const learned: Learned = { who: 11 + k * 7, tried: new Map() }; for (let go = 0; go < (o.again ?? 1); go++) {
  const seed = 11 + k * 7 + go * 1009, P = o.players ?? made.get(id) ?? 1, w = createWorld(seed, P, { room: 'challenge', checkpoint: at.get(id) ?? id }), b = w.bodies, seen = Array.from({ length: P }, (_, s) => watcher(w, s)), from = performance.now();
  // (a step off the mark: from the very same spot every seed gives nearly the same fight)
  b.x[0] += ((seed * 7) % 5) * 0.4 - 0.8; b.y[0] += ((seed * 3) % 5) * 0.3 - 0.6;
  // (with a friend each thinks as if the friend stood still, and nobody gets the other up: they do worse together than people)
  const fresh = P > 1 ? () => createWorld(1, P, { room: 'challenge', checkpoint: at.get(id) ?? id }) : undefined, p = PILOTS[who as keyof typeof PILOTS] as Pilot;
  const hands = Array.from({ length: P }, (_, s) => { const mem = newMem((seed + s) % 2 ? 1 : -1, s); mem.warded = true; return { mem, mind: skillOf(who) ? new Mind(w, { ...skillOf(who)!, ...o.set }, seed + s * 13, s, fresh, s ? { who: seed + s * 13, tried: new Map() } : learned) : null }; }), { mind } = hands[0];
  const cam = o.film ? new Camera(w) : null, tape = o.tape ? taper(w, at.get(id) ?? id, 'challenge', P) : null; let began = 0;
  for (let t = 0; t < (o.secs ?? 180) * 60 && !challengeNow(w)!.over; t++) {
    const f: number[] = []; for (let q = firstFoe(w); q < b.kind.length; q++) if (b.kind[q] === KIND.enemy && b.hp[q] > 0) f.push(q);
    // (as a player's page and a recording have it: no -0, which the sim's sums would keep)
    const all = Array.from({ length: MAX_SEATS }, (_, s) => { const h = hands[s]; if (!h) return NO_INPUT; if (P > 1 && b.downed[s]) return { ...NO_INPUT, aimX: 32 }; return plainInput(h.mind ? h.mind.next() : f.length && !b.downed[s] ? pilot(w, p, f, h.mem) : NO_INPUT); });
    if (o.gear && !t) { const [a, c, off] = o.gear.split(','), [press0, n, aimX] = sayGear({ arm: ARM_ELS[ARMS_BY.indexOf(a)], other: ARM_ELS[ARMS_BY.indexOf(c)], off: OFF_HAND[(off ?? 'none') as keyof typeof OFF_HAND] }); for (let s = 0; s < P; s++) all[s] = { ...NO_INPUT, press0, press1: n + 1, aimX }; }
    const input = all[0]; tape?.put(all); step(w, all); seen.forEach((q, s) => q.tick(all[s])); cam?.tick(w, [input.aimX, input.aimY]); if (!challengeNow(w)!.secs) began = t / 60;
  }
  if (tape) writeFileSync(`${o.tape}/${id}-${who}-${seed}.json`, JSON.stringify({ v: 1, legs: [await tape.leg()], who, began: Math.round(began * 60) }));
  if (cam) writeFileSync(`${o.film}/${id}-${who}-${seed}.json`, JSON.stringify({ ...cam.ground(w, rockOf(w)), began, id, who, name: challengeNow(w)!.fight.name, over: challengeNow(w)!.over ?? 'unfinished' }));
  console.log(JSON.stringify({ id, who, seed, go, ...(P > 1 ? { players: P } : {}), ...together(seen.map((q) => q.end())), ...(w.straw ? { straw: strawNow(w)!.left } : {}), used: mind?.used, took: +((performance.now() - from) / 1000).toFixed(1), thought: mind?.ticks }));
} }
