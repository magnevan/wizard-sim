/** One process's share of the fights (run.mjs starts them): node <bundle> '{"fights":[...],"skills":[...],"n":4,"shard":0,"of":4}'. A line of JSON for each fight. */
import { EL, NO_INPUT, MAX_SEATS, KIND, challengeNow, createWorld, loadRoom, overrides, step } from '../../packages/sim/src';
import { CHALLENGE_MODE } from '../../packages/sim/src/challenge';
import { CHALLENGES } from '../../packages/sim/src/challenges';
import { checkpointOf, fightFlaws, readMade } from '../../packages/sim/src/made';
import { playBy, trialNamed } from '../../packages/client/src/trial-rules';
import * as config from '../../packages/sim/src/config';
import { ARCHETYPES } from '../../packages/sim/src/archetypes';
import { TWIST } from '../../packages/sim/src/twists';
import { PILOTS, fight, newMem, pilot, type Pilot } from '../packs/bench';
import { REAL } from '../packs/real';
import { Mind, skillOf, type Learned, type Skill } from './mind';
import { writeFileSync } from 'node:fs';
import { Camera, rockOf } from '../fights/film';
import { plainInput } from '../../packages/client/src/match-log';
import { taper } from './tape';
import { watcher } from './watch';

const o = JSON.parse(process.argv[2]) as { fights: string[]; skills: string[]; n: number; /** How many times each player plays each fight, keeping what it has found out. */ again?: number; /** When to give a fight up as unfinished. */ secs?: number; rules?: Record<string, number>; shard: number; of: number; set?: Partial<Skill>; packs?: boolean; /** A folder to write each fight's film to (tools/fights/film.ts). */ film?: string; /** A folder to write each fight's recording to, as a match log's leg: replayLeg (packages/client/src/match-replay.ts) plays it again on the same build. */ tape?: string; /** Fights in no list, as JSON, in place of `fights`. */ made?: string[]; /** The trial whose rules they go by. */ trial?: string };
if (o.trial) { const t = trialNamed(o.trial); if (!t) throw new Error(`no trial ${o.trial}`); playBy(t); }
// other rules for this run: any number of config.ts or TWIST by its path, how many runes of each element the wizard has, how tough everybody is
const { runes, tough, ...numbers } = o.rules ?? {};
for (const [path, v] of Object.entries(numbers)) { const at = path.split('.'), last = at.pop()!, t = at.reduce((q, k) => (q as Record<string, unknown>)?.[k], { ...config, TWIST, ARCHETYPES: Object.fromEntries(ARCHETYPES.map((a) => [a.id, a])) } as unknown) as Record<string, number> | undefined; if (!at.length || typeof t?.[last] !== 'number') throw new Error(`no number ${path} in one of config.ts's tables, or TWIST`); const was = JSON.stringify(overrides()), old = t[last]; t[last] = v; if (o.tape && v !== old && JSON.stringify(overrides()) === was) throw new Error(`a recording keeps only numbers that Tune has (F2): not ${path}`); }
if (tough) for (const f of CHALLENGES) (f as { tough?: number }).tough = (f.tough ?? 1) * tough;
if (runes) { const was = CHALLENGE_MODE.runeMax!; (CHALLENGE_MODE as { runeMax: typeof was }).runeMax = (w, i, id) => (id !== EL.sigil && id !== EL.shield && was(w, i, id)! > 0 ? runes : was(w, i, id)); }
await loadRoom('challenge');
/** Where each made fight's room begins. */
const at = new Map<string, string>();
if (o.made) {
  const bare = createWorld(1, 1, { room: 'challenge' });
  o.fights = o.made.map((text) => {
    const f = readMade(text), flaws = typeof f === 'string' ? [f] : fightFlaws(f, bare);
    if (typeof f === 'string' || flaws.length) { if (!o.shard) console.log(`Not a fight yet:\n${flaws.map((q) => `- ${q}`).join('\n')}`); process.exit(0); }
    at.set(f.id, checkpointOf(f));
    return f.id;
  });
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
  const seed = 11 + k * 7 + go * 1009, w = createWorld(seed, 1, { room: 'challenge', checkpoint: at.get(id) ?? id }), b = w.bodies, seen = watcher(w), from = performance.now();
  // (a step off the mark: from the very same spot every seed gives nearly the same fight)
  b.x[0] += ((seed * 7) % 5) * 0.4 - 0.8; b.y[0] += ((seed * 3) % 5) * 0.3 - 0.6;
  const mind = skillOf(who) ? new Mind(w, { ...skillOf(who)!, ...o.set }, seed, 0, undefined, learned) : null, mem = newMem(seed % 2 ? 1 : -1), p = PILOTS[who as keyof typeof PILOTS] as Pilot; mem.warded = true;
  const cam = o.film ? new Camera(w) : null, tape = o.tape ? taper(w, at.get(id) ?? id) : null; let began = 0;
  for (let t = 0; t < (o.secs ?? 180) * 60 && !challengeNow(w)!.over; t++) {
    let input = NO_INPUT;
    if (mind) input = mind.next(); else { const f: number[] = []; for (let q = MAX_SEATS; q < b.kind.length; q++) if (b.kind[q] === KIND.enemy && b.hp[q] > 0) f.push(q); if (f.length && !b.downed[0]) input = pilot(w, p, f, mem); }
    // (as a player's page and a recording have it: no -0, which the sim's sums would keep)
    input = plainInput(input); const all = [input, ...Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT)]; tape?.put(all); step(w, all); seen.tick(input); cam?.tick(w, [input.aimX, input.aimY]); if (!challengeNow(w)!.secs) began = t / 60;
  }
  if (tape) writeFileSync(`${o.tape}/${id}-${who}-${seed}.json`, JSON.stringify({ v: 1, legs: [await tape.leg()], who, began: Math.round(began * 60) }));
  if (cam) writeFileSync(`${o.film}/${id}-${who}-${seed}.json`, JSON.stringify({ ...cam.ground(w, rockOf(w)), began, id, who, name: challengeNow(w)!.fight.name, over: challengeNow(w)!.over ?? 'unfinished' }));
  console.log(JSON.stringify({ id, who, seed, go, ...seen.end(), used: mind?.used, took: +((performance.now() - from) / 1000).toFixed(1), thought: mind?.ticks }));
} }
