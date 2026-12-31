/**
 * A moment in a big fight: everybody and everything stands still for a few seconds while one body acts (the necromancer who calls
 * his next dead). The world's time stops, so a spell in the air, a ward, a burn or a wounded wizard is exactly as it was when it goes
 * on; what counts on for the netcode is `held`, the steps that passed meanwhile (world.ts tickOf).
 *
 * A fight begins one with `momentNow`, and a match sees each once: whoever has fallen and comes again isn't stopped by it a second time.
 * It goes on sooner once everybody at the keys has pressed Self and held it for a moment. It never begins while one of them is far off, on another errand.
 * What each looks like is the client's (view3d/moment-view.ts), the clip and its length are here.
 *
 * A mode that has them puts newMoment() on w.moment in its `state` and in its `pools`.
 * why: design/2026-12-29-the-fight-stands-still
 */
import { len } from './geom';
import { BTN, type PlayerInput } from './input';
import { here } from './sink';
import { HELD, KIND, MAX_SEATS, SIM_HZ, joinSeat, sinkOf, type Moment, type World } from './world';

/** Its clip, in the acting body's model, and how long it takes (s). A match sees each at most once; `id` is its bit in `seen` (MS), which grows with the list: a new one takes the next free number. */
interface Kind { readonly id: number; readonly clip: string; readonly s: number }
export const MOMENTS = {
  /** The necromancer calls his next dead: the two knights, then everybody. */
  knights: { id: 0, clip: 'call', s: 3.2 }, everybody: { id: 1, clip: 'call', s: 3.2 },
  /** The last of them has fallen, and nobody comes. */
  alone: { id: 2, clip: 'alone', s: 3 },
  /** The ox bellows, and the yoke pulls its cut roots out of the ground: before the second round, and the third (furrow-yard.ts). */
  stirs: { id: 3, clip: 'bellow', s: 2 }, uproots: { id: 4, clip: 'bellow', s: 2 },
  /** The people of a story give the party something to wear (story-gift.ts). */
  gift: { id: 5, clip: 'gather', s: 4.2 },
  /** The Landlord tears the brass arm out of the square, and later it slips from his hands (landlord.ts). */
  armTorn: { id: 22, clip: 'tears', s: 3.6 }, armSlips: { id: 23, clip: 'slips', s: 3.2 },
  /** He is beaten, and sits down in his empty lake. */
  lordSits: { id: 31, clip: 'beaten', s: 3.4 },
  /** The goblin on the wagon reads how the battle goes, before each round, and what the letters really say when it is over (sledge.ts). */
  letterLines: { id: 7, clip: 'reads', s: 4 }, letterWagon: { id: 8, clip: 'reads', s: 3.6 }, letterNot: { id: 9, clip: 'reads', s: 5 }, letterHome: { id: 10, clip: 'reads', s: 6 },
  /** The high priest in the light of his mirrors, as he goes down to the pit, and as the lid goes on it (sun.ts). */
  sunLit: { id: 16, clip: 'raise', s: 3.4 }, sunDown: { id: 17, clip: 'lost', s: 3 }, sunLid: { id: 18, clip: 'kneel', s: 8 },
  /** King Sverre blows his horn, and Yrsa sinks to her knees (oath-king.ts). */
  horn: { id: 6, clip: 'kneel', s: 5 },
  /** The white stag is up again and calls the wolves; it strikes the ground, and the stones crack; and with its antlers back the curse goes out of it and its herd (stag.ts). It is no body with clips: view3d/stag-moments.ts moves it. */
  calls: { id: 11, clip: '', s: 4.4 }, strikes: { id: 12, clip: '', s: 4.2 }, whole: { id: 13, clip: '', s: 5.2 },
  /** Nobody carries the gang's chief any more, and he hasn't noticed; and he looks round at a whole village (chair.ts). */
  hangs: { id: 14, clip: 'sit', s: 4.3 }, village: { id: 15, clip: 'get-up', s: 5.2 },
  /** Vidar's class sees the village slide, and he saws on; it runs, and he calls after it; and his staff breaks (class.ts). */
  slides: { id: 19, clip: 'looks', s: 5 }, runs: { id: 20, clip: 'shouts', s: 4 }, staffBreaks: { id: 21, clip: 'breaks', s: 4 },
  /** He throws the horn away, and tears the stone door off his barrow. */
  tears: { id: 24, clip: 'tears', s: 5.2 },
  /** He is dead. Yrsa takes up the horn, and doesn't blow it. */
  dismissed: { id: 25, clip: 'dismiss', s: 7 },
  /** The troll comes through the Cook's gate; out of his empty larder; sits down in the gateway with his ladle; and the Cook drops it (bell.ts). */
  gateFalls: { id: 26, clip: 'sniff', s: 2.6 }, larderEmpty: { id: 27, clip: 'sniff', s: 5.2 }, sitsDown: { id: 28, clip: 'lick', s: 3 }, kitchenShut: { id: 29, clip: 'drop', s: 3 }, takesLadle: { id: 30, clip: 'take', s: 2.9 },
} as const satisfies Record<string, Kind>;
export type MomentName = keyof typeof MOMENTS;
const NAMES: MomentName[] = [];
for (const name of Object.keys(MOMENTS) as MomentName[]) NAMES[MOMENTS[name].id] = name;

/** u from the acting body (or the one it is about) within which every wizard must be, and s that Self is held to go on. */
export const MOMENT = { near: 34, pass: 0.5 } as const;
/** w.moment.n slots: steps held in all, which one is on (its id + 1), steps it has gone on, the body that acts, and from `seen` on those this match has seen, a bit each, 32 to a slot. */
const MS = { held: HELD, on: 1, t: 2, by: 3, seen: 4 } as const;
/** Where moment `id` is kept: its slot in w.moment.n, and its bit there. */
export const seenAt = (id: number): [slot: number, bit: number] => [MS.seen + (id >>> 5), 1 << (id & 31)];
const SLOTS = seenAt(NAMES.length - 1)[0] + 1;
/** `pass` of a seat that has held Self since before it began: not until it is pressed anew. */
const STALE = 255;
/** Space, whatever Shift makes of it. */
const SPACE = BTN.self | BTN.world;

export const newMoment = (seats: number): Moment => ({ n: new Int32Array(SLOTS), pass: new Uint8Array(seats), mute: new Uint16Array(seats) });

/** Has this match seen it? */
export function momentSeen(w: World, name: MomentName): boolean { const [slot, bit] = seenAt(MOMENTS[name].id); return !!w.moment && (w.moment.n[slot] & bit) !== 0; }

/** Is somebody at seat s? (Whoever dropped out holds nobody up, where the mode can tell.) */
const wizard = (w: World, s: number): boolean => (sinkOf(w) ? here(w, s) : w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard);

/** Would `name` begin if body `by` asked for it now? `from`: the body that everybody must be near, if it isn't the one who acts. */
export function momentWaits(w: World, name: MomentName, by: number, from = by): boolean {
  const m = w.moment, b = w.bodies;
  if (!m || m.n[MS.on] || momentSeen(w, name)) return false;
  for (let s = 0; s < MAX_SEATS; s++) if (wizard(w, s) && len(b.x[s] - b.x[from], b.y[s] - b.y[from]) > MOMENT.near) return false;
  return true;
}
/** The match hasn't seen these yet: a room that starts over tells its story again. */
export function momentAgain(w: World, names: readonly MomentName[]): void { if (w.moment) for (const name of names) { const [slot, bit] = seenAt(MOMENTS[name].id); w.moment.n[slot] &= ~bit; } }
/** Body `by` acts, from the next step on, and the world stands still meanwhile. False if it doesn't come to that (momentWaits). */
export function momentNow(w: World, name: MomentName, by: number, from = by): boolean {
  if (!momentWaits(w, name, by, from)) return false;
  const n = w.moment!.n, { id } = MOMENTS[name], [slot, bit] = seenAt(id);
  n[MS.on] = id + 1; n[MS.t] = 0; n[MS.by] = by; n[slot] |= bit;
  for (let s = 0; s < MAX_SEATS; s++) w.moment!.pass[s] = w.seats.prevButtons[s] & BTN.self ? STALE : 0;
  return true;
}

/** The moment that is on: which, whose, how far along (s) and of how long; and how far each seat is with going on (0 to 1). */
export function moment(w: World): { name: MomentName; by: number; clip: string; t: number; s: number; pass: (seat: number) => number } | undefined {
  const m = w.moment;
  if (!m?.n[MS.on]) return undefined;
  const name = NAMES[m.n[MS.on] - 1], { clip, s } = MOMENTS[name];
  return { name, by: m.n[MS.by], clip, t: m.n[MS.t] / SIM_HZ, s, pass: (seat) => (m.pass[seat] === STALE ? 0 : Math.min(1, m.pass[seat] / (MOMENT.pass * SIM_HZ))) };
}

/** s that the last one went on, which is less than its length if everybody wanted to go on. */
export const momentRan = (w: World): number => (w.moment?.n[MS.t] ?? 0) / SIM_HZ;

/** One step of the moment that is on, in place of the world's own. False when none is. */
export function tickMoment(w: World, given: readonly PlayerInput[]): boolean {
  const m = w.moment;
  if (!m?.n[MS.on]) return false;
  const full = Math.round(MOMENT.pass * SIM_HZ);
  let all = true, any = false;
  for (let s = 0; s < MAX_SEATS; s++) {
    const held = given[s]?.buttons ?? 0;
    if (!w.seats.active[s] && held & BTN.join) joinSeat(w, s);
    m.mute[s] |= held & ~w.seats.prevButtons[s];
    if (m.pass[s] === STALE ? !(held & SPACE) : m.pass[s] < full) m.pass[s] = held & SPACE ? m.pass[s] + 1 : 0;
    if (!wizard(w, s)) continue;
    any = true;
    if (m.pass[s] < full || m.pass[s] === STALE) all = false;
  }
  m.n[MS.held]++; m.n[MS.t]++;
  if ((all && any) || m.n[MS.t] >= Math.round(MOMENTS[NAMES[m.n[MS.on] - 1]].s * SIM_HZ)) m.n[MS.on] = 0;
  return true;
}

/** What the seats do, less the buttons pressed while the world stood still and held since: those cast nothing, neither held nor let go. */
export function unmuted(w: World, inputs: readonly PlayerInput[]): readonly PlayerInput[] {
  const mute = w.moment?.mute;
  if (!mute?.some((m) => m)) return inputs;
  return inputs.map((i, s) => { mute[s] &= i?.buttons ?? 0; return i && mute[s] ? { ...i, buttons: i.buttons & ~mute[s] } : i; });
}
