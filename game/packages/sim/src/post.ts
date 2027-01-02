/**
 * A guard post held room by room (rated fights with `post`, challenge.ts): you hold it until help comes, and fall back when a room can't be held.
 *
 *   doors    stand shut. A wizard walks through one inward as if it weren't there, and nobody else does: no enemy, no spell of anybody's, and a
 *            Blink ends before it. There is no way back, but for the time before the fight is on. Enemies break it, a brute soonest, and what is broken stays open.
 *   bars     in the rooms the game master makes (set-piece.ts) a door stands open instead, until a wizard stands by the bar on the inner side for a moment with
 *            nobody in the doorway. Small enemies hardly mark it. The same bar opens it.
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
import { firstFoe, EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TERRAIN, alive, type World } from './world';

export const GUARD_POST = {
  /** u from the bar that counts as standing by it, and s there that shut or open the door. */
  near: 1.1, takes: 0.9,
  /** What a door can take, and the share of a blow it takes from whoever isn't heavy. */
  hp: 190, light: 0.15,
  /** The same of a door that wizards walk through. */
  slipHp: 75, slipLight: 0.5,
  /** u a tick at which such a door lets go of who has come through its middle: and as much more as they walk back at. */
  slides: 0.13,
  /** s the hatch rattles before it opens, and s between two who climb out and until each is on its feet. */
  rattles: 4, every: 0.45, climbs: 0.6,
} as const;
/** The doors a post can have. */
export const POST_DOORS = 4;
export const DOOR = { none: 0, open: 1, shut: 2, broken: 3 } as const;

/** A line across the doorway, and a place on its inner side: where its bar is, if it has one. */
export type PostDoor = readonly [x1: number, y1: number, x2: number, y2: number, barX: number, barY: number];

/**
 * `at`: six numbers a door (PostDoor), in the room's own u. Per door: what it `is` (DOOR), its wall `slot` while shut, `hp`, ticks somebody has stood by its `bar`
 * (-1: it has just moved, and they have to step away first), and ticks since it was last `hit`. `n`: ticks since the fight began, ticks the hatch has rattled or been open (0: shut), the group that comes by it plus one (0: none), how many of them are out, the ticks until help comes, and 1 where wizards walk through the doors.
 */
export interface Post { at: Float64Array; is: Uint8Array; slot: Int32Array; hp: Float64Array; bar: Int32Array; hit: Int32Array; n: Int32Array; hatch: Float64Array }
const PN = { on: 0, hatch: 1, group: 2, out: 3, help: 4, slips: 5 } as const;
export const newPost = (): Post => ({
  at: new Float64Array(POST_DOORS * 6), is: new Uint8Array(POST_DOORS), slot: new Int32Array(POST_DOORS), hp: new Float64Array(POST_DOORS), bar: new Int32Array(POST_DOORS), hit: new Int32Array(POST_DOORS), n: new Int32Array(6), hatch: new Float64Array(2),
});

export function beginPost(w: World, doors: readonly PostDoor[], hatch: readonly [number, number], help: number, px: number, py: number, slips = false): void {
  const p = w.post!;
  p.n[PN.slips] = +slips;
  doors.forEach((d, k) => { d.forEach((v, q) => { p.at[k * 6 + q] = v + (q % 2 ? py : px); }); p.is[k] = DOOR.open; p.hp[k] = doorHp(w); p.hit[k] = T(9); if (slips) shut(w, k); });
  p.hatch[0] = px + hatch[0]; p.hatch[1] = py + hatch[1]; p.n[PN.help] = T(help);
}

/** Do wizards walk through the shut doors of this post? */
export const slipsBy = (w: World): boolean => !!w.post && w.post.n[PN.slips] === 1;
/** What a whole door of this post can take. */
export const doorHp = (w: World): number => (slipsBy(w) ? GUARD_POST.slipHp : GUARD_POST.hp);

/**
 * Wizard i and the shut door in wall slot k, which lets them through inward (walls.ts collideWalls). True: it is no wall to them just now, or has moved them as far as it does in a tick. Before the fight
 * is on it is none at all.
 */
export function slip(w: World, i: number, k: number, min: number): boolean {
  if (!slipsBy(w)) return false;
  const p = w.post!, b = w.bodies, d = doorAt(w, k);
  if (d < 0 || b.kind[i] !== KIND.wizard) return false;
  const q = d * 6, [x1, y1, x2, y2, ix, iy] = p.at.subarray(q, q + 6), l = len(x2 - x1, y2 - y1) || 1, side = (x: number, y: number): number => ((x - x1) * (y2 - y1) - (y - y1) * (x2 - x1)) / l;
  const way = side(ix, iy) > 0 ? 1 : -1, in1 = side(b.x[i], b.y[i]) * way;
  // (how far outward this tick took it, by its feet or by a knock: whoever was inside before it is put back)
  const out = Math.max(0, -way * ((b.vx[i] + b.kx[i]) * (y2 - y1) - (b.vy[i] + b.ky[i]) * (x2 - x1)) / l / T(1));
  if (!p.n[PN.on] || in1 + out <= 0 || in1 >= min || segLen(b.x[i], b.y[i], x1, y1, x2, y2) >= min) return true;
  const far = Math.min(GUARD_POST.slides + out, min - in1) * way;
  b.x[i] += ((y2 - y1) / l) * far; b.y[i] -= ((x2 - x1) / l) * far;
  return true;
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
  p.hp[d] -= dmg * (ARCHETYPES[b.arch[by]].heavy ? 1 : slipsBy(w) ? GUARD_POST.slipLight : GUARD_POST.light);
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
    if (slipsBy(w) || (p.is[d] !== DOOR.open && p.is[d] !== DOOR.shut)) continue;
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

/** Which room of the row somebody at `x` is in: how many doors lie to their left, whole or broken. */
export function roomAt(w: World, x: number): number { const p = w.post!; let n = 0; for (let d = 0; d < POST_DOORS; d++) if (p.is[d] !== DOOR.none && x > p.at[d * 6]) n++; return n; }
/** Is there a shut door between the rooms of these two places? */
function behindDoor(w: World, x1: number, x2: number): boolean {
  const p = w.post!, a = roomAt(w, x1), b = roomAt(w, x2);
  for (let d = Math.min(a, b); d < Math.max(a, b); d++) if (p.is[d] === DOOR.shut) return true;
  return false;
}

/** Is wizard `s` losing the room they are in: too many about (a big one counts for four), somebody under the hatch in it, or little health left? It is only told, and nothing in the fight goes by it. */
export function losing(w: World, s: number): boolean {
  const p = w.post!, b = w.bodies;
  let about = 0;
  for (let i = firstFoe(w); i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && len(b.x[i] - b.x[s], b.y[i] - b.y[s]) < 7 && !behindDoor(w, b.x[i], b.x[s])) about += ARCHETYPES[b.arch[i]].heavy ? 4 : 1;
  return about > 5 || (p.n[PN.group] > 0 && roomAt(w, p.hatch[0]) === roomAt(w, b.x[s])) || b.hp[s] < b.maxHp[s] * 0.4;
}

/** Should wizard `s` be told to fall back: they are losing a room that has a whole door at its far end? */
export function fallsBack(w: World, s: number): boolean {
  const b = w.bodies, p = w.post, d = p && slipsBy(w) ? roomAt(w, b.x[s]) : POST_DOORS;
  return d < POST_DOORS && p!.n[PN.on] > 0 && p!.is[d] === DOOR.shut && w.seats.active[s] === 1 && !b.downed[s] && losing(w, s);
}

/** Where a script that can't read the rule had better be: before the next door, and through it once it is losing its room. The rooms lie in a row, the last one to the right. */
export function postWants(w: World, s: number): { x: number; y: number; near: number } {
  const p = w.post!, d = roomAt(w, w.bodies.x[s]), q = d * 6, last = d >= POST_DOORS || p.is[d] === DOOR.none;
  if (last) return { x: p.at[q - 6] + 5, y: (p.at[q - 5] + p.at[q - 3]) / 2, near: 2.5 };
  return { x: p.at[q] + (losing(w, s) ? 2.5 : -4), y: (p.at[q + 1] + p.at[q + 3]) / 2, near: losing(w, s) ? 1 : 2 };
}
/** Shuts door d or opens it, as if somebody had been at its bar; false while somebody is in the way. A broken one stays as it is. */
export function setDoor(w: World, d: number, close: boolean): boolean {
  const p = w.post!;
  if (p.is[d] === DOOR.broken || (p.is[d] === DOOR.shut) === close) return true;
  if (close) return shut(w, d);
  p.is[d] = DOOR.open; w.walls.type[p.slot[d]] = WALL.none;
  return true;
}
