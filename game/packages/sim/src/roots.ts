/**
 * The rootwalker: a knot of roots that got up, slow and steady. It drives a root into the ground, which comes up where you stood
 * (a brute's slam, smaller and from further off: enemies.ts). It leans towards Life: whoever last cast Life within its reach is
 * the one it goes for, wherever everybody else stands, and it stops to turn round to them first (LEANS.turns), so that you see it.
 *
 * One that was given pods (EnemyOpts.pods, givePods) drops them where it falls. A pod lies there, and gets up as a small walker
 * unless somebody hits it in time. The small ones drop none. Water on a pod makes it sprout twice as fast; the chill of a cold place slows it, and a blow of Cold breaks it like any other.
 *
 * What an encounter wants of them besides uses the mode's own hooks: `holdAt` has one run to a spot and tear at what is there,
 * whoever stands about, and `fetch` says whose body a pod and what comes out of it are.
 *
 * On the walker: grabHp holds the pods it will drop, the seat it leans to and the tick it turned to them (podsOf, lean). On a pod:
 * aiT is how far along it is, in ticks, and lockX, lockY where it fell from. why: design/2026-12-29-rootwalkers-lean-to-life
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { T } from './config';
import { EL, N_EL } from './elements';
import { clearLine } from './effects';
import { angleDiff, len } from './geom';
import { chillSlowOf } from './hit';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { AI, EV, KIND, MAX_SEATS, PHASE, QUEUE_MAX, alive, type World } from './world';

export const LEANS = {
  /** u from which it feels Life, and how much further off it still follows whoever cast it. */
  feels: 26, follows: 1.5,
  /** s it stands and turns before it sets off for somebody new, and how fast it comes round, turns a second. */
  turns: 0.7, rate: 0.9,
} as const;
export const PODS = {
  /** How many one drops, how far from where it fell they come to rest, u, and s until one that nobody hits gets up. */
  each: 3, falls: [1.1, 1.9] as readonly [number, number], sprouts: 6,
  /** s before that it begins to stir. */
  stirs: 1.8,
  /** How much faster it goes while it is wet. */
  watered: 2,
} as const;

/** Is seat s casting Life, mending somebody with a link, or healing with a weapon in its hands? */
function castsLife(w: World, s: number): boolean {
  const st = w.seats, b = w.bodies;
  if (!st.active[s] || b.kind[s] !== KIND.wizard || b.downed[s]) return false;
  if (st.linkTo[s] >= 0 || (st.specT[s] > 0 && st.weaponEls[s * N_EL + EL.life - 1] > 0)) return true;
  const ph = st.phase[s];
  if (ph !== PHASE.windup && ph !== PHASE.charge && ph !== PHASE.channel) return false;
  for (let k = 0; k < st.castLen[s]; k++) if (st.castQueue[s * QUEUE_MAX + k] === EL.life) return true;
  return false;
}

/** grabHp: up to 7 pods, then the seat plus one in eights, then the tick in 64s. */
const SEATS = 8, TICKS = 64;
const podsOf = (w: World, i: number): number => w.bodies.grabHp[i] % SEATS;
function lean(w: World, i: number, seat: number, tick: number): void { w.bodies.grabHp[i] = podsOf(w, i) + (seat + 1) * SEATS + (seat < 0 ? 0 : tick * TICKS); }
/** Whom walker i leans to (a seat), or -1. */
export const leansTo = (w: World, i: number): number => (ARCHETYPES[w.bodies.arch[i]].leans && w.bodies.kind[i] === KIND.enemy ? (Math.floor(w.bodies.grabHp[i] / SEATS) % 8) - 1 : -1);
/** Whom walker i goes for: the one it leans to, once it is done with a blow it was at, and from then on it turns to them (LEANS.turns). -1: the nearest, as anybody. */
export function drawnTo(w: World, i: number): number {
  const b = w.bodies, s = leansTo(w, i), had = b.target[i];
  if (s < 0 || had === s) return s;
  if (b.ai[i] === AI.cooldown && had >= 0) return had;
  lean(w, i, s, w.clock[0]);
  return s;
}
/** Ticks since it turned to them. */
export const leansFor = (w: World, i: number): number => w.clock[0] - Math.floor(w.bodies.grabHp[i] / TICKS);
/** Is walker i standing there, turning to somebody new? */
export const turning = (w: World, i: number): boolean => leansTo(w, i) >= 0 && leansFor(w, i) < T(LEANS.turns);
/** How fast it turns meanwhile: it doesn't come round at once, as others do. */
export const turnRate = LEANS.rate;

/** Every tick, before the enemies move: whoever casts Life now draws the walkers that feel it. While several do, each walker keeps to the one it had. */
export function planRoots(w: World): void {
  const b = w.bodies;
  let mask = 0;
  for (let s = 0; s < MAX_SEATS; s++) if (castsLife(w, s)) mask |= 1 << s;
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    if (b.kind[i] !== KIND.enemy || !ARCHETYPES[b.arch[i]].leans || b.hp[i] <= 0) continue;
    let had = leansTo(w, i);
    if (had >= 0 && (!alive(w, had) || b.downed[had] || len(b.x[had] - b.x[i], b.y[had] - b.y[i]) > LEANS.feels * LEANS.follows)) { lean(w, i, -1, 0); had = -1; }
    if (!mask || (had >= 0 && mask & (1 << had))) continue;
    let best = -1, bd: number = LEANS.feels;
    for (let s = 0; s < MAX_SEATS; s++) {
      if (!(mask & (1 << s))) continue;
      const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
      if (d < bd) { bd = d; best = s; }
    }
    if (best < 0) continue;
    // (one that was after them anyway needs no turning round)
    const facing = Math.abs(angleDiff(atan2Turns(b.y[best] - b.y[i], b.x[best] - b.x[i]), b.face[i])) < 0.06;
    lean(w, i, best, Math.max(0, w.clock[0] - (facing && b.target[i] === best ? T(LEANS.turns) : 0)));
    w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.leans, who: i, src: best, x: b.x[i], y: b.y[i] });
  }
}

/** Walker i will drop so many pods when it falls. */
export function givePods(w: World, i: number, n: number = PODS.each): void {
  if (i >= 0 && w.bodies.arch[i] === ARCH.rootwalker) w.bodies.grabHp[i] += Math.min(SEATS - 1, n) - podsOf(w, i);
}

/** Walker i has fallen: the pods it had roll out round it, never through a wall. */
export function dropPods(w: World, i: number): void {
  const n = podsOf(w, i), b = w.bodies, x = b.x[i], y = b.y[i], turn = i * 0.382 + w.clock[0] * 0.013, r = b.r[i];
  for (let k = 0; k < n; k++) {
    const a = turn + k / n, far = PODS.falls[0] + (PODS.falls[1] - PODS.falls[0]) * ((k * 0.618 + turn) % 1), px = x + cosTurns(a) * far, py = y + sinTurns(a) * far, ok = clearLine(w, x, y, px, py, b.team[i]);
    const j = comes(w, i, ARCH.pod, ok ? px : x + cosTurns(a) * r * 0.5, ok ? py : y + sinTurns(a) * r * 0.5);
    if (j < 0) return;
    b.lockX[j] = x; b.lockY[j] = y; b.face[j] = a - Math.floor(a);
  }
}

/** One more of `arch` in the fight that body `by` is, or was, in. */
const comes = (w: World, by: number, arch: number, x: number, y: number): number => w.mode.enemies?.fetch?.(w, by, arch, x, y) ?? spawnEnemy(w, arch, x, y);

/** How far along pod i is, 0 to 1: at 1 it gets up. */
export const podRipe = (w: World, i: number): number => Math.min(1, w.bodies.aiT[i] / T(PODS.sprouts));

/** A pod's tick: it lies there until its time is up, then it is a small walker. */
export function tickPod(w: World, i: number): void {
  const b = w.bodies, c = w.clock[0];
  b.vx[i] = b.vy[i] = 0;
  if (b.frozen[i]) return;
  const pace = 1 - chillSlowOf(b.chill[i]);
  if (Math.floor(c * pace) === Math.floor((c - 1) * pace)) return;
  b.aiT[i] += b.wet[i] ? PODS.watered : 1;
  b.ai[i] = b.aiT[i] >= T(PODS.sprouts - PODS.stirs) ? AI.windup : AI.approach;
  if (b.aiT[i] < T(PODS.sprouts)) return;
  const j = comes(w, i, ARCH.rootling, b.x[i], b.y[i]);
  b.kind[i] = KIND.none;
  if (j >= 0) { b.face[j] = b.face[i]; w.events.push({ tick: c, kind: 'note', ev: EV.sprouts, who: j, x: b.x[j], y: b.y[j] }); }
}
