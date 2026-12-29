/**
 * A moment in a big fight: everybody and everything stands still for a few seconds while one body acts (the necromancer who calls
 * his next dead). The world's time stops, so a spell in the air, a ward, a burn or a wounded wizard is exactly as it was when it goes
 * on; what counts on for the netcode is `held`, the steps that passed meanwhile (world.ts tickOf).
 *
 * A fight begins one with `momentNow`, and a match sees each once: whoever has fallen and comes again isn't stopped by it a second time.
 * It goes on sooner once every wizard has held Self for a moment. It never begins while somebody is far off, on another errand.
 * What each looks like is the client's (view3d/moment-view.ts), the clip and its length are here.
 *
 * A mode that has them puts newMoment() on w.moment in its `state` and in its `pools`.
 * why: design/2026-12-29-the-fight-stands-still
 */
import { len } from './geom';
import { BTN, type PlayerInput } from './input';
import { HELD, KIND, MAX_SEATS, SIM_HZ, type Moment, type World } from './world';

/** Its clip, in the acting body's model, and how long it takes (s). A match sees each at most once; `id` is its bit in `seen`. */
interface Kind { readonly id: number; readonly clip: string; readonly s: number }
export const MOMENTS = {
  /** The necromancer calls his next dead: the two knights, then everybody. */
  knights: { id: 0, clip: 'call', s: 3.2 }, everybody: { id: 1, clip: 'call', s: 3.2 },
  /** The last of them has fallen, and nobody comes. */
  alone: { id: 2, clip: 'alone', s: 3 },
} as const satisfies Record<string, Kind>;
export type MomentName = keyof typeof MOMENTS;
const NAMES = Object.keys(MOMENTS) as MomentName[];

/** u from the acting body within which every wizard must be, and s that Self is held to go on. */
export const MOMENT = { near: 34, pass: 0.5 } as const;
/** w.moment.n slots: steps held in all, which one is on (its id + 1), steps it has gone on, the body that acts, and those this match has seen, as bits. */
const MS = { held: HELD, on: 1, t: 2, by: 3, seen: 4 } as const;

export const newMoment = (seats: number): Moment => ({ n: new Int32Array(5), pass: new Uint8Array(seats) });

const wizard = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard;

/** Would `name` begin if body `by` asked for it now? */
export function momentWaits(w: World, name: MomentName, by: number): boolean {
  const m = w.moment, b = w.bodies;
  if (!m || m.n[MS.on] || m.n[MS.seen] & (1 << MOMENTS[name].id)) return false;
  for (let s = 0; s < MAX_SEATS; s++) if (wizard(w, s) && len(b.x[s] - b.x[by], b.y[s] - b.y[by]) > MOMENT.near) return false;
  return true;
}
/** Body `by` acts, from the next step on, and the world stands still meanwhile. False if it doesn't come to that (momentWaits). */
export function momentNow(w: World, name: MomentName, by: number): boolean {
  if (!momentWaits(w, name, by)) return false;
  const n = w.moment!.n, { id } = MOMENTS[name];
  n[MS.on] = id + 1; n[MS.t] = 0; n[MS.by] = by; n[MS.seen] |= 1 << id;
  w.moment!.pass.fill(0);
  return true;
}

/** The moment that is on: which, whose, how far along (s) and of how long; and how far each seat is with going on (0 to 1). */
export function moment(w: World): { name: MomentName; by: number; clip: string; t: number; s: number; pass: (seat: number) => number } | undefined {
  const m = w.moment;
  if (!m?.n[MS.on]) return undefined;
  const name = NAMES[m.n[MS.on] - 1], { clip, s } = MOMENTS[name];
  return { name, by: m.n[MS.by], clip, t: m.n[MS.t] / SIM_HZ, s, pass: (seat) => Math.min(1, m.pass[seat] / (MOMENT.pass * SIM_HZ)) };
}

/** One step of the moment that is on, in place of the world's own. False when none is. */
export function tickMoment(w: World, given: readonly PlayerInput[]): boolean {
  const m = w.moment;
  if (!m?.n[MS.on]) return false;
  const full = Math.round(MOMENT.pass * SIM_HZ);
  let all = true;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!wizard(w, s)) continue;
    const held = given[s]?.buttons ?? 0;
    if (m.pass[s] < full) m.pass[s] = held & BTN.self ? m.pass[s] + 1 : 0;
    if (m.pass[s] < full) all = false;
    // (a button pressed meanwhile isn't a cast once the world goes on, and one let go is let go then)
    w.seats.prevButtons[s] |= held;
  }
  m.n[MS.held]++; m.n[MS.t]++;
  if (all || m.n[MS.t] >= Math.round(MOMENTS[NAMES[m.n[MS.on] - 1]].s * SIM_HZ)) m.n[MS.on] = 0;
  return true;
}
