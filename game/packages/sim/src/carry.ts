/**
 * Things a wizard can carry: picked up with the use key, seen on whoever has it, put down with the same key, dropped where they
 * fall, and free for anybody to take from the ground. It takes no hands: they walk and cast as ever. What a thing is and what it
 * does is its story's own business (the bell an ox follows: ox.ts); this file only knows where it is and who has it.
 *
 * All of it lives in w.carry. A mode gets it with withCarry, and lays its things in its setup with layThing.
 */
import { canAct } from './cast';
import { T } from './config';
import { len } from './geom';
import { BTN, type PlayerInput } from './input';
import type { Mode } from './mode';
import { cosTurns, sinTurns } from './trig';
import { wallAt } from './walls';
import { EV, KIND, MAX_SEATS, alive, type World } from './world';

export const CARRY = {
  /** u from a wizard's middle that they can take a thing, and that they put one down in front of them. */
  reach: 1.9, ahead: 0.9,
  /** s after somebody fell with it before anybody can take it: long enough to see it fall. */
  loose: 0.4,
  /** s without a key, a stick or a move of the aim before a wizard counts as nobody's: a friend may take what they hold, and no fight waits for them. */
  away: 20,
} as const;
/** What a thing is, for its story and for whoever draws it. A new one goes at the end. */
export const THING = { none: 0, bell: 1, antlers: 2 } as const;
/** How many things there are room for. */
export const MAX_THINGS = 4;
/** Slots per thing: what it is; who has it, plus one; ticks before it can be taken; and whether it is fixed where it is (hung on its hook). */
const C = { kind: 0, by: 1, loose: 2, fixed: 3, size: 4 } as const;
/** Things to carry: the slots above for each, and an x and a y each; and per seat the ticks since anything was pressed there, with the aim as last seen (x, y). */
export interface Carry { state: Int32Array; at: Float64Array; idle: Int32Array }

export const newCarry = (): Carry => ({ state: new Int32Array(MAX_THINGS * C.size), at: new Float64Array(MAX_THINGS * 2), idle: new Int32Array(MAX_SEATS * 3) });

/** Is somebody at the keys in seat i? The wizard of a player who has left stays in the world and does nothing. */
export const atKeys = (w: World, i: number): boolean => !!w.seats.active[i] && !(w.carry && w.carry.idle[i * 3] >= T(CARRY.away));
function countIdle(w: World, inputs: readonly PlayerInput[]): void {
  const idle = w.carry!.idle;
  for (let i = 0; i < MAX_SEATS; i++) {
    // (a seat that is gone plays NO_INPUT, whose aim is one more move of it at most)
    const p = inputs[i], n = i * 3, moves = !!p && !!(p.moveX || p.moveY || p.buttons || p.press0 || p.aimX !== idle[n + 1] || p.aimY !== idle[n + 2]);
    idle[n] = !w.seats.active[i] || moves ? 0 : Math.min(idle[n] + 1, T(CARRY.away));
    if (p) { idle[n + 1] = p.aimX; idle[n + 2] = p.aimY; }
  }
}

export interface Thing { k: number; kind: number; x: number; y: number; /** The seat that has it, or whichever other body, or -1. */ by: number; fixed: boolean }
/** Thing `k`, or null where there is none. */
export function thingAt(w: World, k: number): Thing | null {
  const c = w.carry, s = k * C.size;
  if (!c || k < 0 || k >= MAX_THINGS || !c.state[s + C.kind]) return null;
  return { k, kind: c.state[s + C.kind], x: c.at[k * 2], y: c.at[k * 2 + 1], by: c.state[s + C.by] - 1, fixed: !!c.state[s + C.fixed] };
}
/** The first thing of a kind, or null. */
export function thingOf(w: World, kind: number): Thing | null {
  for (let k = 0; k < MAX_THINGS; k++) { const t = thingAt(w, k); if (t?.kind === kind) return t; }
  return null;
}
/** What seat i carries, or null. */
export function carriedBy(w: World, i: number): Thing | null {
  for (let k = 0; k < MAX_THINGS; k++) { const t = thingAt(w, k); if (t && t.by === i) return t; }
  return null;
}
/** What seat i could pick up from where they stand, the nearest first, or null: from the ground, or from a wizard nobody plays any more. */
export function inReach(w: World, i: number): Thing | null {
  const b = w.bodies;
  let best: Thing | null = null, bd: number = CARRY.reach;
  for (let k = 0; k < MAX_THINGS; k++) {
    const t = thingAt(w, k);
    const held = !!t && t.by >= 0 && (t.by >= MAX_SEATS || t.by === i || atKeys(w, t.by));
    if (!t || held || t.fixed || w.carry!.state[k * C.size + C.loose]) continue;
    const d = len(t.x - b.x[i], t.y - b.y[i]);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

/** Lays a thing on the ground. Returns which it is, or -1 when there is no room. */
export function layThing(w: World, kind: number, x: number, y: number): number {
  const c = w.carry!;
  for (let k = 0; k < MAX_THINGS; k++) if (!c.state[k * C.size + C.kind]) {
    c.state.fill(0, k * C.size, (k + 1) * C.size);
    c.state[k * C.size + C.kind] = kind; c.at[k * 2] = x; c.at[k * 2 + 1] = y;
    return k;
  }
  return -1;
}
/** Thing `k` goes to a spot and nobody has it; `fixed`: it stays there and can't be taken. */
export function moveThing(w: World, k: number, x: number, y: number, fixed = false): void {
  const c = w.carry!, s = k * C.size;
  c.state[s + C.by] = 0; c.state[s + C.loose] = 0; c.state[s + C.fixed] = fixed ? 1 : 0; c.at[k * 2] = x; c.at[k * 2 + 1] = y;
}

const standing = (w: World, i: number): boolean => (i < MAX_SEATS ? !!w.seats.active[i] && w.bodies.kind[i] === KIND.wizard && !w.bodies.downed[i] : w.bodies.kind[i] === KIND.enemy && alive(w, i));
/** Body `i` has thing `k` from now on: an enemy whom its story has carry it. It falls with them. */
export function giveThing(w: World, k: number, i: number): void { const c = w.carry!, s = k * C.size; c.state[s + C.by] = i + 1; c.state[s + C.loose] = 0; c.at[k * 2] = w.bodies.x[i]; c.at[k * 2 + 1] = w.bodies.y[i]; }

/** The use key: takes what is in reach, or puts down what they carry, a step ahead of them where that is open ground. `spoken` seats have used theirs on something else this tick. */
export function pressCarry(w: World, inputs: readonly PlayerInput[], spoken = 0): void {
  const c = w.carry!, b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) {
    const inp = inputs[i];
    if (!inp || spoken & (1 << i) || !(inp.buttons & ~w.seats.prevButtons[i] & BTN.use) || !standing(w, i) || !canAct(w, i)) continue;
    const has = carriedBy(w, i);
    if (has) {
      const x = b.x[i] + cosTurns(b.face[i]) * CARRY.ahead, y = b.y[i] + sinTurns(b.face[i]) * CARRY.ahead, open = wallAt(w, x, y, 0.3, -1, true) < 0;
      moveThing(w, has.k, open ? x : b.x[i], open ? y : b.y[i]);
      continue;
    }
    const t = inReach(w, i);
    if (t) c.state[t.k * C.size + C.by] = i + 1;
  }
}

/** Last in a tick: what is carried goes where its wizard went, and lies where they fell or left. */
export function lateCarry(w: World): void {
  const c = w.carry!, b = w.bodies;
  let fell = 0;
  for (const e of w.events) if (e.kind === 'fizzle' && e.ev === EV.downed && e.who >= 0 && e.who < MAX_SEATS) fell |= 1 << e.who;
  for (let k = 0; k < MAX_THINGS; k++) {
    const s = k * C.size, i = c.state[s + C.by] - 1;
    if (c.state[s + C.loose]) c.state[s + C.loose]--;
    if (i < 0) continue;
    if (i >= MAX_SEATS ? standing(w, i) : w.seats.active[i] && b.kind[i] === KIND.wizard) { c.at[k * 2] = b.x[i]; c.at[k * 2 + 1] = b.y[i]; }
    if (!standing(w, i) || (i < MAX_SEATS && fell & (1 << i))) { c.state[s + C.by] = 0; c.state[s + C.loose] = T(CARRY.loose); }
  }
}

/** A world with things to carry. `uses`: the mode's own use of the key, asked first: the seats (a bit each) who used it; `when`: only worlds of the mode for which this holds have any (a mode may be wrapped once for each of its stories, and each has its own worlds). */
export function withCarry(m: Mode, uses?: (w: World, inputs: readonly PlayerInput[]) => number, when: (w: World) => boolean = () => true): Mode {
  const has = (w: World): boolean => !!w.carry && when(w);
  return {
    ...m,
    state: (w, opts) => { if (when(w)) w.carry = newCarry(); m.state?.(w, opts); },
    press: (w, inputs) => { m.press?.(w, inputs); if (has(w)) { countIdle(w, inputs); pressCarry(w, inputs, uses?.(w, inputs) ?? 0); } },
    late: (w) => { m.late?.(w); if (has(w)) lateCarry(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(has(w) ? [w.carry!] : [])],
  };
}
