/** One process's share of the circle test (circle.mjs starts them): a line of JSON for each fight, way of moving and seed. */
import { firstFoe, KIND, MAX_SEATS, NO_INPUT, challengeNow, createWorld, loadRoom, step } from '../../packages/sim/src';
import * as config from '../../packages/sim/src/config';
import { plainInput } from '../../packages/client/src/match-log';
import { ARCHETYPES } from '../../packages/sim/src/archetypes';
import { clearWay } from '../../packages/sim/src/nav';
import { writeFileSync } from 'node:fs';
import { taper } from './tape';
import { watcher } from './watch';

const o = JSON.parse(process.argv[2]) as { fights: string[]; n: number; secs: number; /** Somebody falls every so many s, whoever it is, so that the next wave comes. */ falls: number; rules: Record<string, number>; shard: number; of: number; /** A folder: each run is kept there as a recording, of a runner with 1000 health who can fall. */ tape: string; rounds: number[] | null; /** It also goes round whoever stands in its way. */ dodge: boolean };
for (const [path, v] of Object.entries(o.rules)) { const at = path.split('.'), last = at.pop()!, t = at.reduce((q, k) => (q as Record<string, unknown>)?.[k], config as unknown) as Record<string, number> | undefined; if (typeof t?.[last] !== 'number') throw new Error(`no number ${path} in config.ts`); t[last] = v; }
await loadRoom('challenge');
/** How far from the middle of the enemies it runs, u; 0: it stands still. */
const ROUNDS = o.rounds ?? [0, 5, 8, 11, 14];
/** Turns off its way that it tries, nearest first, rad. */
const TURNS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map((q) => q * Math.PI / 8);
let k = 0;
for (let s = 0; s < o.n; s++) for (const id of o.fights) for (const round of ROUNDS) if (k++ % o.of === o.shard) {
  const seed = 11 + s * 7, side = s % 2 ? 1 : -1, w = createWorld(seed, 1, { room: 'challenge', checkpoint: id }), b = w.bodies;
  b.x[0] += ((seed * 7) % 5) * 0.4 - 0.8; b.y[0] += ((seed * 3) % 5) * 0.3 - 0.6;
  if (o.tape) b.hp[0] = b.maxHp[0] = 1000;
  const tape = o.tape ? taper(w, id) : null, seen = watcher(w); let on = 0, one = 0, looks = 0, near = 0, before = 0, bunched = 0, alive = 0, idle = 0, small = 0, held = 0, px = 0, py = 0;
  for (let t = 0; t < 120 * 60 && on < o.secs * 60 && !challengeNow(w)!.over; t++) {
    const foes: number[] = []; let cx = 0, cy = 0;
    for (let q = firstFoe(w); q < b.kind.length; q++) if (b.kind[q] === KIND.enemy && b.hp[q] > 0) { foes.push(q); cx += b.x[q]; cy += b.y[q]; }
    let input = NO_INPUT;
    if (foes.length && (round || !challengeNow(w)!.secs)) {
      const dx = b.x[0] - cx / foes.length, dy = b.y[0] - cy / foes.length, d = Math.hypot(dx, dy) || 1, go = challengeNow(w)!.secs > 0, out = go ? Math.max(-1, Math.min(1, (round - d) / 2)) : -1, turn = go ? side * Math.sqrt(1 - out * out * 0.8) : 0, x = (dx / d) * out - (dy / d) * turn, y = (dy / d) * out + (dx / d) * turn, l = Math.hypot(x, y) || 1;
      // (round what is in the way, by the smallest turn that has 3 u free: one who ran on against a rock would measure the rock)
      const shut = (a: number): boolean => { const ux = (x * Math.cos(a) - y * Math.sin(a)) / l, uy = (x * Math.sin(a) + y * Math.cos(a)) / l; return foes.some((q) => { const ex = b.x[q] - b.x[0], ey = b.y[q] - b.y[0], on = ex * ux + ey * uy; return on > 0.3 && on < 3.5 && Math.abs(ex * uy - ey * ux) < 1; }); };
      const free = TURNS.find((a) => !(o.dodge && go && shut(a)) && clearWay(w, b.x[0], b.y[0], b.x[0] + 3 * (x * Math.cos(a) - y * Math.sin(a)) / l, b.y[0] + 3 * (x * Math.sin(a) + y * Math.cos(a)) / l)) ?? 0, c = Math.cos(free) / l * 127, n = Math.sin(free) / l * 127;
      input = { ...NO_INPUT, moveX: Math.round(x * c - y * n), moveY: Math.round(x * n + y * c) }; input.aimX = input.moveX * 2; input.aimY = input.moveY * 2;
    }
    const all = [plainInput(input), ...Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT)]; tape?.put(all);
    step(w, all); seen.tick(input);
    if (challengeNow(w)!.secs > 0) on++;
    if (on > 1 && Math.hypot(b.x[0] - px, b.y[0] - py) < 5.5 / 120) held++;
    px = b.x[0]; py = b.y[0];
    if (on && on % 15 === 0) {
      for (const q of foes) if (ARCHETYPES[b.arch[q]].fans) { small++; if (Math.hypot(b.vx[q], b.vy[q]) < 1 && Math.hypot(b.x[q] - b.x[0], b.y[q] - b.y[0]) > 3) idle++; } // who stands about?
      // who runs on ahead of it, its own way, and how many would one blast of 3.5 u catch?
      const v = Math.hypot(b.vx[0], b.vy[0]); let most = 0;
      for (const q of foes) {
        const dx = b.x[q] - b.x[0], dy = b.y[q] - b.y[0], d = Math.hypot(dx, dy), run = Math.hypot(b.vx[q], b.vy[q]);
        most = Math.max(most, foes.filter((p) => Math.hypot(b.x[p] - b.x[q], b.y[p] - b.y[q]) < 3.5).length);
        if (v < 3 || d > 14) continue;
        near++; if (run > 3 && dx * b.vx[0] + dy * b.vy[0] > 0.5 * d * v && b.vx[q] * b.vx[0] + b.vy[q] * b.vy[0] > 0.7 * run * v) before++;
      }
      bunched += most; alive += foes.length;
    }
    if (on && on % 30 === 0 && foes.length > 3) { // do all the threats come from one side?
      const a = foes.filter((q) => Math.hypot(b.x[q] - b.x[0], b.y[q] - b.y[0]) < 18).map((q) => Math.atan2(b.y[q] - b.y[0], b.x[q] - b.x[0])).sort((p, q) => p - q);
      if (a.length > 3) { looks++; if (Math.max(...a.map((v, q) => (q + 1 < a.length ? a[q + 1] : a[0] + 2 * Math.PI) - v)) > 4 * Math.PI / 3) one++; }
    }
    if (on && foes.length > 1 && on % Math.round(o.falls * 60) === 0) b.hp[foes[(on * 7 + seed) % foes.length]] = 0;
    if (!tape) b.hp[0] = b.maxHp[0]; // it can't fall
  }
  if (tape) writeFileSync(`${o.tape}/${id}-${seed}-${round}.json`, JSON.stringify({ v: 1, legs: [await tape.leg()], who: 'circle', began: 0 }));
  const e = seen.end(); console.log(JSON.stringify({ id, round, seed, lost: e.lost, per10: +(e.lost / Math.max(1, e.secs) * 10).toFixed(3), secs: e.secs, falls: e.falls, near: e.near, oneSide: looks ? +(one / looks).toFixed(2) : null, idle: small ? idle / small : null, held: on ? held / on : null, ahead: near ? before / near : null, blast: alive ? bunched / alive : null, speed: e.speed, by: e.by }));
}
