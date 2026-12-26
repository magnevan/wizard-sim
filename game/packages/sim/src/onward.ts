/**
 * The way on: a wide land's roads that leave it (markers onward-<n>, tools/wilds/region-scene.mjs). With everybody who plays standing at one
 * of them and no enemy near, the screen goes dark and the party walks into another land (trip.ts leaveTo). What they have goes along: health,
 * runes, the pack, the hour and what their camps gave them. What stands in the land stays behind.
 */
import { T } from './config';
import { N_EL } from './elements';
import { len } from './geom';
import { nightBring, nightCarry, nightLeave, nightLets } from './night-camp';
import { ITEMS, packHas, packSet } from './pack';
import { markerOf, type RoomDef } from './room';
import { KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

export const ONWARD = {
  /** u from the marker a wizard counts as there; u within which an enemy keeps them. */
  reach: 11, foes: 26,
  /** s they stand there before they are off, and s the new land takes to come out of the dark. */
  secs: 2.5, opens: 1.6,
} as const;
/** Parts of full health, and of a rune, that go along. */
const PARTS = 1000;

/** Up to how many lists come along, and numbers in each (net/peer-msg.ts). */
export const ROAD_MOST = { lists: 8, numbers: 128 } as const;

type Place = { readonly x: number; readonly y: number };
const found = new WeakMap<RoomDef, Place[]>();
function waysOn(w: World): readonly Place[] {
  let out = found.get(w.def);
  if (!out) { out = []; for (let m = markerOf(w.def, 'onward-0'); m; m = markerOf(w.def, `onward-${out.length}`)) out.push(m); found.set(w.def, out); }
  return out;
}
const playing = (w: World): number[] => Array.from({ length: MAX_SEATS }, (_, i) => i).filter((i) => w.seats.active[i] && w.bodies.kind[i] === KIND.wizard);

/** Is a wizard within `u` of a way out? (So that the next land can be fetched ahead.) */
export const nearOnward = (w: World, u: number): boolean => { const b = w.bodies; return waysOn(w).some((m) => playing(w).some((i) => len(b.x[i] - m.x, b.y[i] - m.y) < u)); };

/** What the party does about leaving: undefined with nobody at a way out; else 'going', or what keeps them. */
export function onwardSays(w: World): 'going' | 'friend' | 'foe' | 'night' | undefined {
  if (!waysOn(w).length) return undefined;
  const b = w.bodies, all = playing(w), at = waysOn(w).find((m) => all.some((i) => !b.downed[i] && len(b.x[i] - m.x, b.y[i] - m.y) < ONWARD.reach));
  if (!at) return undefined;
  if (!nightLets(w)) return 'night';
  if (!all.every((i) => !b.downed[i] && len(b.x[i] - at.x, b.y[i] - at.y) < ONWARD.reach)) return 'friend';
  for (let i = 0; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && len(b.x[i] - at.x, b.y[i] - at.y) < ONWARD.foes) return 'foe';
  return 'going';
}

export function tickOnward(w: World): void {
  const t = w.trip!.onward, most = T(ONWARD.secs);
  if (t[0] >= most || w.clock[0] < T(ONWARD.opens)) return; // (off already: the next land is being fetched)
  if (onwardSays(w) !== 'going') { t[0] = Math.max(0, t[0] - 3); return; }
  if (++t[0] === most) nightLeave(w);
}
/** Are they off? */
export const leftLand = (w: World): boolean => !!w.trip && w.trip.onward[0] >= T(ONWARD.secs);

/** How dark the screen is, 0 to 1: as they leave, and as they come into the next land. */
export function onwardDark(w: World): number {
  if (!w.trip) return 0;
  const out = w.trip.onward[0] / T(ONWARD.secs), come = w.trip.onward[1] ? 1 - w.clock[0] / T(ONWARD.opens) : 0;
  return Math.max(0, Math.min(1, Math.max(out * out, come)));
}

/** What goes along, as lists of whole numbers up to 65535: each seat's health and runes, the pack, and the camps' (night-camp.ts). */
export function onwardCarry(w: World): number[][] {
  const b = w.bodies, own: number[] = [], whole = (v: number): number => Math.max(0, Math.min(65535, Math.round(v * PARTS)));
  for (let i = 0; i < MAX_SEATS; i++) {
    own.push(w.seats.active[i] ? whole(Math.min(1, b.hp[i] / b.maxHp[i])) : PARTS);
    for (let e = 0; e < N_EL; e++) own.push(w.seats.active[i] ? whole(w.seats.runes[i * N_EL + e]) : 65535);
  }
  return [own, ITEMS.map((t) => packHas(w, t.id)), nightCarry(w)];
}
/** Into a world just made, its wizards standing there: the pack, what the camps gave, then health and runes, never more than they can have. */
export function onwardBring(w: World, road: readonly (readonly number[])[]): void {
  w.trip!.onward[1] = 1;
  ITEMS.forEach((t, k) => { if (road[1]?.[k] !== undefined) packSet(w, t.id, road[1][k]); });
  nightBring(w, road[2] ?? []); // (fills everybody's health and runes)
  const own = road[0] ?? [], b = w.bodies;
  if (own.length !== MAX_SEATS * (1 + N_EL)) return;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) {
    const at = i * (1 + N_EL);
    b.hp[i] = Math.max(1, b.maxHp[i] * Math.min(1, own[at] / PARTS));
    for (let e = 0; e < N_EL; e++) w.seats.runes[i * N_EL + e] = Math.min(w.seats.runes[i * N_EL + e], own[at + 1 + e] / PARTS);
  }
}
