/** One process's share of the bench (run.mjs starts them): a line of JSON for each fight. */
import { KIND, MAX_SEATS, NO_INPUT, challengeNow, createWorld, findTunable, loadRoom, step } from '../../packages/sim/src';
import { MADE } from '../../packages/sim/src/made';
import { CHALLENGES, PLACES, type Challenge } from '../../packages/sim/src/challenges';
import * as config from '../../packages/sim/src/config';
import { ARCHETYPES } from '../../packages/sim/src/archetypes';
import { trialNamed } from '../../packages/client/src/trial-rules';
import { plainInput } from '../../packages/client/src/match-log';
import { writeFileSync } from 'node:fs';
import { Camera, rockOf } from '../fights/film';
import { measure } from '../fights/measure';
import { Mind, SKILLS } from '../wizard/mind';
import { LAYOUTS } from '../../packages/sim/src/challenges/layouts';
import { fightsOf } from './companies';

const o = JSON.parse(process.argv[2]) as { layouts: string[]; companies: string[]; ways: string[]; skill: keyof typeof SKILLS; n: number; from: number; rules: Record<string, number>; trial?: string; shard: number; of: number; film?: string };
for (const [path, v] of Object.entries(o.rules)) { const at = path.split('.'), last = at.pop()!, t = at.reduce((q, k) => (q as Record<string, unknown>)?.[k], { ...config, ARCHETYPES: Object.fromEntries(ARCHETYPES.map((a) => [a.id, a])) } as unknown) as Record<string, number> | undefined; if (typeof t?.[last] !== 'number') throw new Error(`no number ${path} in config.ts`); t[last] = v; }
if (o.trial) { const t = trialNamed(o.trial); if (!t) throw new Error(`no trial ${o.trial} in trial-rules.ts`); for (const [id, v] of Object.entries(t.set)) findTunable(id)!.set(v); }
const first = CHALLENGES.length, fights = fightsOf(o.layouts, o.companies);
(CHALLENGES as Challenge[]).push(...fights);
if (CHALLENGES.length > MADE) throw new Error(`${CHALLENGES.length - first} fights are too many at once: play fewer layouts or companies`);
await loadRoom('challenge');
let i = 0;
for (let k = 0; k < o.n; k++) for (const f of fights) for (const way of o.ways) if (i++ % o.of === o.shard) {
  const seed = 11 + (o.from + k) * 7, w = createWorld(seed, 1, { room: 'challenge', checkpoint: f.id }), b = w.bodies, [px, py] = PLACES[f.place], layout = LAYOUTS[f.id.split(':')[0]];
  b.x[0] += ((seed * 7) % 5) * 0.4 - 0.8; b.y[0] += ((seed * 3) % 5) * 0.3 - 0.6;
  // (the one who holds is pulled back to a spot, and the one who blocks to the middle of the wall's opening, as strongly as by a stone it was told to charge: mind.ts)
  const hold = way === 'blocks' ? [0, -4] : layout.hold!, ground = way === 'holds' || way === 'blocks' ? { waits: () => false, toward: () => undefined, middle: () => [px + hold[0], py + hold[1]] as const, r: way === 'blocks' ? 1 : 2 } : undefined;
  const mind = new Mind(w, SKILLS[o.skill], seed, 0, undefined, undefined, ground), cam = new Camera(w);
  let inside = 0, on = 0;
  for (let t = 0; t < 150 * 60 && !challengeNow(w)!.over; t++) {
    const input = plainInput(mind.next());
    step(w, [input, ...Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT)]); cam.tick(w, [input.aimX, input.aimY]);
    on++; if (Math.hypot(b.x[0] - px - hold[0], b.y[0] - py - hold[1]) < 4) inside++;
  }
  const over = challengeNow(w)!.over ?? 'unfinished', film = { ...cam.ground(w, rockOf(w)), began: 0, id: f.id, who: way, name: f.name, over }, m = measure(film);
  let up = 0; for (let q = MAX_SEATS; q < b.kind.length; q++) if (b.kind[q] === KIND.enemy && b.hp[q] > 0) up++;
  if (o.film) writeFileSync(`${o.film}/${f.id.replace(':', '-')}-${way}-${seed}.json`, JSON.stringify(film));
  console.log(JSON.stringify({ layout: f.id.split(':')[0], company: f.id.split(':')[1], way, seed, over, secs: m.secs, lost: m.lost, by: m.by, felled: m.felled, swept: m.swept, stuck: m.stuck, level: m.level, up, held: inside / on, casts: film.casts.length, used: mind.used }));
}
