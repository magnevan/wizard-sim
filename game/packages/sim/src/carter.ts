/**
 * Bo the carter on the lamps' land (lamps.ts): stuck on the road at dusk with one lamp on his cart. Shades keep out of its light, as they
 * do of the town's (trip.ts). Once he has told them so he goes on as long as somebody on their feet walks in that light with him. The smoke
 * deer run at the lamp, one at a time: a wall ends their run, and so does whoever stands in the way, for a price. One that gets there takes a
 * part of the flame, and the light draws in. With the flame gone he stops and the shades come in, until Fire lights it again.
 * His talk is a crowd's (bystanders.ts `calm-bo`, `calm-bo-there`); his road is carter-road.ts. why: design/2026-12-29-the-lamps
 */
import type { Kept } from './deeds';
import { ARCH } from './archetypes';
import { crowdBody, crowdDone } from './bystanders';
import { BODY, T } from './config';
import { carterPhase, CA as A, CARTER, CARTER_PHASE, CS as S, at, carterLight, carterWalks, st } from './carter-state';
import { isDark } from './day';
import { marker, taleEnded } from './folk';
import { len } from './geom';
import { clearWay } from './nav';
import { nightPhase } from './night-camp';
import { DEER, ROAD_DEER, DEER_COUNT, type RoadDeerNow } from './road-deer';
import { spawnEnemy } from './spawn';
import { runsOver } from './stag';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { alive, KIND, MAX_BODIES, MAX_SEATS, TEAM, type World } from './world';
import { clipRay } from './walls';

const P = CARTER_PHASE;
/** The deer that is after his lamp, as one more of those beside the roads. */
export function carterDeer(w: World): RoadDeerNow | undefined {
  const s = w.carter && carterWalks(w) ? st(w) : undefined, a = w.carter?.at;
  return s && s[S.does] ? { n: DEER_COUNT + (s[S.runs] % DEER.each), x: a![A.dx], y: a![A.dy], face: a![A.dface], does: ROAD_DEER.charges, t: s[S.t], watched: false, smoke: true } : undefined;
}

const standing = (w: World, s: number): boolean => !!w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && alive(w, s) && !w.bodies.downed[s];
const near = (w: World, x: number, y: number, up = false): number => { let d = Infinity; for (let s = 0; s < MAX_SEATS; s++) if (up ? standing(w, s) : w.seats.active[s]) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y)); return d; };
const friends = (w: World): number => { let n = -1; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(0, n); };

/** Everything of him as it was before he stood there. */
function anew(w: World, phase: number): void {
  const b = w.bodies, s = st(w), a = at(w), from = marker(w, 'bo-way-0')!, to = marker(w, 'bo-way-1')!;
  for (const q of [S.lamp, S.src]) { const i = s[q] - 1; if (i >= 0 && b.arch[i] === (q === S.lamp ? ARCH.lamp : ARCH.herd)) b.kind[i] = KIND.none; }
  s.fill(0); s[S.phase] = phase; s[S.flame] = CARTER.flame;
  a[A.x] = from.x; a[A.y] = from.y; a[A.face] = atan2Turns(to.y - from.y, to.x - from.x);
}
/** The shades and the deer let go: the light has won, or nobody is left to be after. */
function letGo(w: World): void {
  const b = w.bodies, { x, y } = { x: at(w)[A.x], y: at(w)[A.y] };
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.shade && !w.trip!.stop[i] && len(b.x[i] - x, b.y[i] - y) < CARTER.lost) b.hp[i] = 0;
}
/** The body that Fire finds: it goes where the cart goes, and is never hurt. */
function tickLamp(w: World): void {
  const b = w.bodies, s = st(w), a = at(w);
  let i = s[S.lamp] - 1;
  if (i < 0 || b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.lamp) { i = spawnEnemy(w, ARCH.lamp, a[A.x], a[A.y]); s[S.lamp] = i + 1; if (i < 0) return; }
  if (b.lastHit[i] > 0 || b.burn[i] > 0) s[S.cool] = T(CARTER.cools);
  if (s[S.cool]) { s[S.cool]--; s[S.fire]++; } else if (s[S.fire]) s[S.fire]--;
  if (s[S.fire] >= T(CARTER.catches)) { s[S.flame] = CARTER.flame; s[S.fire] = s[S.cool] = 0; }
  b.lastHit[i] = 0; b.burn[i] = 0; b.burnPool[i] = 0; b.hp[i] = b.maxHp[i]; b.x[i] = a[A.x]; b.y[i] = a[A.y];
}
/** One deer at a time, out of the dark and straight at the lamp. */
function tickDeer(w: World): void {
  const b = w.bodies, s = st(w), a = at(w), end = (): void => { s[S.does] = 0; s[S.t] = 0; s[S.runs]++; const i = s[S.src] - 1; if (i >= 0 && b.arch[i] === ARCH.herd) b.kind[i] = KIND.none; s[S.src] = 0; };
  s[S.t]++;
  if (!s[S.does]) {
    if (!s[S.flame] || s[S.t] < T(CARTER.every / (1 + CARTER.sooner * friends(w)))) return;
    // (from either side of the road and before him, never from behind, where nobody looks; another way each time)
    for (let q = 0; q < 6; q++) {
      const turn = a[A.face] + [0.13, -0.17, 0.21, -0.1, 0.25, -0.24][(s[S.runs] + q) % 6], x = a[A.x] + cosTurns(turn) * CARTER.starts, y = a[A.y] + sinTurns(turn) * CARTER.starts;
      if (!clearWay(w, x, y, a[A.x], a[A.y])) continue;
      const i = spawnEnemy(w, ARCH.herd, x, y); if (i < 0) return;
      b.kind[i] = KIND.ally; s[S.src] = i + 1; s[S.does] = 1; s[S.t] = 0; a[A.dx] = x; a[A.dy] = y; a[A.dface] = (turn + 0.5 + 1) % 1;
      return;
    }
    return;
  }
  const x = a[A.dx], y = a[A.dy], dx = a[A.x] - x, dy = a[A.y] - y, d = len(dx, dy) || 1, ux = dx / d, uy = dy / d, step = (CARTER.speed * BODY.pace) / 60;
  a[A.dface] = atan2Turns(uy, ux);
  if (clipRay(w, x, y, ux, uy, 2 + step, TEAM.enemies, true)[1] >= 0 || !s[S.flame]) { end(); return; }
  if (runsOver(w, s[S.src] - 1, x, y, ux, uy, step, 0, DEER.hurts, DEER.throws)) { end(); return; }
  a[A.dx] = x + ux * step; a[A.dy] = y + uy * step;
  if (d - step < CARTER.reach) { s[S.flame]--; s[S.fire] = 0; end(); }
}
/** Shades come out of the dark round him, a few at a time: what they do then is trip.ts's. */
function tickShades(w: World): void {
  const b = w.bodies, s = st(w), a = at(w);
  if (++s[S.shade] < T(CARTER.comes)) return;
  s[S.shade] = 0;
  let n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.shade && !w.trip!.stop[i] && alive(w, i)) { if (near(w, b.x[i], b.y[i]) > CARTER.lost) b.hp[i] = 0; else n++; }
  if (n >= CARTER.shades + CARTER.more * friends(w)) return;
  for (let q = 0; q < 8; q++) {
    const turn = (s[S.leg] * 0.37 + n * 0.29 + q * 0.125 + w.clock[0] * 0.0007) % 1, x = a[A.x] + cosTurns(turn) * CARTER.out, y = a[A.y] + sinTurns(turn) * CARTER.out;
    if (near(w, x, y) < 9 || !clearWay(w, x, y, a[A.x], a[A.y])) continue;
    spawnEnemy(w, ARCH.shade, x, y, { face: (turn + 0.5) % 1 });
    return;
  }
}
/** Nobody stands in the cart. */
function shoves(w: World): void {
  const b = w.bodies, a = at(w), by = CARTER.shoves / 60;
  for (let s = 0; s < MAX_SEATS; s++) {
    const dx = b.x[s] - a[A.x], dy = b.y[s] - a[A.y], d = len(dx, dy);
    if (!w.seats.active[s] || d >= CARTER.wide + b.r[s]) continue;
    const ux = d > 1e-6 ? dx / d : 0, uy = d > 1e-6 ? dy / d : 1, x = b.x[s] + ux * by, y = b.y[s] + uy * by;
    if (clearWay(w, b.x[s], b.y[s], x, y)) { b.x[s] = x; b.y[s] = y; }
  }
}

/** For a save: whether he has come where he was going, and has left again. One on his way is back where he began. */
export const carterKept = (w: World): Kept => ({ there: +(carterPhase(w) === P.there), left: +(carterPhase(w) === P.gone) });
export function carterHad(w: World, had: (name: string) => number): void {
  if (!marker(w, 'bo') || (!had('there') && !had('left'))) return;
  anew(w, had('there') ? P.there : P.gone);
  if (!had('there')) return;
  let k = 1;
  while (marker(w, `bo-way-${k + 1}`)) k++;
  const from = marker(w, `bo-way-${k - 1}`)!, to = marker(w, `bo-way-${k}`)!, a = at(w);
  a[A.x] = to.x; a[A.y] = to.y; a[A.face] = atan2Turns(to.y - from.y, to.x - from.x);
}

export function tickCarter(w: World): void {
  const s = st(w), a = at(w), b = w.bodies, ph = s[S.phase];
  if (ph === P.gone || !marker(w, 'bo')) return;
  if (ph === P.there) { if (near(w, a[A.x], a[A.y]) > CARTER.lost) { anew(w, P.gone); return; } shoves(w); return; }
  const bo = crowdBody(w, 'calm-bo');
  if (bo < 0) { if (ph) { letGo(w); anew(w, P.none); } return; }
  if (ph === P.none) anew(w, P.waits);
  shoves(w);
  if (s[S.phase] === P.waits) { if (crowdDone(w, 'calm-bo') && isDark(w) && nightPhase(w) === 0 && near(w, a[A.x], a[A.y], true) < CARTER.light) s[S.phase] = P.walks; return; }
  // (everybody has gone on without him, or slept till morning: he is where he was, and somebody may ask him again)
  if (near(w, a[A.x], a[A.y]) > CARTER.lost || taleEnded(w) || !isDark(w)) { letGo(w); b.kind[bo] = KIND.none; anew(w, taleEnded(w) ? P.gone : P.none); return; }
  if (nightPhase(w) !== 0) { s[S.goes] = 0; return; } // (they have made camp: he waits for them)
  tickLamp(w); tickDeer(w); tickShades(w);
  // to the shafts, and on
  const hx = a[A.x] + cosTurns(a[A.face]) * CARTER.pulls, hy = a[A.y] + sinTurns(a[A.face]) * CARTER.pulls, d = len(hx - b.x[bo], hy - b.y[bo]), step = (CARTER.pace * BODY.pace) / 60;
  const light = carterLight(w), goes = !!light && near(w, a[A.x], a[A.y], true) < light.r + CARTER.with, to = marker(w, `bo-way-${s[S.leg] + 1}`);
  s[S.goes] = +goes;
  if (!to) { letGo(w); b.kind[bo] = KIND.none; const { x, y } = { x: a[A.x], y: a[A.y] }, face = a[A.face]; anew(w, P.there); a[A.x] = x; a[A.y] = y; a[A.face] = face; return; }
  if (!goes) return;
  if (d > CARTER.ready) { const by = Math.min(step * 1.3, d); b.face[bo] = atan2Turns(hy - b.y[bo], hx - b.x[bo]); b.x[bo] += ((hx - b.x[bo]) / d) * by; b.y[bo] += ((hy - b.y[bo]) / d) * by; return; }
  const dx = to.x - a[A.x], dy = to.y - a[A.y], l = len(dx, dy);
  if (l < 0.4) { s[S.leg]++; return; }
  const way = atan2Turns(dy, dx) - a[A.face], turn = way - Math.round(way);
  a[A.face] = (a[A.face] + Math.max(-0.0025, Math.min(0.0025, turn)) + 1) % 1;
  a[A.x] += (dx / l) * step; a[A.y] += (dy / l) * step;
  b.x[bo] = a[A.x] + cosTurns(a[A.face]) * CARTER.pulls; b.y[bo] = a[A.y] + sinTurns(a[A.face]) * CARTER.pulls; b.face[bo] = a[A.face];
}
