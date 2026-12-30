/**
 * The goblins' camp on the lamps' land after dark (lamps.ts). They fear the shades as the town does, so they keep a ring of fires round the
 * camp, and some of its light ones are out by the fires, each alone, to feed them. Shades go round outside the ring. Water or Cold on a fire puts
 * it out, and Fire lights it again, as does a goblin who feeds it: where one is out the shades come in, and they and the goblins are at
 * each other as much as at the party. Once the camp is awake those out by the fires come in one after another. By day all are at home.
 * why: design/2026-12-29-the-lamps
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { isDark } from './day';
import { EL } from './elements';
import { marker, taleEnded } from './folk';
import { len } from './geom';
import { clearWay } from './nav';
import { nightPhase } from './night-camp';
import { spawnEnemy } from './spawn';
import { surfAt } from './surfaces';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { workAdd } from './work';
import { holdsFire } from './wolves';
import { alive, KIND, MAX_BODIES, MAX_SEATS, SURF, type World } from './world';

export const WATCH = {
  /** How many fires, u from the camp's own that they burn and the nearer places tried where one can't, u of light round each and round the camp's own (wide enough that no dark is left between them), and u of clear ground each has round it, if there is such a place. */
  fires: 5, ring: [13, 11.5, 10, 14.5], light: 8.6, own: 8, room: 2.4,
  /** Who feeds them, by their numbers in the camp's list (trip-stops.ts); s at one fire before they go to the next; u from it that they stand; s that lighting one again takes, and u from it. */
  feeders: [2, 3, 5, 7], stays: 17, by: 3.5, lights: 4, tends: 5.8,
  /** s after the camp has noticed somebody that the first of them comes in, and s to each next. */
  joins: 6, apart: 5,
  /** Shades outside the ring: how many, more for each fire that is out and for each friend, at most; s between two of them; u outside the light that they go round, and the share of their pace; u from every wizard that they come; u at which one goes for a wizard, and for a goblin. */
  shades: 2, more: 1, most: 6, comes: 8, out: 1.6, pace: 0.55, unseen: 24, sees: 17, hunts: 20,
  /** A shade and a goblin at each other: u apart, s between two blows, and what each takes from the other. */
  reach: 1.7, every: 1.2, bites: 9, struck: 12,
  /** u from the camp at which any of it goes on. */
  near: 62,
} as const;
/** The crews of those who feed the fires (trip.ts): each their own, so that one is met without the others. */
export const FEEDER_CREW = 23;
const CAMP = STOPS.findIndex((s) => s.id === 'camp'), PHASE = CAMP * STOP_SLOTS, UP = PHASE + 1;
/** Who can walk about by the fires: what the others have is heavy, or they lead. */
const LIGHT: readonly number[] = [ARCH.swarmer, ARCH.grabber];

/** at: the fires' places; out: 1 where one is out; tend: ticks somebody has been lighting it; state: how many there are, ticks since the camp woke, ticks since the last shade, whether it was on; own: 1 for a shade of theirs; bit: health the shades took from a goblin. */
export interface Watch { at: Float64Array; out: Uint8Array; tend: Int32Array; state: Int32Array; own: Uint8Array; bit: Float64Array }
const S = { n: 0, woke: 1, shade: 2, on: 3 } as const;

/** Turns to either side of its even share of the ring where a fire is tried. */
const SHIFTS = [0, 0.03, -0.03, 0.055, -0.055] as const;
/** The fires round the camp, each as far out as there is a clear way to it from the middle. */
export function newWatch(w: World): Watch {
  const v: Watch = { at: new Float64Array(WATCH.fires * 2), out: new Uint8Array(WATCH.fires), tend: new Int32Array(WATCH.fires), state: new Int32Array(4), own: new Uint8Array(MAX_BODIES), bit: new Float64Array(MAX_BODIES) };
  const m = marker(w, 'fire');
  for (let q = 0; m && q < WATCH.fires; q++) {
    let best: [number, number] | undefined, free = 0;
    for (const shift of SHIFTS) for (const r of WATCH.ring) {
      const a = (q + 0.5) / WATCH.fires + shift, x = m.x + cosTurns(a) * r, y = m.y + sinTurns(a) * r;
      if (free === 8 || !clearWay(w, m.x, m.y, x, y)) continue;
      let k = 0; for (let e = 0; e < 8; e++) k += +clearWay(w, x, y, x + cosTurns(e / 8) * WATCH.room, y + sinTurns(e / 8) * WATCH.room);
      if (!best || k > free) { best = [x, y]; free = k; }
    }
    if (best) { const n = v.state[S.n]++; v.at[n * 2] = best[0]; v.at[n * 2 + 1] = best[1]; }
  }
  return v;
}

/** Do the fires burn at this hour? */
const burning = (w: World): boolean => !!w.watch && isDark(w) && !taleEnded(w);
/** Is the camp keeping its watch? */
export const watchOn = (w: World): boolean => burning(w) && w.trip!.stops[PHASE] !== STOP_PHASE.won;
/** Every fire of the ring, burning or not. */
export function watchFires(w: World): { x: number; y: number; lit: boolean }[] {
  const v = w.watch, on = burning(w);
  return v ? Array.from({ length: v.state[S.n] }, (_, q) => ({ x: v.at[q * 2], y: v.at[q * 2 + 1], lit: on && !v.out[q] })) : [];
}
/** The light they and the camp's own fire give, which no shade comes into. */
export function watchLights(w: World): { x: number; y: number; r: number }[] {
  if (!burning(w)) return [];
  const all = watchFires(w).filter((f) => f.lit).map(({ x, y }) => ({ x, y, r: WATCH.light as number })), m = marker(w, 'fire');
  if (m && !w.trip!.fires[0]) all.push({ x: m.x, y: m.y, r: WATCH.own });
  return all;
}
const inIt = (all: readonly { x: number; y: number; r: number }[], x: number, y: number): boolean => all.some((m) => len(m.x - x, m.y - y) < m.r);

/** Which of those who feed the fires number n of stop k is, while they do, or -1. Once one has noticed somebody they stay it, whatever the hour. */
export function feederOf(w: World, k: number, n: number, arch: number): number {
  if (k !== CAMP || !w.watch || !LIGHT.includes(arch)) return -1;
  const q = (WATCH.feeders as readonly number[]).indexOf(n);
  return q >= 0 && q < w.watch.state[S.n] && (watchOn(w) || w.trip!.stops[UP] & (1 << (FEEDER_CREW + q))) ? q : -1;
}
/** Where feeder q stands now: by one of two fires, on the camp's side of it; by the one that is out, if only one is. */
export function feederSpot(w: World, q: number): [number, number] {
  const v = w.watch!, m = marker(w, 'fire')!, n = v.state[S.n], one = q % n, two = (q + 1) % n, f = v.out[one] !== v.out[two] ? (v.out[one] ? one : two) : Math.floor(w.clock[0] / T(WATCH.stays) + q * 0.4) % 2 ? two : one, x = v.at[f * 2], y = v.at[f * 2 + 1], d = len(m.x - x, m.y - y) || 1;
  return [x + ((m.x - x) / d) * WATCH.by, y + ((m.y - y) / d) * WATCH.by];
}

export const watchShade = (w: World, i: number): boolean => !!w.watch?.own[i] && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.shade;
/** What the shades have taken from body i, which tells it of no wizard. */
export const shadeBit = (w: World, i: number): number => w.watch?.bit[i] ?? 0;
const ofCamp = (w: World, i: number): boolean => w.trip!.stop[i] === CAMP + 1 && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] !== ARCH.wardrum && alive(w, i);
/** The goblin that a shade of theirs goes for, nearer than `d`, or -1: only where a fire is out does it come to any. */
export function shadePrey(w: World, i: number, d: number = Infinity): number {
  const v = w.watch!, b = w.bodies, all = watchLights(w);
  let best = -1, e = Math.min(d, WATCH.hunts);
  if (!v.out.some((o) => o)) return -1;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (ofCamp(w, j)) { const g = len(b.x[j] - b.x[i], b.y[j] - b.y[i]); if (g < e && !inIt(all, b.x[j], b.y[j])) { e = g; best = j; } }
  return best;
}
/** Its way round outside the ring while it has nobody to go for. */
export function shadeRound(w: World, i: number): [number, number, number] {
  const m = marker(w, 'fire')!, b = w.bodies, a = atan2Turns(b.y[i] - m.y, b.x[i] - m.x) + (i & 1 ? 0.03 : -0.03), r = WATCH.ring[0] + WATCH.light + WATCH.out;
  return [m.x + cosTurns(a) * r, m.y + sinTurns(a) * r, WATCH.pace];
}

function letGo(w: World, seen: boolean): void {
  const v = w.watch!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (v.own[i]) { if (watchShade(w, i)) { if (seen) b.hp[i] = 0; else b.kind[i] = KIND.none; } v.own[i] = 0; }
}
/** One more shade comes out of the dark, where nobody sees it come. */
function comes(w: World): void {
  const v = w.watch!, b = w.bodies, m = marker(w, 'fire')!, r = WATCH.ring[0] + WATCH.light + WATCH.out + 3;
  for (let q = 0; q < 8; q++) {
    const a = (w.clock[0] * 0.00137 + q * 0.382) % 1, x = m.x + cosTurns(a) * r, y = m.y + sinTurns(a) * r;
    let near = Infinity; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) near = Math.min(near, len(b.x[s] - x, b.y[s] - y));
    if (near < WATCH.unseen || !clearWay(w, x, y, x, y)) continue;
    const i = spawnEnemy(w, ARCH.shade, x, y, { face: (a + 0.5) % 1 });
    if (i >= 0) v.own[i] = 1;
    return;
  }
}
/** Shades and goblins at each other. */
function brawl(w: World): void {
  const v = w.watch!, b = w.bodies, tick = w.clock[0];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!watchShade(w, i) || !alive(w, i) || (tick + i * 7) % T(WATCH.every)) continue;
    const j = shadePrey(w, i, WATCH.reach + b.r[i]);
    if (j < 0) continue;
    b.hp[j] -= WATCH.bites; v.bit[j] += WATCH.bites; b.hp[i] -= WATCH.struck;
    w.events.push({ tick, kind: 'hit', who: j, x: b.x[j], y: b.y[j], amount: WATCH.bites }, { tick, kind: 'hit', who: i, x: b.x[i], y: b.y[i], amount: WATCH.struck });
  }
}

/** Body slot i is somebody new. */
export function watchSpawn(w: World, i: number): void { if (w.watch) w.watch.own[i] = w.watch.bit[i] = 0; }
/** The camp's fight begins anew, with everybody in it whole: so do its fires. */
export function watchAnew(w: World, k: number): void { if (w.watch && k === CAMP) { w.watch.out.fill(0); w.watch.tend.fill(0); w.watch.bit.fill(0); w.watch.state[S.woke] = 0; } }

/** Water, Cold or Fire has gone over the ground (mode.ts `swept`). */
export function sweptWatch(w: World, el: number, reaches: (x: number, y: number) => boolean): void {
  const v = w.watch;
  if (v && burning(w)) for (let q = 0; q < v.state[S.n]; q++) if (reaches(v.at[q * 2], v.at[q * 2 + 1])) { v.out[q] = +(el !== EL.fire); v.tend[q] = 0; }
}

export function tickWatch(w: World): void {
  const v = w.watch, m = marker(w, 'fire');
  if (!v || !m) return;
  const b = w.bodies, st = v.state, stops = w.trip!.stops;
  let near = Infinity, party = 0;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { party++; near = Math.min(near, len(b.x[s] - m.x, b.y[s] - m.y)); }
  if (!burning(w)) { if (st[S.on]) { letGo(w, near < WATCH.near); v.out.fill(0); v.tend.fill(0); st[S.on] = st[S.woke] = st[S.shade] = 0; } return; }
  if (near > WATCH.near || nightPhase(w) !== 0) { if (v.own.some((o) => o)) letGo(w, false); st[S.shade] = 0; return; }
  // (it grew dark over a fight: whoever is in it already stays in it)
  if (!st[S.on] && stops[UP]) for (let q = 0; q < WATCH.feeders.length; q++) stops[UP] |= 1 << (FEEDER_CREW + q);
  st[S.on] = 1;
  for (let q = 0; q < st[S.n]; q++) { const on = surfAt(w, v.at[q * 2], v.at[q * 2 + 1]); if (on !== SURF.none) { v.out[q] = +(on !== SURF.fire); v.tend[q] = 0; } if (v.out[q]) for (let s = 0; s < MAX_SEATS; s++) if (holdsFire(w, s) && len(b.x[s] - v.at[q * 2], b.y[s] - v.at[q * 2 + 1]) < WATCH.by) v.out[q] = 0; }
  if (!watchOn(w)) { letGo(w, true); return; }

  workAdd('watch bodies', MAX_BODIES - MAX_SEATS);
  let shades = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (v.own[i]) { if (watchShade(w, i)) shades += +alive(w, i); else v.own[i] = 0; }
    if (!ofCamp(w, i) || b.hp[i] >= b.maxHp[i]) v.bit[i] = 0;
    if (!ofCamp(w, i)) continue;
    const q = feederOf(w, CAMP, w.trip!.place[i], b.arch[i]);
    if (q < 0 || stops[UP] & (1 << (FEEDER_CREW + q))) continue;
    for (let f = 0; f < st[S.n]; f++) if (v.out[f] && len(b.x[i] - v.at[f * 2], b.y[i] - v.at[f * 2 + 1]) < WATCH.tends && ++v.tend[f] >= T(WATCH.lights)) { v.out[f] = 0; v.tend[f] = 0; }
  }
  // (the camp's own bits: its guards and those round its fire)
  st[S.woke] = stops[UP] & 3 ? st[S.woke] + 1 : 0;
  for (let q = 0; q < WATCH.feeders.length; q++) if (st[S.woke] >= T(WATCH.joins + WATCH.apart * q)) stops[UP] |= 1 << (FEEDER_CREW + q);
  let dark = 0; for (let q = 0; q < st[S.n]; q++) dark += v.out[q];
  if (shades < Math.min(WATCH.most, WATCH.shades + WATCH.more * (dark + party - 1)) && --st[S.shade] <= 0) { comes(w); st[S.shade] = T(WATCH.comes); }
  brawl(w);
}
