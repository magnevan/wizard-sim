// Scripted play of the opening's quarry (quarry.ts) for its tests and its measuring: real inputs from the checkpoint on.
import { ARCH, BTN, EL, KIND, MAX_SEATS, QS, QUARRY, QUARRY_PHASE, T, atEarthWell, bySlab, createWorld, hammerLift, markerOf, onSlab, quarryPhase, step, type PlayerInput, type World } from '../src';
import { aimAt, begin, casting, foe, goTo, hands, inputs, rune, type Hands } from './ice-play';

export const quarry = (players = 1, seed = 5): World => createWorld(seed, players, { room: 'opening', checkpoint: 'quarry' });
/** Seat or body i, u from the slab's middle. */
export const fromSlab = (w: World, i: number): [number, number] => { const [x, y] = bySlab(w, [0, 0]); return [w.bodies.x[i] - x, w.bodies.y[i] - y]; };
/** The party at the haul road's head, about to step on the floor. */
export function atMouth(players = 1, seed = 5): World {
  const w = quarry(players, seed), b = w.bodies;
  for (let i = 0; i < players; i++) [b.x[i], b.y[i]] = bySlab(w, [15.5 + (i >> 1) * 1.4, 16.4 + (i & 1) * 1.4]);
  return w;
}
export const s = (w: World, slot: keyof typeof QS): number => w.quarry!.state[QS[slot]];
/** s until the next blow. */
export const toBlow = (w: World): number => QUARRY.beat - s(w, 'beat') / T(1);

/** `hammer`: one of them leads the brute over the slab, the others stand clear of the ring, and they soak him on the way and chill him on it; `cold`: Cold and Lightning wherever they are; `fire`: Fire and Lightning; `blade`: blows alone. */
export type How = 'hammer' | 'cold' | 'fire' | 'blade';
export function fightQuarry(w: World, i: number, h: Hands, how: How): Partial<PlayerInput> {
  const b = w.bodies, near = foe(w, i, (t) => w.quarry!.tag[t] > 0), brute = foe(w, i, (t) => b.arch[t] === ARCH.brute && w.quarry!.tag[t] > 0), [ax, ay] = bySlab(w, [0, 0]);
  const mark = h.t >= 0 && h.button === BTN.self ? undefined : brute && (!near || near[1] > 6) ? brute : near;
  const aim = mark ? aimAt(w, i, b.x[mark[0]], b.y[mark[0]]) : {}, up = Math.hypot(b.x[i] - ax, b.y[i] - ay) < QUARRY.slab + 0.4 && (toBlow(w) < 0.9 || (hammerLift(w) < QUARRY.low && how !== 'hammer'));
  const off = (): Partial<PlayerInput> => { const d = Math.hypot(b.x[i] - ax, b.y[i] - ay) || 1; return goTo(w, i, ax + ((b.x[i] - ax) / d) * 5, ay + ((b.y[i] - ay) / d) * 5); };
  // friends keep out of each other's spells and off each other's heels
  let crowd = -1;
  for (let k = 0; k < MAX_SEATS; k++) if (k !== i && w.seats.active[k] && !b.downed[k] && Math.hypot(b.x[k] - b.x[i], b.y[k] - b.y[i]) < 3) crowd = k;
  const clear = (t: number): boolean => [0, 1, 2, 3].every((k) => !w.seats.active[k] || Math.hypot(b.x[k] - b.x[t], b.y[k] - b.y[t]) > (k === i ? 2.7 : 3.2));
  // a whole rune on a brute who is far enough off, a quick one otherwise
  const full = (t: number): number => (b.arch[t] === ARCH.brute && (b.frozen[t] || onSlab(w, t) || Math.hypot(b.x[t] - b.x[i], b.y[t] - b.y[i]) > 5) ? 24 : 6);
  const c = casting(h);
  if (c) return { ...(up ? off() : {}), ...aim, ...c };
  if (up) return off();
  if (b.hp[i] < 50 && rune(w, i, EL.life) >= 1) { begin(h, EL.life, BTN.self, 8); return {}; }
  if (!near) return quarryPhase(w) === QUARRY_PHASE.fight ? goTo(w, i, ax + (i - 1.5) * 1.6, ay + 6, 0.5) : {};
  // nobody stays in a brute's reach: they go round him, toward the floor's middle
  if (brute && how !== 'hammer' && !b.frozen[brute[0]] && brute[1] < 4.6) {
    const t = brute[0], dx = b.x[i] - b.x[t], dy = b.y[i] - b.y[t], d = Math.hypot(dx, dy) || 1, mx = ax - b.x[i], my = ay + 8 - b.y[i], m = Math.max(4, Math.hypot(mx, my));
    return { ...goTo(w, i, b.x[i] + (dx / d) * 2 + (mx / m) * 2.4, b.y[i] + (dy / d) * 2 + (my / m) * 2.4), ...(near[1] < 1.9 ? aimAt(w, i, b.x[near[0]], b.y[near[0]]) : aim), ...(near[1] < 1.9 && near[0] !== t && w.clock[0] % 24 < 5 ? { buttons: BTN.force } : {}) };
  }
  if (how === 'hammer' && brute) return leads(w, i, h, near, clear);
  if (near[1] < 1.9 && w.clock[0] % 24 < 5) return { ...aimAt(w, i, b.x[near[0]], b.y[near[0]]), buttons: BTN.force };
  if (crowd >= 0 && crowd < i && h.t < 0 && w.clock[0] % 60 < 30) return goTo(w, i, 2 * b.x[i] - b.x[crowd] + 0.1, 2 * b.y[i] - b.y[crowd]);
  const t = mark![0];
  if ((how === 'cold' || how === 'hammer') && mark![1] < 9 && clear(t)) {
    if (!b.wet[t] && !b.frozen[t] && rune(w, i, EL.water) >= 1) { begin(h, EL.water, BTN.area, full(t)); return aim; }
    if (rune(w, i, EL.lightning) >= 1 && (b.wet[t] || b.frozen[t])) { begin(h, EL.lightning, BTN.area, 6); return aim; }
    if (b.wet[t] && rune(w, i, EL.cold) >= 1) { begin(h, EL.cold, BTN.area, full(t)); return aim; }
  }
  if (how === 'fire' && mark![1] < 9 && clear(t)) for (const el of [EL.fire, EL.lightning]) if (rune(w, i, el) >= 1) { begin(h, el, BTN.area, full(t)); return aim; }
  if (b.arch[t] === ARCH.brute && how !== 'blade' && mark![1] < 7) return aim;
  return { ...goTo(w, i, b.x[t], b.y[t], 1.3), ...aim };
}
/** Where the lead walks round the slab, u from its middle: never by the east, where the trough stands. */
const ROUND = 4;
/** How a hammer party deals with a brute: see How. */
function leads(w: World, i: number, h: Hands, near: readonly [number, number], clear: (t: number) => boolean): Partial<PlayerInput> {
  const b = w.bodies, [ax, ay] = bySlab(w, [0, 0]), gone = (t: number): number => Math.hypot(b.x[t] - ax, b.y[t] - ay);
  let t = -1;
  for (let k = MAX_SEATS; k < b.kind.length; k++) if (b.kind[k] === KIND.enemy && b.arch[k] === ARCH.brute && w.quarry!.tag[k] && b.hp[k] > 0 && (t < 0 || gone(k) < gone(t))) t = k;
  const few = w.seats.active.reduce((n, on) => n + on, 0) < 3, lead = few && b.target[t] >= 0 && b.target[t] < MAX_SEATS ? b.target[t] : Math.max(0, w.seats.active.findIndex((on, s) => on === 1 && !b.downed[s]));
  const d = (s: number): number => Math.hypot(b.x[s] - b.x[t], b.y[s] - b.y[t]);
  const at = aimAt(w, i, b.x[t], b.y[t]), whole = lead === i ? 14 : 24;
  if (!b.frozen[t] && d(i) < 9.5 && clear(t)) {
    if (!b.wet[t] && gone(t) < 7 && (onSlab(w, t) || b.chill[t] < 0.25) && rune(w, i, EL.water) >= 1) { begin(h, EL.water, BTN.area, whole); return at; }
    if (b.wet[t] && onSlab(w, t) && rune(w, i, EL.cold) >= 1) { begin(h, EL.cold, BTN.area, whole); return at; }
    // two of them could lead a soaked brute round and round beside the slab with every rune full: he gets Lightning there
    if (few && b.wet[t] && !onSlab(w, t) && gone(t) < 7 && rune(w, i, EL.water) >= 1 && rune(w, i, EL.lightning) >= 1) { begin(h, EL.lightning, BTN.area, 6); return at; }
  }
  if (near[0] !== t && b.arch[near[0]] !== ARCH.brute) {
    if (near[1] < 1.9 && w.clock[0] % 24 < 5) return { ...aimAt(w, i, b.x[near[0]], b.y[near[0]]), buttons: BTN.force };
    if (near[1] < 8 && near[1] > 2.5 && clear(near[0])) for (const el of [EL.lightning, EL.fire]) if (rune(w, i, el) >= 1) { begin(h, el, BTN.area, 6); return aimAt(w, i, b.x[near[0]], b.y[near[0]]); }
  }
  if (lead !== i) { // out of the ring and out of his reach, in a row south of it
    if (d(i) < 5) return { ...goTo(w, i, 2 * b.x[i] - b.x[t], Math.max(ay + 6, 2 * b.y[i] - b.y[t])), ...at };
    return { ...goTo(w, i, ax - 6 + i * 3.4, ay + 8.2, 0.4), ...at };
  }
  if (gone(t) > 11) return { ...goTo(w, i, ax, ay + 7.2, 0.4), ...at };
  // round to the side of the slab away from him; a turn, 0..1 from the east by the south
  const turn = (x: number, y: number): number => (Math.atan2(y, x) / (2 * Math.PI) + 1) % 1, me = turn(b.x[i] - ax, b.y[i] - ay), to = Math.max(0.1, Math.min(0.9, turn(ax - b.x[t], ay - b.y[t]))), a = (me + Math.max(-0.09, Math.min(0.09, to - me))) * 2 * Math.PI;
  return { ...goTo(w, i, ax + Math.cos(a) * ROUND, ay + Math.sin(a) * ROUND), ...at };
}
export interface Told { /** Brutes that the slab killed. */ brutes: number;  seconds: number; hurt: number; downs: number; crushed: number; floored: number; retries: number }
/** From the head of the haul road until nobody is left. s from the first step on the floor, damage and times down between them, brutes and goblins that the slab killed, times a wizard was floored by a blow. */
export function clearQuarry(players: number, how: How, seed = 5, limit = 150): Told {
  const w = atMouth(players, seed), b = w.bodies, hs = Array.from({ length: players }, hands), out: Told = { brutes: 0, seconds: -1, hurt: 0, downs: 0, crushed: 0, floored: 0, retries: 0 };
  let blows = 0, from = -1;
  for (let t = 0; t < limit * 60; t++) {
    const hp = hs.map((_, i) => b.hp[i]), was = quarryPhase(w);
    step(w, inputs(Object.fromEntries(hs.map((h, i) => [i, quarryPhase(w) <= QUARRY_PHASE.met ? goTo(w, i, ...bySlab(w, [6 + (i & 1) * 1.6, 11 + (i >> 1) * 1.6])) : fightQuarry(w, i, h, how)]))));
    hs.forEach((_, i) => { out.hurt += Math.max(0, hp[i] - Math.max(0, b.hp[i])); });
    for (const e of w.events) if (e.kind === 'fizzle' && e.text === 'downed') out.downs++;
    if (from < 0 && s(w, 'seen') > 0) from = t;
    if (s(w, 'blows') !== blows) { blows = s(w, 'blows'); hs.forEach((_, i) => { if (b.down[i] >= T(QUARRY.floors) - 1) out.floored++; }); for (const e of w.events) if (e.kind === 'hit' && e.src === -1 && e.look === EL.earth && e.who >= MAX_SEATS && b.hp[e.who] <= 0) { out.crushed++; if (b.arch[e.who] === ARCH.brute) out.brutes++; } }
    if (was === QUARRY_PHASE.fight && quarryPhase(w) === QUARRY_PHASE.met) out.retries++;
    if (quarryPhase(w) === QUARRY_PHASE.clear) { out.seconds = Math.round((t - from) / 6) / 10; break; }
  }
  out.hurt = Math.round(out.hurt);
  return out;
}
/** One tick of a wizard who walks to the well and holds X there. */
export function mendInput(w: World, i: number): Partial<PlayerInput> {
  const { x, y } = markerOf(w.def, 'earth-well')!;
  return Math.hypot(w.bodies.x[i] - x, w.bodies.y[i] - y - 3.8) > 0.5 && !atEarthWell(w, i) ? goTo(w, i, x, y + 3.8, 0.3) : { buttons: BTN.use };
}
export const aliveFoes = (w: World): number => { let n = 0; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.quarry!.tag[i] && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0) n++; return n; };
