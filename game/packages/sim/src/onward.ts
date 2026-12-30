/**
 * The way on: a wide land's roads that leave it (markers onward-<n>, tools/wilds/region-scene.mjs). With everybody who plays standing at one
 * of them or anywhere further out and no enemy near, the screen goes dark as they walk on and the party is in another land (trip.ts leaveTo).
 * Nobody can walk past it: all the ground beyond the marker counts. why: design/2026-12-30-the-road-goes-on-out-of-the-land. What they have goes along: health,
 * runes, the pack, the hour and what their camps gave them. What stands in the land stays behind.
 */
import { T } from './config';
import { N_EL } from './elements';
import { len } from './geom';
import { nightBring, nightCarry, nightLeave, nightLets } from './night-camp';
import { ITEMS, packHas, packSet } from './pack';
import { markerOf, type RoomDef } from './room';
import { here } from './sink';
import { giveStory } from './story-gift';
import { tiredBring, tiredCarry } from './tired';
import { atan2Turns } from './trig';
import { KIND, MAX_BODIES, MAX_SEATS, type World } from './world';
import { itemsBring, itemsCarry, itemsNone } from './worn';

export const ONWARD = {
  /** u from the marker a wizard counts as there; past it, u further out along the road and to either side of it that count too (`side`: between the trees; `meadow`: on a land from before the trees closed in there, which has no marker past-onward-<n>); u of a wizard there within which an enemy keeps them. */
  reach: 11, past: 120, side: 14, meadow: 45, foes: 26,
  /** s they stand there before they are off, and s the new land takes to come out of the dark. */
  secs: 2.5, opens: 1.6,
  /** s in the dark before the land is left for good, longer than a peer's guess about the others lasts; and s until they are let go again if no new land came. */
  sure: 1.1, gives: 25,
} as const;
/** Parts of full health, and of a rune, that go along. */
export const ONWARD_PARTS = 1000;
const PARTS = ONWARD_PARTS;

/** Up to how many lists come along, and numbers in each (net/peer-msg.ts). */
export const ROAD_MOST = { lists: 8, numbers: 600 } as const;

/** A way out: its marker, and which way the road leaves the land there (unit; none without the marker before it), and u to either side that count. */
type Place = { readonly x: number; readonly y: number; readonly ux: number; readonly uy: number; readonly side: number };
let last: { def: RoomDef; ways: Place[] } | undefined;
function waysOn(w: World): readonly Place[] {
  if (last?.def !== w.def) {
    last = { def: w.def, ways: [] };
    for (let m = markerOf(w.def, 'onward-0'); m; m = markerOf(w.def, `onward-${last.ways.length}`)) {
      const from = markerOf(w.def, `before-onward-${last.ways.length}`) ?? m, d = len(m.x - from.x, m.y - from.y) || 1;
      last.ways.push({ x: m.x, y: m.y, ux: (m.x - from.x) / d, uy: (m.y - from.y) / d, side: markerOf(w.def, `past-onward-${last.ways.length}`) ? ONWARD.side : ONWARD.meadow });
    }
  }
  return last.ways;
}
/** Is wizard i at that way out, or past it? */
const isAt = (w: World, i: number, m: Place): boolean => {
  const dx = w.bodies.x[i] - m.x, dy = w.bodies.y[i] - m.y, on = dx * m.ux + dy * m.uy;
  return len(dx, dy) < ONWARD.reach || (on > 0 && on < ONWARD.past && Math.abs(dx * m.uy - dy * m.ux) < m.side);
};
/** (one whose player has left holds nobody back, and comes along) */
const playing = (w: World): number[] => Array.from({ length: MAX_SEATS }, (_, i) => i).filter((i) => here(w, i));

/** The way out a wizard is within `u` of: which one, and the way its road leads there (radians). (So that the next land can be fetched ahead, one that is come into the same way.) */
export const nearOnward = (w: World, u: number): { n: number; heading: number } | undefined => { const b = w.bodies, n = waysOn(w).findIndex((m) => playing(w).some((i) => len(b.x[i] - m.x, b.y[i] - m.y) < u)); return n < 0 ? undefined : { n, heading: atan2Turns(waysOn(w)[n].uy, waysOn(w)[n].ux) * 2 * Math.PI }; };

/** What the party does about leaving: undefined with nobody at a way out; else 'going', or what keeps them. */
export function onwardSays(w: World): 'going' | 'friend' | 'foe' | 'night' | undefined {
  if (!waysOn(w).length) return undefined;
  const b = w.bodies, all = playing(w), at = waysOn(w).find((m) => all.some((i) => !b.downed[i] && isAt(w, i, m)));
  if (!at) return undefined;
  if (!nightLets(w)) return 'night';
  if (!all.every((i) => !b.downed[i] && isAt(w, i, at))) return 'friend';
  for (let i = 0; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && all.some((s) => len(b.x[i] - b.x[s], b.y[i] - b.y[s]) < ONWARD.foes)) return 'foe';
  return 'going';
}

export function tickOnward(w: World): void {
  const t = w.trip!.onward, most = T(ONWARD.secs);
  if (w.clock[0] < T(ONWARD.opens)) return;
  if (t[0] >= most) { if (++t[0] > T(ONWARD.gives)) t[0] = 0; return; } // (off already: the next land is being fetched)
  if (onwardSays(w) !== 'going') { t[0] = Math.max(0, t[0] - 3); return; }
  if (++t[0] === most) { nightLeave(w); giveStory(w); } // (who never went to be thanked has it all the same)
}
/** Are they off? */
export const leftLand = (w: World): boolean => !!w.trip && w.trip.onward[0] >= T(ONWARD.secs + ONWARD.sure);

/** How dark the screen is, 0 to 1: as they leave, and as they come into the next land. */
export function onwardDark(w: World): number {
  if (!w.trip) return 0;
  const out = w.trip.onward[0] / T(ONWARD.secs), come = w.trip.onward[1] ? 1 - w.clock[0] / T(ONWARD.opens) : 0;
  return Math.max(0, Math.min(1, Math.max(out * out, come)));
}

/** What goes along, as lists of whole numbers up to 65535: each seat's health and runes, the pack, the camps' (night-camp.ts), how tired each seat is (tired.ts), and what they own and wear (worn.ts). (A sixth list, what was done in the land itself, is only for going on in the same one: journey.ts.) */
export function onwardCarry(w: World): number[][] {
  const b = w.bodies, own: number[] = [], whole = (v: number): number => Math.max(0, Math.min(65535, Math.round(v * PARTS)));
  for (let i = 0; i < MAX_SEATS; i++) {
    own.push(w.seats.active[i] ? whole(Math.min(1, b.hp[i] / b.maxHp[i])) : PARTS);
    for (let e = 0; e < N_EL; e++) own.push(w.seats.active[i] ? whole(w.seats.runes[i * N_EL + e]) : 65535);
  }
  return [own, ITEMS.map((t) => packHas(w, t.id)), nightCarry(w), tiredCarry(w), itemsCarry(w)];
}
/** Those lists for players who sit elsewhere in the next match: `from[i]` is the seat that seat i's player had, or -1 for somebody new. */
export function onwardSeats(road: readonly (readonly number[])[], from: readonly number[]): number[][] {
  const [own = [], pack = [], night = [], tired = [], items = [], done = []] = road, each = 1 + N_EL, seat = (l: readonly number[], at: number, i: number, fresh: readonly number[]): readonly number[] => (from[i] >= 0 ? l.slice(at + from[i] * each, at + (from[i] + 1) * each) : fresh);
  const nobody = [PARTS, ...Array.from({ length: N_EL }, () => 65535)], none = nobody.map(() => 0), seats = Array.from({ length: MAX_SEATS }, (_, i) => i);
  return [seats.flatMap((i) => seat(own, 0, i, nobody)), [...pack], night.length ? [night[0], ...seats.flatMap((i) => seat(night, 1, i, none))] : [], tired.length ? seats.map((i) => tired[from[i]] ?? 0) : [], items.length ? seats.flatMap((i) => (from[i] >= 0 ? items.slice(from[i] * itemsNone.length, (from[i] + 1) * itemsNone.length) : itemsNone)) : [], [...done]];
}
/** Into a world just made, its wizards standing there: the pack, what the camps gave, then health and runes, never more than they can have. */
export function onwardBring(w: World, road: readonly (readonly number[])[]): void {
  w.trip!.onward[1] = 1;
  ITEMS.forEach((t, k) => { if (road[1]?.[k] !== undefined) packSet(w, t.id, road[1][k]); });
  itemsBring(w, road[4] ?? []);
  nightBring(w, road[2] ?? []); // (fills everybody's health and runes)
  tiredBring(w, road[3] ?? []);
  const own = road[0] ?? [], b = w.bodies;
  if (own.length !== MAX_SEATS * (1 + N_EL)) return;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) {
    const at = i * (1 + N_EL);
    b.hp[i] = Math.max(1, b.maxHp[i] * Math.min(1, own[at] / PARTS));
    for (let e = 0; e < N_EL; e++) w.seats.runes[i * N_EL + e] = Math.min(w.seats.runes[i * N_EL + e], own[at + 1 + e] / PARTS);
  }
}
