/**
 * A guard post held room by room (rated fights with `post`, challenge.ts): you hold it until help comes, and fall back when a room can't be held.
 *
 *   doors    stand open until a wizard stands by the bar on the inner side for a moment, with nobody in the doorway. Shut, one is a wall of the
 *            building to everybody's magic. Small enemies hardly mark it, a brute breaks it, and what is broken stays open. The same bar opens it.
 *   hatch    some groups come up a cellar hatch in the middle room. It rattles for a while first.
 *   help     comes so many s after the fight began, and then the fight is won, whoever still stands.
 *
 * All of its state is in w.post; the drawing of it is view3d/post.ts. why: design/2027-01-01-a-guard-post-held-room-by-room
 */
import { ARCHETYPES } from './archetypes';
import { WALL } from './compile';
import { T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { segLen } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TERRAIN, alive, type World } from './world';

export const GUARD_POST = {
  /** u from the bar that counts as standing by it, and s there that shut or open the door. */
  near: 1.1, takes: 0.9,
  /** What a door can take, and the share of a blow it takes from whoever isn't heavy. */
  hp: 190, light: 0.15,
  /** s the hatch rattles before it opens, and s between two who climb out and until each is on its feet. */
  rattles: 4, every: 0.45, climbs: 0.6,
} as const;
/** The doors a post can have. */
export const POST_DOORS = 4;
export const DOOR = { none: 0, open: 1, shut: 2, broken: 3 } as const;

/** A line across the doorway, and where its bar is, on the side it is barred from. */
export type PostDoor = readonly [x1: number, y1: number, x2: number, y2: number, barX: number, barY: number];

/**
 * `at`: six numbers a door (PostDoor), in the room's own u. Per door: what it `is` (DOOR), its wall `slot` while shut, `hp`, ticks somebody has stood by its `bar`
 * (-1: it has just moved, and they have to step away first), and ticks since it was last `hit`. `n`: ticks since the fight began, ticks the hatch has rattled or been open (0: shut), the group that comes by it plus one (0: none), how many of them are out, and the ticks until help comes.
 */
export interface Post { at: Float64Array; is: Uint8Array; slot: Int32Array; hp: Float64Array; bar: Int32Array; hit: Int32Array; n: Int32Array; hatch: Float64Array }
const PN = { on: 0, hatch: 1, group: 2, out: 3, help: 4 } as const;
export const newPost = (): Post => ({
  at: new Float64Array(POST_DOORS * 6), is: new Uint8Array(POST_DOORS), slot: new Int32Array(POST_DOORS), hp: new Float64Array(POST_DOORS), bar: new Int32Array(POST_DOORS), hit: new Int32Array(POST_DOORS), n: new Int32Array(5), hatch: new Float64Array(2),
});

export function beginPost(w: World, doors: readonly PostDoor[], hatch: readonly [number, number], help: number, px: number, py: number): void {
  const p = w.post!;
  doors.forEach((d, k) => { d.forEach((v, q) => { p.at[k * 6 + q] = v + (q % 2 ? py : px); }); p.is[k] = DOOR.open; p.hp[k] = GUARD_POST.hp; p.hit[k] = T(9); });
  p.hatch[0] = px + hatch[0]; p.hatch[1] = py + hatch[1]; p.n[PN.help] = T(help);
}

/** The shut door that wall slot k is, or -1. */
export function doorAt(w: World, k: number): number {
  const p = w.post;
  if (p) for (let d = 0; d < POST_DOORS; d++) if (p.is[d] === DOOR.shut && p.slot[d] === k) return d;
  return -1;
}

/** A blow on door d from body `by`; the wizards' own do it nothing. */
export function hitDoor(w: World, d: number, dmg: number, by: number): void {
  const p = w.post!, b = w.bodies, q = d * 6, k = p.slot[d];
  if (by < MAX_SEATS || b.kind[by] !== KIND.enemy) return;
  p.hit[d] = 0;
  p.hp[d] -= dmg * (ARCHETYPES[b.arch[by]].heavy ? 1 : GUARD_POST.light);
  if (p.hp[d] > 0) return;
  p.hp[d] = 0; p.is[d] = DOOR.broken; w.walls.type[k] = WALL.none;
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: (p.at[q] + p.at[q + 2]) / 2, y: (p.at[q + 1] + p.at[q + 3]) / 2, amount: 1, look: EL.earth, ev: EV.wallBreak });
}

function shut(w: World, d: number): boolean {
  const p = w.post!, b = w.bodies, wl = w.walls, q = d * 6, [x1, y1, x2, y2] = p.at.subarray(q, q + 4);
  for (let i = 0; i < MAX_BODIES; i++) if (b.kind[i] !== KIND.none && alive(w, i) && segLen(b.x[i], b.y[i], x1, y1, x2, y2) < b.r[i] + 0.35) return false;
  let k = MAX_WALLS - 1;
  while (k >= 0 && (wl.type[k] || wl.charge[k] > 0)) k--;
  if (k < 0) return false;
  wl.type[k] = WALL.rock; wl.owner[k] = TERRAIN; wl.born[k] = w.clock[0]; wl.hp[k] = wl.maxHp[k] = 1; wl.charge[k] = 0;
  wl.x1[k] = x1; wl.y1[k] = y1; wl.x2[k] = x2; wl.y2[k] = y2; wl.els.fill(0, k * N_EL, (k + 1) * N_EL);
  p.slot[d] = k; p.is[d] = DOOR.shut;
  return true;
}

/** Once a tick: the bars, and with the fight `on` the hatch and the time. `climb`: number `k` of group `group` comes up the hatch, and false when there is none. True: help is there. */
export function tickPost(w: World, on: boolean, climb: (group: number, k: number, x: number, y: number) => boolean): boolean {
  const p = w.post!, b = w.bodies, n = p.n;
  for (let d = 0; d < POST_DOORS; d++) {
    if (p.hit[d] < T(9)) p.hit[d]++;
    if (p.is[d] !== DOOR.open && p.is[d] !== DOOR.shut) continue;
    let by = false;
    for (let s = 0; s < MAX_SEATS; s++) by ||= w.seats.active[s] === 1 && b.kind[s] === KIND.wizard && !b.downed[s] && len(b.x[s] - p.at[d * 6 + 4], b.y[s] - p.at[d * 6 + 5]) <= GUARD_POST.near;
    if (!by) { p.bar[d] = 0; continue; }
    if (p.bar[d] < 0) continue;
    if (p.bar[d] < T(GUARD_POST.takes)) { p.bar[d]++; continue; }
    if (p.is[d] === DOOR.open) { if (shut(w, d)) p.bar[d] = -1; } else { p.is[d] = DOOR.open; w.walls.type[p.slot[d]] = WALL.none; p.bar[d] = -1; }
  }
  if (!on) return false;
  n[PN.on]++;
  if (n[PN.group]) {
    n[PN.hatch]++;
    const since = n[PN.hatch] - T(GUARD_POST.rattles) - n[PN.out] * T(GUARD_POST.every);
    if (since === 0) { if (climb(n[PN.group] - 1, n[PN.out], p.hatch[0], p.hatch[1])) n[PN.out]++; else n[PN.group] = 0; }
  }
  return n[PN.on] >= n[PN.help];
}

/** Group `k` is to come up the hatch, which rattles first, each time. */
export function byHatch(w: World, k: number): void { const n = w.post!.n; n[PN.group] = k + 1; n[PN.out] = 0; n[PN.hatch] = 0; }
/** Is somebody on the way up? */
export const climbing = (w: World): boolean => !!w.post && w.post.n[PN.group] > 0;

/** For whoever shows it: s until help comes, and the hatch: how long it has rattled or been open, s, and whether it is open. */
export function postNow(w: World): { help: number; rattles: number; open: boolean } | null {
  const p = w.post;
  if (!p) return null;
  const s = p.n[PN.hatch] / T(1);
  return { help: Math.max(0, p.n[PN.help] - p.n[PN.on]) / T(1), rattles: s, open: s >= GUARD_POST.rattles };
}

/**
 * Where a script that can't read the rule had better be: behind the first door, and with too many about it or the hatch astir behind the next one, whose bar it goes to first. `x` of a door is where its
 * doorway is; the rooms lie in a row, the last one to the right.
 */
export function postWants(w: World, s: number): { x: number; y: number; near: number } {
  const p = w.post!, b = w.bodies, x = b.x[s], last = p.is[1] ? 1 : 0;
  let about = 0, d = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && len(b.x[i] - x, b.y[i] - b.y[s]) < 7) about += ARCHETYPES[b.arch[i]].heavy ? 4 : 1;
  while (d < last && (x > p.at[(d + 1) * 6] || (x > p.at[d * 6] && (about > 4 || p.n[PN.hatch])))) d++;
  const q = d * 6, flees = d > 0 && p.is[d] === DOOR.open;
  return flees ? { x: p.at[q + 4], y: p.at[q + 5], near: 0.8 } : { x: p.at[q] + 4, y: (p.at[q + 1] + p.at[q + 3]) / 2, near: 2 };
}
/** Shuts door d or opens it, as if somebody had been at its bar; false while somebody is in the way. A broken one stays as it is. */
export function setDoor(w: World, d: number, close: boolean): boolean {
  const p = w.post!;
  if (p.is[d] === DOOR.broken || (p.is[d] === DOOR.shut) === close) return true;
  if (close) return shut(w, d);
  p.is[d] = DOOR.open; w.walls.type[p.slot[d]] = WALL.none;
  return true;
}
