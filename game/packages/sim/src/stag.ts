/**
 * The white stag at the old stones, the last fight of the lamps' story. It runs with its herd round whoever stands between the stones,
 * all of them smoke, and one after another they turn in, paw the ground and run straight through. Nothing hurts smoke. But the stag that
 * runs into a stone lies there for a moment with the smoke knocked off it, and then it can be hurt. Only it has no antlers: the party
 * has those (carry.ts THING.antlers), and it goes for whoever carries them.
 *
 * Three rounds, a third of its health each: the herd; then the wolves, whom the light of the lamps round the stones keeps out, and the
 * stag puts one out as it runs by; then it breaks the stones it hits, all but two. A wall somebody raised stops it too, for half as long,
 * but not a second one soon after. With nobody near, the round starts over. Beaten, it kneels until the antlers are put back.
 *
 * Where: marker `stag` is the middle, `stone-<n>` the stones (the first two are the ones that never break), `glow-<n>` the lamps, `wolf-<n>` where wolves come from.
 * The animals are no bodies: they are in w.stag, and only the stag that lies there is one (ARCH.stag), and one more that nothing
 * touches (ARCH.herd) is who their blows come from. why: design/2026-12-29-the-stag-hits-the-stone, code/2026-12-29-a-herd-that-is-no-body
 */
import type { Kept } from './deeds';
import { ARCH } from './archetypes';
import { THING, carriedBy, moveThing } from './carry';
import { canAct } from './cast';
import { WALL } from './compile';
import { BODY, T } from './config';
import { EL, N_EL } from './elements';
import { strike } from './enemies';
import { angleDiff, len } from './geom';
import { BTN, type PlayerInput } from './input';
import type { Mode, Rest } from './mode';
import { MOMENTS, momentNow } from './moment';
import { markerOf } from './room';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { clipRay, damageWall, segDist } from './walls';
import { workAdd } from './work';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TEAM, TERRAIN, alive, type World } from './world';

export const STAG = {
  /** How many run, the stag with them; u from the middle that they run, and how fast, u/s; and as fast as they come back to their place. */
  herd: 8, ring: 10.5, runs: 9.5, back: 13,
  /** Turns a second that one at rest turns by. */
  looks: 0.2,
  /** u they keep from a wizard they run past. */
  berth: 2.7,
  /** u from the middle that a wizard has to come for it to begin, and s until the first of them turns in. */
  begins: 12, first: 3.5,
  /** s from one that turns in to the next, by the round; every how many it is the stag, and s that it waits for a run long enough before another goes. */
  every: [3.2, 3.6, 3.2], turn: 3, waits: 4,
  /** u further from who it means than they are from the middle that the stag is as it turns in: it comes from across the ring, so a stone behind them lies on its way. */
  across: 7,
  /** s it paws the ground, and the share of that it still turns after who it means; how fast it runs, u/s, and u past them. */
  paws: 1.15, tracks: 0.7, speed: 17, past: 7.5,
  /** u from its middle that it hits, what that does, and u/s aside. */
  wide: 0.85, hurts: 16, throws: 9,
  /** u from its middle to its nose, which is what hits; half as wide as a stone's walls. */
  nose: 2.1, stoneR: 0.95,
  /** u it is thrown back off what it hit, and s that takes: out where everybody sees it. */
  bounce: 2.4, bounces: 0.35,
  /** u that the others keep off it as it lies there, and while it kneels: they stop and look on. */
  clear: 7.5,
  /** s it lies there, before a stone and before a wall; s in which it goes through a second wall; × what it does that a wall takes; s it takes to get up. */
  lies: 5.5, liesWall: 2.75, wise: 12, breaks: 6, rises: 1.2,
  /** Its health, and the share of that each friend adds. */
  hp: 780, perFriend: 0.6,
  /** u that nobody may be from the middle for `gone` s for the round to start over; s with everybody down before it does. */
  leaves: 26, gone: 3, again: 2.5,
  /** u from it that the antlers can be put back; off the line from its middle to its nose that nobody stands then, and u a tick they are moved to be so. */
  gives: 4.2, room: 1.15, moves: 0.09,
  /** The lamps: u of light round each, s of Fire until one catches, s that the Fire may be off it, and s from one that goes out to the next, by the round (0: never). */
  light: 8, catches: 1.2, cools: 1, snuffs: [0, 9, 8], snuffReach: 4.2,
  /** Wolves: how many there are at most, and more for each friend, by the round; s between two; u from the middle that they go round, turns a second. */
  wolves: [0, 2, 3], wolvesPer: 2, wolfEvery: 4, prowls: 21.5, rounds: 0.03,
} as const;
/** What the fight is at. `kneels`: beaten, and waits for its antlers. */
export const STAG_PHASE = { quiet: 0, fight: 1, kneels: 2, over: 3 } as const;
/** What one of them is at. `lies` and `rises` are the stag's alone. */
export const DEER_DOES = { runs: 0, paws: 1, charges: 2, lies: 3, rises: 4, kneels: 5 } as const;
/** Their walk through a town's street (stag-walk.ts): not yet, on it one way or the other, or over. */
export const STAG_WALK = { ahead: 0, there: 1, back: 2, been: 3 } as const;
export const MAX_STONES = 12, MAX_GLOWS = 6;

/** state: the fight's own slots, then per lamp whether it is out, its heat and how long the Fire lasts, then per animal D.size. */
const S = { phase: 0, t: 1, round: 2, next: 3, turn: 4, seat: 5, body: 6, herd: 7, broken: 8, last: 9, wall: 10, snuff: 11, wolf: 12, gone: 13, came: 14, fell: 15, walk: 16, dark: 17, heat: 17 + MAX_GLOWS, fire: 17 + MAX_GLOWS * 2, deer: 17 + MAX_GLOWS * 3 } as const;
/** `for`: s it does it for (ticks), `at`: the seat it means, `hit`: seats it has hit on this run, a bit each. */
const D = { does: 0, t: 1, at: 2, hit: 3, size: 4 } as const;
/** at: how far round the ring they are (turns), the share of its health the stag has left, how far they have come along a street (stag-walk.ts); then per animal x, y, face (turns), and where its run ends. */
const A = { base: 0, share: 1, walked: 2, deer: 3 } as const;
const P = { x: 0, y: 1, face: 2, toX: 3, toY: 4, size: 5 } as const;
export interface Stag { state: Int32Array; at: Float64Array }
export const newStag = (): Stag => ({ state: new Int32Array(S.deer + STAG.herd * D.size), at: new Float64Array(A.deer + STAG.herd * P.size) });

const mid = (w: World): Spot => places(w).mid;
const of = (w: World, k: number, s: number): number => w.stag!.state[S.deer + k * D.size + s];
const at = (w: World, k: number, s: number): number => w.stag!.at[A.deer + k * P.size + s];
const setD = (w: World, k: number, s: number, v: number): void => { w.stag!.state[S.deer + k * D.size + s] = v; };
const setP = (w: World, k: number, s: number, v: number): void => { w.stag!.at[A.deer + k * P.size + s] = v; };
const does = (w: World, k: number, what: number): void => { setD(w, k, D.does, what); setD(w, k, D.t, 0); setD(w, k, D.hit, 0); };

export const stagPhase = (w: World): number => (w.stag ? w.stag.state[S.phase] : STAG_PHASE.quiet);
export const stagT = (w: World): number => w.stag!.state[S.t];
export const stagRound = (w: World): number => w.stag!.state[S.round];
/** The share of its health it has left. */
export const stagShare = (w: World): number => w.stag!.at[A.share];
export interface DeerNow { x: number; y: number; face: number; does: number; t: number; /** The seat it means, while it paws and charges. */ seat: number }
/** Animal k of the herd (0 is the stag), for whoever draws it. */
export const deerNow = (w: World, k: number): DeerNow => ({ x: at(w, k, P.x), y: at(w, k, P.y), face: at(w, k, P.face), does: of(w, k, D.does), t: of(w, k, D.t) - (!k && of(w, k, D.does) === DEER_DOES.lies ? w.stag!.state[S.fell] : 0), seat: of(w, k, D.at) });
/** What their walk is at (STAG_WALK) and how many u they have come; with `now`, from here on, and then nothing of them is left at the stones. */
export function walkState(w: World, now?: number, come = 0): readonly [number, number] { const { state, at: to } = w.stag!; if (now !== undefined) { state[S.walk] = now; to[A.walked] = come; state[S.gone] = 1; } return [state[S.walk], to[A.walked]]; }
/** Puts animal k somewhere, looking along (dx, dy), and has it do this. */
export function animalSet(w: World, k: number, x: number, y: number, dx: number, dy: number, what: number): void { setP(w, k, P.x, x); setP(w, k, P.y, y); setP(w, k, P.face, atan2Turns(dy, dx)); does(w, k, what); }
/** Animal k a tick on its way to a point, `speed` u/s at the most. */
export const animalGoes = (w: World, k: number, x: number, y: number, speed: number): boolean => goes(w, k, x, y, speed);
/** Is this body the stag as it lies there? */
export const isStag = (w: World, i: number): boolean => !!w.stag && i >= MAX_SEATS && w.stag.state[S.body] === i + 1 && w.bodies.arch[i] === ARCH.stag;

/** The room's markers of a kind, found once for the room last asked about. */
let found: { def: World['def']; mid: Spot; stones: readonly Spot[]; glows: readonly Spot[]; wolves: readonly Spot[] } | null = null;
interface Spot { readonly x: number; readonly y: number }
function places(w: World): NonNullable<typeof found> {
  if (found?.def !== w.def) {
    const run = (name: string, most: number): Spot[] => { const out: Spot[] = []; for (let n = 0; n < most; n++) { const m = markerOf(w.def, `${name}-${n}`); if (!m) break; out.push(m); } return out; };
    found = { def: w.def, mid: markerOf(w.def, 'stag')!, stones: run('stone', MAX_STONES), glows: run('glow', MAX_GLOWS), wolves: run('wolf', 16) };
  }
  return found;
}
export interface StoneNow extends Spot { /** It is in pieces. */ broken: boolean; /** Nothing breaks it. */ old: boolean; /** It was the last to stop the stag, and won't the next time (from the third round on). */ spent: boolean }
export const stonesNow = (w: World): StoneNow[] => places(w).stones.map((m, n) => ({ x: m.x, y: m.y, broken: !!(w.stag!.state[S.broken] & (1 << n)), old: n < 2, spent: w.stag!.state[S.round] === 2 && w.stag!.state[S.last] === n + 1 }));
export interface GlowNow extends Spot { lit: boolean; /** How near it is to catching, 0 to 1. */ heat: number }
export const glowsNow = (w: World): GlowNow[] => places(w).glows.map((m, n) => { const out = !!w.stag!.state[S.dark + n]; return { x: m.x, y: m.y, lit: !out, heat: out ? Math.min(1, w.stag!.state[S.heat + n] / T(STAG.catches)) : 1 }; });
/** Is this point in a burning lamp's light? */
export function inGlow(w: World, x: number, y: number): boolean {
  const all = places(w).glows;
  for (let n = 0; n < all.length; n++) if (!w.stag!.state[S.dark + n] && len(all[n].x - x, all[n].y - y) < STAG.light) return true;
  return false;
}

const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };
const standing = (w: World, s: number): boolean => !!w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && alive(w, s) && !w.bodies.downed[s];
const near = (w: World, x: number, y: number): number => { let d = Infinity; for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s)) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y)); return d; };
const health = (w: World): number => STAG.hp * (1 + STAG.perFriend * (party(w) - 1));
/** The share it has left when round r is over. */
const ends = (r: number): number => (2 - r) / 3;

/** Everything as round `r` begins with: all of them on the ring, the stones whole, the lamps lit, no wolves. */
export function startStag(w: World, r: number, phase: number = STAG_PHASE.fight): void {
  const st = w.stag!.state, b = w.bodies, m = mid(w), body = st[S.body] - 1, herd = st[S.herd];
  if (body >= 0 && b.arch[body] === ARCH.stag) b.kind[body] = KIND.none;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.wolf) b.kind[i] = KIND.none;
  st.fill(0); st[S.herd] = herd; st[S.phase] = phase; st[S.round] = r; st[S.next] = T(STAG.first); st[S.wall] = -T(STAG.wise);
  w.stag!.at[A.share] = 1 - r / 3;
  for (let k = 0; k < STAG.herd; k++) {
    const a = k / STAG.herd;
    setP(w, k, P.x, m.x + cosTurns(a) * STAG.ring); setP(w, k, P.y, m.y + sinTurns(a) * STAG.ring); setP(w, k, P.face, (a + 0.25) % 1);
  }
  tickStones(w);
}

/** The stones are walls that nothing breaks but the stag: a cross in each. */
function tickStones(w: World): void {
  const wl = w.walls, st = w.stag!.state, R = STAG.stoneR;
  places(w).stones.forEach((m, n) => {
    for (const [dx, dy] of [[R, 0], [0, R]]) {
      const x1 = m.x - dx, y1 = m.y - dy, up = !(st[S.broken] & (1 << n));
      let have = -1, free = -1;
      for (let k = MAX_WALLS - 1; k >= 0 && have < 0; k--) {
        if (wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN && wl.x1[k] === x1 && wl.y1[k] === y1) have = k;
        else if (free < 0 && !wl.type[k] && !(wl.charge[k] > 0)) free = k;
      }
      if (up === have >= 0) continue;
      if (!up) { wl.type[have] = WALL.none; continue; }
      if (free < 0) continue;
      wl.type[free] = WALL.rock; wl.owner[free] = TERRAIN; wl.born[free] = w.clock[0]; wl.hp[free] = wl.maxHp[free] = 1; wl.x1[free] = x1; wl.y1[free] = y1; wl.x2[free] = m.x + dx; wl.y2[free] = m.y + dy;
      wl.els.fill(0, free * N_EL, (free + 1) * N_EL);
    }
  });
}

/** The lamps are bodies that only Fire touches, there as long as the fight's place is, and so is whoever the herd's blows come from. */
function fixtures(w: World): void {
  const b = w.bodies, st = w.stag!.state, m = mid(w);
  let i = st[S.herd] - 1;
  // (KIND.ally, since only those can be no part of any fight: Archetype.apart. Its team stays the enemies')
  if (i < 0 || b.kind[i] !== KIND.ally || b.arch[i] !== ARCH.herd) { i = spawnEnemy(w, ARCH.herd, m.x, m.y); st[S.herd] = i + 1; if (i >= 0) b.kind[i] = KIND.ally; }
  places(w).glows.forEach((g, n) => {
    let j = -1;
    for (i = MAX_SEATS; i < MAX_BODIES && j < 0; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.lamp && b.x[i] === g.x && b.y[i] === g.y) j = i;
    if (j < 0) j = spawnEnemy(w, ARCH.lamp, g.x, g.y);
    if (j < 0) return;
    if (b.lastHit[j] > 0 || b.burn[j] > 0) st[S.fire + n] = T(STAG.cools);
    b.lastHit[j] = 0; b.burn[j] = 0; b.burnPool[j] = 0; b.hp[j] = b.maxHp[j];
    if (!st[S.dark + n]) return;
    if (st[S.fire + n]) { st[S.fire + n]--; st[S.heat + n]++; } else if (st[S.heat + n]) st[S.heat + n]--;
    if (st[S.heat + n] >= T(STAG.catches)) { st[S.dark + n] = st[S.heat + n] = 0; w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.glow, who: TERRAIN, x: g.x, y: g.y, amount: 1 }); }
  });
}

/** Where on the ring animal k belongs: `STAG.ring` u out, but round whoever stands there, on the inside. */
function place(w: World, k: number): [number, number] {
  const m = mid(w), b = w.bodies, does0 = of(w, 0, D.does);
  let a = w.stag!.at[A.base] + k / STAG.herd;
  if (k && (does0 === DEER_DOES.lies || does0 === DEER_DOES.kneels)) {
    // off the stag, packed into the rest of the ring
    const its = atan2Turns(at(w, 0, P.y) - m.y, at(w, 0, P.x) - m.x), off = angleDiff(a, its), least = STAG.clear / (2 * Math.PI * STAG.ring);
    a = its + (off < 0 ? -1 : 1) * (least + Math.abs(off) * (1 - 2 * least));
  }
  const ux = cosTurns(a), uy = sinTurns(a);
  let r: number = STAG.ring;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!standing(w, s)) continue;
    const dx = b.x[s] - m.x, dy = b.y[s] - m.y, along = dx * ux + dy * uy, off = Math.abs(dx * uy - dy * ux);
    if (along > 0 && off < STAG.berth && Math.abs(along - r) < STAG.berth) r = Math.max(2, along - Math.sqrt(STAG.berth * STAG.berth - off * off));
  }
  return [m.x + ux * r, m.y + uy * r];
}

/** Turns animal k a little toward a point. */
function turns(w: World, k: number, x: number, y: number): void {
  const turn = angleDiff(atan2Turns(y - at(w, k, P.y), x - at(w, k, P.x)), at(w, k, P.face));
  setP(w, k, P.face, (at(w, k, P.face) + Math.max(-0.02, Math.min(0.02, turn)) + 1) % 1);
}

/** All of them turn to a point where they stand, no faster than an animal at rest does. */
export function herdLooks(w: World, x: number, y: number): void {
  for (let k = 0; k < STAG.herd; k++) { const turn = angleDiff(atan2Turns(y - at(w, k, P.y), x - at(w, k, P.x)), at(w, k, P.face)); setP(w, k, P.face, (at(w, k, P.face) + Math.max(-STAG.looks / 60, Math.min(STAG.looks / 60, turn)) + 1) % 1); }
}

/** Steps animal k toward a point. True once it is there. */
function goes(w: World, k: number, x: number, y: number, speed: number): boolean {
  const dx = x - at(w, k, P.x), dy = y - at(w, k, P.y), d = len(dx, dy), step = (speed * BODY.pace) / 60;
  if (d > 1e-6) {
    const u = Math.min(1, step / d);
    if (d > step * 0.5) turns(w, k, x, y);
    setP(w, k, P.x, at(w, k, P.x) + dx * u); setP(w, k, P.y, at(w, k, P.y) + dy * u);
  }
  return d <= step;
}

/** Who animal k goes for: the stag for whoever has its antlers, the others for each wizard in turn. */
function means(w: World, k: number): number {
  const st = w.stag!.state;
  if (k === 0) {
    for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s) && carriedBy(w, s)?.kind === THING.antlers) return s;
    let best = -1, bd = Infinity;
    for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s)) { const d = len(w.bodies.x[s] - at(w, 0, P.x), w.bodies.y[s] - at(w, 0, P.y)); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  for (let q = 1; q <= MAX_SEATS; q++) { const s = (st[S.seat] + q) % MAX_SEATS; if (standing(w, s)) { st[S.seat] = s; return s; } }
  return -1;
}
/** Marks where animal k's run goes, through who it means and on. */
function mark(w: World, k: number): void {
  const s = of(w, k, D.at), x = at(w, k, P.x), y = at(w, k, P.y), dx = w.bodies.x[s] - x, dy = w.bodies.y[s] - y, d = len(dx, dy);
  if (d < 0.3) return;
  setP(w, k, P.toX, x + dx * (1 + STAG.past / d)); setP(w, k, P.toY, y + dy * (1 + STAG.past / d));
  setP(w, k, P.face, atan2Turns(dy, dx));
}

/** The stag has run into something as hard as it is: the smoke is off it, and it lies there. */
function falls(w: World, ux: number, uy: number, stone: boolean): void {
  const st = w.stag!.state, x = at(w, 0, P.x), y = at(w, 0, P.y), all = health(w);
  setP(w, 0, P.x, x); setP(w, 0, P.y, y);
  does(w, 0, DEER_DOES.lies);
  // (how long is kept as ticks already gone)
  st[S.fell] = stone ? 0 : T(STAG.lies - STAG.liesWall);
  setD(w, 0, D.t, st[S.fell]);
  const i = spawnEnemy(w, ARCH.stag, x, y, { face: at(w, 0, P.face) });
  st[S.body] = i + 1;
  if (i >= 0) { w.bodies.maxHp[i] = all; w.bodies.hp[i] = all * w.stag!.at[A.share]; }
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.crash, who: i, x: x + ux * STAG.nose, y: y + uy * STAG.nose });
}

/** A running animal's step of `step` u from (x, y) along (ux, uy): hurts and throws aside whoever it meets, by the body `src`, but nobody of `hit` (seats, a bit each). Returns `hit` with those it met. */
export function runsOver(w: World, src: number, x: number, y: number, ux: number, uy: number, step: number, hit: number, hurts: number, throws: number): number {
  const b = w.bodies, nx = x + ux * step, ny = y + uy * step;
  for (let s = 0; s < MAX_BODIES; s++) {
    if ((s < MAX_SEATS ? !standing(w, s) : b.kind[s] !== KIND.ally || !alive(w, s)) || (s < 31 && hit & (1 << s))) continue;
    if (segDist(b.x[s], b.y[s], x, y, nx + ux * (STAG.nose - STAG.wide), ny + uy * (STAG.nose - STAG.wide))[0] > STAG.wide + b.r[s]) continue;
    if (s < 31) hit |= 1 << s;
    const side = (b.x[s] - nx) * -uy + (b.y[s] - ny) * ux >= 0 ? 1 : -1, kx = ux * 0.6 - uy * side, ky = uy * 0.6 + ux * side, l = len(kx, ky);
    if (src >= 0) { b.x[src] = x; b.y[src] = y; b.kind[src] = KIND.enemy; strike(w, src, s, hurts, throws, kx / l, ky / l); b.kind[src] = KIND.ally; } // (an enemy's blow, for as long as it lands)
  }
  return hit;
}

/** A tick of animal k's run: through whoever is on its line, and the stag into what is hard. */
function charge(w: World, k: number): void {
  const st = w.stag!.state, x = at(w, k, P.x), y = at(w, k, P.y), dx = at(w, k, P.toX) - x, dy = at(w, k, P.toY) - y, d = len(dx, dy), step = (STAG.speed * BODY.pace) / 60;
  if (d <= step) { does(w, k, DEER_DOES.runs); return; }
  const ux = dx / d, uy = dy / d;
  // a wall somebody raised: the others are only smoke, and end there
  const [free, wall] = clipRay(w, x, y, ux, uy, STAG.nose + step, TEAM.enemies, true);
  if (wall >= 0 && wall < MAX_WALLS && free < STAG.nose + step && w.walls.owner[wall] !== TERRAIN) {
    const herd = st[S.herd] - 1, kind = w.bodies.kind;
    if (herd >= 0) kind[herd] = KIND.enemy; // (an enemy's blow, as in runsOver)
    damageWall(w, wall, STAG.hurts * STAG.breaks * (k ? 0.5 : 1), 0, x, y, 0, 0, herd);
    if (herd >= 0) kind[herd] = KIND.ally;
    if (k) { does(w, k, DEER_DOES.runs); return; }
    if (w.clock[0] - st[S.wall] >= T(STAG.wise)) { st[S.wall] = w.clock[0]; falls(w, ux, uy, false); return; }
    damageWall(w, wall, w.walls.hp[wall], 0, x, y);
  }
  if (!k) {
    const stones = places(w).stones, third = st[S.round] === 2;
    for (let n = 0; n < stones.length; n++) {
      const m = stones[n];
      if (st[S.broken] & (1 << n) || (third && st[S.last] === n + 1)) continue;
      const ahead = (m.x - x) * ux + (m.y - y) * uy, off = Math.abs((m.x - x) * uy - (m.y - y) * ux);
      if (ahead <= 0 || off > STAG.stoneR + STAG.wide || len(m.x - x, m.y - y) > STAG.stoneR + STAG.nose + step) continue;
      st[S.last] = n + 1;
      if (third && n > 1) { st[S.broken] |= 1 << n; w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: m.x, y: m.y, amount: 1.2, look: EL.earth, ev: EV.wallBreak }); tickStones(w); }
      falls(w, ux, uy, true);
      return;
    }
  }
  const nx = x + ux * step, ny = y + uy * step;
  setP(w, k, P.x, nx); setP(w, k, P.y, ny);
  setD(w, k, D.hit, runsOver(w, st[S.herd] - 1, x, y, ux, uy, step, of(w, k, D.hit), STAG.hurts, STAG.throws));
}

/** The stag while the smoke is off it. */
function lies(w: World): void {
  const st = w.stag!.state, b = w.bodies, i = st[S.body] - 1, t = of(w, 0, D.t), least = ends(st[S.round]);
  const there = i >= 0 && b.kind[i] === KIND.enemy && b.arch[i] === ARCH.stag;
  // (at 1 it has nothing left: `spares`)
  if (there) { w.stag!.at[A.share] = b.hp[i] <= 1 ? least : Math.max(least, b.hp[i] / b.maxHp[i]); if (b.hp[i] / b.maxHp[i] < least) b.hp[i] = Math.max(1, b.maxHp[i] * least); }
  else if (i >= 0) w.stag!.at[A.share] = least; // (nothing else takes it away. With no room for a body it only lies there)
  if (t - st[S.fell] <= T(STAG.bounces)) {
    const by = STAG.bounce / T(STAG.bounces), x = at(w, 0, P.x) - cosTurns(at(w, 0, P.face)) * by, y = at(w, 0, P.y) - sinTurns(at(w, 0, P.face)) * by;
    setP(w, 0, P.x, x); setP(w, 0, P.y, y);
    if (there) { b.x[i] = x; b.y[i] = y; }
  }
  const beaten = w.stag!.at[A.share] <= least + 1e-9;
  if (!beaten && t < T(STAG.lies)) return;
  if (there) b.kind[i] = KIND.none;
  st[S.body] = 0;
  if (beaten && st[S.round] === 2) {
    st[S.phase] = STAG_PHASE.kneels; st[S.t] = 0;
    for (let k = 0; k < STAG.herd; k++) does(w, k, k ? DEER_DOES.runs : DEER_DOES.kneels);
    return;
  }
  if (beaten) { st[S.round]++; st[S.last] = 0; st[S.snuff] = T(STAG.snuffs[st[S.round]]) >> 1; st[S.t] = 0; w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.stagRound, who: TERRAIN, x: at(w, 0, P.x), y: at(w, 0, P.y), amount: st[S.round] }); }
  does(w, 0, DEER_DOES.rises);
  // (everybody has seen it get up by the time the world goes on)
  if (beaten && momentNow(w, st[S.round] === 1 ? 'calls' : 'strikes', st[S.herd] - 1)) setD(w, 0, D.t, T(STAG.rises));
}

/** The stag, running by, puts out the lamp it passes. */
function snuff(w: World): void {
  const st = w.stag!.state, every = STAG.snuffs[st[S.round]];
  if (!every || ++st[S.snuff] < T(every) || of(w, 0, D.does) !== DEER_DOES.runs) return;
  const n = places(w).glows.findIndex((g, q) => !st[S.dark + q] && len(g.x - at(w, 0, P.x), g.y - at(w, 0, P.y)) < STAG.snuffReach);
  if (n < 0) return;
  const g = places(w).glows[n];
  st[S.snuff] = 0; st[S.dark + n] = 1; st[S.heat + n] = st[S.fire + n] = 0;
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.glow, who: TERRAIN, x: g.x, y: g.y, amount: 0 });
}

/** Wolves come out of the wood while a lamp is out. */
function fetchWolves(w: World): void {
  const st = w.stag!.state, b = w.bodies, r = st[S.round], most = r ? STAG.wolves[r] + STAG.wolvesPer * (party(w) - 1) : 0;
  let n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.wolf) n++;
  if (n >= most || ++st[S.wolf] < T(STAG.wolfEvery) || !dark(w).length) return;
  st[S.wolf] = 0;
  const from = places(w).wolves.map((m) => ({ m, d: near(w, m.x, m.y) })).filter((q) => q.d > 7).sort((p, q) => p.d - q.d || p.m.x - q.m.x || p.m.y - q.m.y);
  for (let q = 0; q < Math.min(party(w), most - n, from.length); q++) spawnEnemy(w, ARCH.wolf, from[q].m.x, from[q].m.y);
}
/** Lamps that are out. */
const dark = (w: World): Spot[] => places(w).glows.filter((_, n) => w.stag!.state[S.dark + n]);

/** Who wolf i goes for: the nearest wizard out of the light. */
function wolfTarget(w: World, i: number): number {
  const b = w.bodies;
  let best = -1, d = Infinity;
  if (w.stag!.state[S.phase] === STAG_PHASE.fight) for (let s = 0; s < MAX_SEATS; s++) {
    if (!standing(w, s) || inGlow(w, b.x[s], b.y[s])) continue;
    const e = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (e < d) { d = e; best = s; }
  }
  return best;
}
/** Where a wolf goes when it isn't after anybody: round the stones, out of the light; and in only by a lamp that is out. Undefined: it goes for who it is after. */
export function wolfRest(w: World, i: number): Rest | undefined {
  if (!w.stag || w.bodies.arch[i] !== ARCH.wolf || w.bodies.kind[i] !== KIND.enemy) return undefined;
  const b = w.bodies, m = mid(w), x = b.x[i] - m.x, y = b.y[i] - m.y, r = len(x, y), a = atan2Turns(y, x), t = wolfTarget(w, i), R = STAG.prowls;
  // (beaten, the stag calls them off: away into the wood, and gone)
  if (w.stag.state[S.phase] >= STAG_PHASE.kneels) return [m.x + cosTurns(a) * (R + 3), m.y + sinTurns(a) * (R + 3), 1.6];
  const out = (to: number, pace: number): Rest => [m.x + cosTurns(to) * R, m.y + sinTurns(to) * R, pace];
  const inside = r < places(w).glows.reduce((d, g) => Math.max(d, len(g.x - m.x, g.y - m.y)), 0) + 1;
  if (inGlow(w, b.x[i], b.y[i])) return inside && t >= 0 ? undefined : out(a, 1.3); // (it is caught in the light: off, or on if somebody is just there)
  if (t < 0) return inside ? [b.x[i], b.y[i]] : out(a + STAG.rounds * 2 * (i & 1 ? 1 : -1), 0.6);
  if (inside || len(b.x[t] - m.x, b.y[t] - m.y) > R - 4) return undefined;
  let gap: number | undefined;
  for (const g of dark(w)) { const to = angleDiff(atan2Turns(g.y - m.y, g.x - m.x), a); if (gap === undefined || Math.abs(to) < Math.abs(gap)) gap = to; }
  if (gap === undefined) return out(a + STAG.rounds * (i & 1 ? 1 : -1), 0.6);
  if (Math.abs(gap) > 0.03) return out(a + Math.sign(gap) * Math.min(0.06, Math.abs(gap)), 1.2);
  return [m.x + cosTurns(a + gap) * 7, m.y + sinTurns(a + gap) * 7, 1.2];
}

/** Nobody stands in the stag as it kneels, and as it gets up. */
function makesRoom(w: World): void {
  const b = w.bodies, x = at(w, 0, P.x), y = at(w, 0, P.y), fx = cosTurns(at(w, 0, P.face)), fy = sinTurns(at(w, 0, P.face));
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!standing(w, s)) continue;
    const along = Math.max(-STAG.nose * 0.7, Math.min(STAG.nose, (b.x[s] - x) * fx + (b.y[s] - y) * fy)), dx = b.x[s] - x - fx * along, dy = b.y[s] - y - fy * along, d = len(dx, dy);
    if (d >= STAG.room) continue;
    // (it backs off them as it goes down, since a stone may be behind them)
    if (of(w, 0, D.does) === DEER_DOES.kneels && of(w, 0, D.t) < T(1)) { setP(w, 0, P.x, at(w, 0, P.x) - fx * STAG.moves / 2); setP(w, 0, P.y, at(w, 0, P.y) - fy * STAG.moves / 2); }
    const by = Math.min(STAG.moves, STAG.room - d);
    b.x[s] += (d > 0.01 ? dx / d : -fy) * by; b.y[s] += (d > 0.01 ? dy / d : fx) * by;
  }
}

function tickStag(w: World, land: StagLand): void {
  const st = w.stag!.state, m = mid(w);
  if (st[S.phase] === STAG_PHASE.fight && !land.out(w)) startStag(w, 0, STAG_PHASE.quiet); // (it is day: the night they come again it all begins anew)
  if (land !== ROOM && !st[S.herd] && st[S.phase] === STAG_PHASE.quiet) startStag(w, 0, STAG_PHASE.quiet); // (somebody has come near)
  st[S.t]++;
  fixtures(w); tickStones(w);
  if (st[S.phase] >= STAG_PHASE.kneels) { const b = w.bodies; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.wolf && len(b.x[i] - m.x, b.y[i] - m.y) > STAG.prowls) b.kind[i] = KIND.none; }
  if (st[S.phase] >= STAG_PHASE.kneels && !stagGone(w)) makesRoom(w);
  if (st[S.phase] === STAG_PHASE.over) return;
  if (st[S.phase] === STAG_PHASE.quiet) {
    if (!land.out(w)) return;
    // (with the antlers here they stand and look, and turn on whoever comes in among the stones; without them they only run round, and round whoever is there)
    if (land.begins(w)) { if (near(w, m.x, m.y) < STAG.begins) { const was = w.stag!.at.slice(); startStag(w, 0); if (land !== ROOM) { w.stag!.at.set(was); w.stag!.at[A.share] = 1; } } return; }
    w.stag!.at[A.base] = (w.stag!.at[A.base] + (STAG.runs * BODY.pace) / 60 / (2 * Math.PI * STAG.ring)) % 1;
  }
  // (once the stag kneels, the others stand round it and look on)
  const runs = st[S.phase] === STAG_PHASE.fight;
  if (runs && of(w, 0, D.does) !== DEER_DOES.lies) w.stag!.at[A.base] = (w.stag!.at[A.base] + (STAG.runs * BODY.pace) / 60 / (2 * Math.PI * STAG.ring)) % 1;
  workAdd('stag', STAG.herd);
  if (runs) {
    st[S.gone] = near(w, m.x, m.y) > STAG.leaves ? st[S.gone] + 1 : 0;
    if (st[S.gone] > T(STAG.gone)) { restart(w); st[S.gone] = T(STAG.gone); return; }
    if (of(w, 0, D.does) !== DEER_DOES.lies && ++st[S.came] >= st[S.next]) {
      // (the stag waits a while for a run long enough, and then lets the next one go)
      if ((st[S.turn] + 1) % STAG.turn === 0 && st[S.came] > st[S.next] + T(STAG.waits)) st[S.turn]++;
      // whose turn it is: the stag every third time, else the one of them that has the clearest run
      const turn = st[S.turn] + 1, k = turn % STAG.turn === 0 ? 0 : 1 + ((turn * 5) % (STAG.herd - 1)), s = of(w, k, D.does) === DEER_DOES.runs ? means(w, k) : -1, b = w.bodies;
      if (s >= 0 && (k || len(b.x[s] - at(w, 0, P.x), b.y[s] - at(w, 0, P.y)) > Math.min(STAG.ring, len(b.x[s] - m.x, b.y[s] - m.y)) + STAG.across)) { st[S.turn] = turn; st[S.came] = 0; st[S.next] = T(STAG.every[st[S.round]]); does(w, k, DEER_DOES.paws); setD(w, k, D.at, s); }
    }
    snuff(w); fetchWolves(w);
  }
  for (let k = 0; k < STAG.herd; k++) {
    const what = of(w, k, D.does), t = of(w, k, D.t) + 1;
    setD(w, k, D.t, t);
    if (what === DEER_DOES.runs) { const [x, y] = place(w, k); if (goes(w, k, x, y, STAG.back) && k && (!runs || of(w, 0, D.does) === DEER_DOES.lies)) turns(w, k, at(w, 0, P.x), at(w, 0, P.y)); }
    else if (what === DEER_DOES.paws) {
      if (!standing(w, of(w, k, D.at))) { does(w, k, DEER_DOES.runs); continue; }
      if (t < T(STAG.paws * STAG.tracks)) mark(w, k);
      if (t >= T(STAG.paws)) does(w, k, DEER_DOES.charges);
    } else if (what === DEER_DOES.charges) charge(w, k);
    else if (what === DEER_DOES.lies) lies(w);
    // (it goes down before whoever has its antlers)
    else if (what === DEER_DOES.kneels && t < T(1)) { const s = means(w, k); if (s >= 0) turns(w, k, w.bodies.x[s], w.bodies.y[s]); }
    else if (what === DEER_DOES.rises && t >= T(STAG.rises)) does(w, k, DEER_DOES.runs);
  }
}

/** Can seat s give the stag its antlers back from where they stand? */
export function byStag(w: World, s: number): boolean {
  return stagPhase(w) === STAG_PHASE.kneels && carriedBy(w, s)?.kind === THING.antlers && len(w.bodies.x[s] - at(w, 0, P.x), w.bodies.y[s] - at(w, 0, P.y)) < STAG.gives;
}
/** Has seat s come with the antlers to the stag that only lies there stunned? It takes nothing from anybody until it is beaten. */
export function tooSoon(w: World, s: number): boolean {
  return stagPhase(w) === STAG_PHASE.fight && of(w, 0, D.does) === DEER_DOES.lies && carriedBy(w, s)?.kind === THING.antlers && len(w.bodies.x[s] - at(w, 0, P.x), w.bodies.y[s] - at(w, 0, P.y)) < STAG.gives;
}
/** The use key beside the kneeling stag (withCarry's `uses`), and beside the stunned one, where it does nothing: they are not put down there by mistake. */
export function giveAntlers(w: World, inputs: readonly PlayerInput[]): number {
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!inputs[s] || !(inputs[s].buttons & ~w.seats.prevButtons[s] & BTN.use) || !standing(w, s) || !canAct(w, s)) continue;
    if (tooSoon(w, s)) return 1 << s;
    if (!byStag(w, s)) continue;
    moveThing(w, carriedBy(w, s)!.k, at(w, 0, P.x), at(w, 0, P.y), true);
    w.stag!.state[S.phase] = STAG_PHASE.over; w.stag!.state[S.t] = 0;
    // whatever wolf is still about goes with the rest of the smoke
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.wolf) { w.bodies.hp[i] = 0; w.bodies.kind[i] = KIND.none; }
    // and every lamp burns again
    w.stag!.state.fill(0, S.dark, S.deer);
    // (it is on its feet by the time the world goes on)
    if (momentNow(w, 'whole', w.stag!.state[S.herd] - 1)) w.stag!.state[S.t] = T(MOMENTS.whole.s);
    return 1 << s;
  }
  return 0;
}

/** What a land the stones are only one place of says of them: whether it has them; whether anybody is near enough for their walls and bodies to be laid; whether the herd is out at this hour; and whether it turns on whoever comes. */
export interface StagLand { readonly has: (w: World) => boolean; readonly near: (w: World) => boolean; readonly out: (w: World) => boolean; readonly begins: (w: World) => boolean }
const ALWAYS = (): boolean => true;
const ROOM: StagLand = { has: ALWAYS, near: ALWAYS, out: ALWAYS, begins: ALWAYS };
/** With everybody gone from the stones nothing of them is left lying in the world: a round under way starts over when they are back, and a herd that has its peace has gone. */
function asleep(w: World, land: StagLand): void {
  const st = w.stag!.state, b = w.bodies, wl = w.walls, { stones, glows } = places(w);
  const day = st[S.phase] === STAG_PHASE.fight && !land.out(w); // (the night they come again it all begins anew)
  if (!st[S.herd] && !day) return;
  if (day) startStag(w, 0, STAG_PHASE.quiet); else if (st[S.phase] === STAG_PHASE.fight) restart(w);
  if (st[S.phase] === STAG_PHASE.over) st[S.gone] = 1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if ((b.arch[i] === ARCH.herd && b.kind[i] === KIND.ally) || (b.kind[i] === KIND.enemy && (b.arch[i] === ARCH.wolf || (b.arch[i] === ARCH.lamp && glows.some((g) => g.x === b.x[i] && g.y === b.y[i]))))) b.kind[i] = KIND.none;
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN && stones.some((m) => len(wl.x1[k] - m.x, wl.y1[k] - m.y) < STAG.stoneR + 0.1)) wl.type[k] = WALL.none;
  st[S.herd] = 0;
}
/** For a save: the round they are at, or that it is over and whether they have walked through the town. */
export const stagKept = (w: World): Kept => { const st = w.stag!.state, p = st[S.phase]; return { over: +(p === STAG_PHASE.over), round: p === STAG_PHASE.kneels ? 2 : p === STAG_PHASE.fight ? st[S.round] : 0, walked: +(st[S.walk] === STAG_WALK.been) }; };
export function stagHad(w: World, had: (name: string) => number): void {
  const st = w.stag!.state, r = Math.min(2, had('round'));
  if (had('over')) { st[S.phase] = STAG_PHASE.over; st[S.t] = T(600); st[S.gone] = 1; if (had('walked')) st[S.walk] = STAG_WALK.been; } else if (r) startStag(w, r);
}
/** The round they were at begins again: the first by coming near. */
export function restart(w: World): void { const r = stagRound(w); startStag(w, r, r ? STAG_PHASE.fight : STAG_PHASE.quiet); }
/** Over, and everybody has left the stones since. */
export const stagGone = (w: World): boolean => stagPhase(w) === STAG_PHASE.over && w.stag!.state[S.gone] > 0;

/** A world with the stag in it. Inside withCarry, which has the antlers. */
export function withStag(m: Mode, land: StagLand = ROOM): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (markerOf(w.def, 'stag') && land.has(w)) w.stag = newStag(); },
    director: (w) => { m.director(w); if (w.stag) { if (land.near(w)) tickStag(w, land); else asleep(w, land); } },
    noFreeze: (w, i) => isStag(w, i) || (m.noFreeze?.(w, i) ?? false),
    spares: (w, i) => isStag(w, i) || (m.spares?.(w, i) ?? false),
    struck: (w, src, t, o) => (w.stag && w.bodies.kind[t] === KIND.enemy && w.bodies.arch[t] === ARCH.lamp ? 'skip' : m.struck?.(w, src, t, o)),
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.stag ? [w.stag] : [])],
    enemies: { ...m.enemies, restAt: (w, i) => wolfRest(w, i) ?? m.enemies?.restAt?.(w, i), target: (w, i) => (w.stag && w.bodies.arch[i] === ARCH.wolf ? wolfTarget(w, i) : m.enemies?.target?.(w, i) ?? -1) },
  };
}
