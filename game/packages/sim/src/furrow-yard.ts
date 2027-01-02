/**
 * The last fight of "The long furrow": the yoke on the neck of the ox who follows a bell (ox.ts, carry.ts). Nothing hurts him; it is
 * the yoke they fight, and the bell is their tool. Every rule of it hangs on where he pulls:
 *
 * - A root holds him by a rope's rules: it is fast in the ground at one end, so his chest never comes further from there than it
 *   is long. While he pulls against it, it is taut and can be cut. Slack, it lies flat and nothing marks it.
 * - While any root holds, the yoke is shut and heals. With none, it is open.
 * - Round 1: roots all round him, and one takes hold again some time after the last was cut. Round 2: one takes hold when he
 *   stands too long. Round 3: the bell is on its hook, he pulls for his door, the yoke stretches open, and ferns creep in: enough of
 *   them on his legs shut it.
 *
 * Each round ends with a third of the yoke gone, and starts over when they walk away or all fall. The place is a YokeSite, so the
 * same fight stands wherever its story puts a yard, a hook and a door: wrap a mode with withYoke, inside withOx and withCarry.
 * why: design/2026-12-29-the-fight-for-the-yoke, code/2026-12-29-a-root-is-a-rope
 */
import type { Kept } from './deeds';
import { ARCH, ARCHETYPES } from './archetypes';
import { clearBoarThorns, countThorns, witherThorns } from './boars';
import { THING, atKeys, carriedBy, giveThing, moveThing, thingOf } from './carry';
import { BODY, T } from './config';
import { EL } from './elements';
import { strike } from './enemies';
import { len } from './geom';
import { momentNow } from './moment';
import { getUp } from './rally';
import { givePods } from './roots';
import { OX, OX_DOES, hasOx, lurchOx, oxLurches, oxNow, shakeOx, type OxNow } from './ox';
import { allDown, forgetFalls } from './sink';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import type { FolkLine } from './folk';
import { segLen } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, TERRAIN, alive, type World } from './world';
import type { Mode, Rest } from './mode';

export const YOKE = {
  /** The yoke's health for one wizard, a root's, a fern's; and × each for one, two, three and four of them. */
  hp: 420, root: 30, fern: 18, party: [1, 1.85, 2.4, 2.95] as readonly number[],
  /** The share of its health the yoke heals a second while a root holds, never past where its round began. */
  heals: 0.002,
  /** How many roots hold him in the first round, by wizards. */
  roots: [2, 3, 4, 4] as readonly number[],
  /** Those: u from the yard's middle to where they go down, and u long. */
  far: 13, long: 17.5,
  /** One that takes hold again: u behind him that it goes down, the least it is from the yard's middle (nearer, no spot in the yard is far enough from it to pull him tight), and the least it is long. */
  back: 8, out: 9, short: 12,
  /** u past the yard's edge that the yoke lets him go while it is fought, wherever his bell is: further off no root could tighten. */
  leash: 2,
  /** Boars' thorns in this yard: u they keep from him and from a root's line, and how many stretches there are at most, so that what is to be cut is seen. */
  thorns: { him: 5, root: 2.4, most: 9 },
  /** s after the last one is cut that none takes hold: in round 1 one does then, in round 2 once he has stood `stands` s as well. */
  again: 11, stands: 5,
  /** u from the bell that he stops at in the fight: nearer than on the road, so that he pulls wherever in the yard it lies. */
  keeps: 4.4,
  /** u of its length at which it is taut, and s that it stays so once he stops pulling. */
  taut: 0.4, slacks: 0.35,
  /** s a root takes to come out of the yoke and go into the ground. */
  grows: 0.9,
  /** Stumbling ahead as one snaps: damage and u/s to whoever stands there. */
  lurch: { hurts: 13, throws: 9 },
  /** Round 3: roots that go down to either side of him, u from there to where he can get, and u that he still has to go. */
  last: 4, short3: 8.5, reach: 0.5,
  /** Ferns, by wizards: how many at most, s between two and u/s; u from him that they start; and how many shut the yoke. */
  ferns: { most: [4, 5, 6, 6] as readonly number[], every: [5.5, 3.8, 2.6, 2] as readonly number[], pace: [2, 2.6, 2.9, 3.2] as readonly number[], from: 15, shut: 3 },
  /** s between two rounds. */
  lull: 3,
  /** u past the yard's edge that everybody has to be, and s, for the round to start over; and s with everybody down. */
  leaves: 6, away: 6, down: 2.5,
  /** u past the yard's edge that whoever came by themselves counts as come. */
  counts: 10,
  /** u from him that a goblin reaches the bell on the ground, and × its own pace that it runs there and away with it. */
  grabs: 1, runs: 1.25,
  /** u from the hook that the bell can be hung up. */
  hangs: 3.2,
} as const;
export const YOKE_PHASE = { waits: 0, gathers: 1, fights: 2, lull: 3, home: 4, sleeps: 5 } as const;
/** What a root is at: not there, coming out, holding, or (round 3) standing before the door until the bell hangs. */
export const ROOT_IS = { none: 0, grows: 1, holds: 2, bars: 3 } as const;

/** Who keeps coming in each round, for one to four wizards: how many at a time, and s between two arrivals; together, or one by one. */
const COMES: readonly (readonly { arch: number; most: readonly number[]; every: readonly number[]; singly?: boolean }[])[] = [
  [{ arch: ARCH.swarmer, most: [2, 3, 4, 4], every: [16, 16, 16, 16] }, { arch: ARCH.caster, most: [0, 0, 1, 1], every: [30, 30, 30, 30] }],
  [{ arch: ARCH.boar, most: [2, 3, 4, 4], every: [16, 9, 7, 7], singly: true }, { arch: ARCH.swarmer, most: [0, 0, 2, 3], every: [18, 18, 18, 18] }],
  [{ arch: ARCH.swarmer, most: [1, 2, 3, 4], every: [16, 16, 16, 16] }, { arch: ARCH.rootwalker, most: [0, 1, 1, 2], every: [40, 40, 40, 40] }],
];

/** What Turid calls from the barn. */
export const YOKE_SAYS = [
  '', 'Have you seen an ox? Brown. Quite small.', 'He was small when he left.', "The bell! He'll pull for it!", 'That one is tight! Cut it!', "It's open! Hit the yoke!",
  "Keep him walking! It can't hold him then!", 'He stops for thorns! Burn them!', 'The hook, by the door! Hang up his bell!', 'Get those ferns off his legs!', "Well. You're late.",
  "It's gone quiet, that stone. You have it. I need the bucket.",
] as const;
const SAYS = { asks: 1, small: 2, bell: 3, tight: 4, open: 5, walk: 6, thorns: 7, hook: 8, ferns: 9, late: 10, gift: 11 } as const;
/** The number of the line with which she hands the party something. */
export const YOKE_GIFT: number = SAYS.gift;
/** s a line stands, and s before she says the same again; s into the line with which she hands something over that it changes hands, and u from her at which there is somebody to give it to. */
export const YOKE_TALK = { stands: 3.6, again: 14, hands: 1.2, near: 12 } as const;

type Spot = { readonly x: number; readonly y: number };
/** Where it is fought. */
export interface YokeSite {
  /** The yard's middle, and u from there to its edge. */
  readonly mid: Spot; readonly r: number;
  /** The bell's hook, where his chest is as he lies down at his door, and the furthest that the last roots let him come to it. */
  readonly hook: Spot; readonly door: Spot; readonly held: Spot;
  /** Ways in for whoever comes: from out of sight to the yard. */
  readonly ways: readonly { readonly from: Spot; readonly to: Spot }[];
  /** Where Turid stands. */
  readonly turid: Spot;
}

export const MAX_ROOTS = 6, MAX_FERNS = 6;
const ROOT_BODIES = 3;
const R = { is: 0, t: 1, taut: 2, body: 3, size: 3 + ROOT_BODIES } as const;
const F = { body: 0, t: 1, on: 2, size: 3 } as const;
/** Slots: phase, ticks in it, round (0 to 2), wizards it is made for, ticks the yoke has been open, ticks he has stood, ticks everybody has been away, and down, the yoke's body plus one, seconds of who came when (per group), ferns so far, roots cut in all, line and its tick, roots cut this round, then the tick of each line's last time, roots and ferns. */
const S = { phase: 0, t: 1, round: 2, party: 3, open: 4, still: 5, away: 6, down: 7, body: 8, came: 9, ferns: 12, cut: 13, line: 14, lineAt: 15, cuts: 16, said: 17, roots: 17 + YOKE_SAYS.length, rest: 17 + YOKE_SAYS.length + MAX_ROOTS * R.size } as const;
/** The yoke's health and its most; per root where it is fast, how long it is and its health; per fern where it started. */
const A = { hp: 0, max: 1, roots: 2, ferns: 2 + MAX_ROOTS * 4 } as const;
/** Bodies of this fight: on their way in, in it, and running for the bell. */
const TAG = { none: 0, comes: 1, fights: 2, runs: 3 } as const;
/** `state` and `at`: the slots above; `tag`: per body, whether it came for this fight, plus 4 times its way in. */
export interface Yoke { state: Int32Array; at: Float64Array; tag: Uint8Array }
const newYoke = (): Yoke => ({ state: new Int32Array(S.rest + MAX_FERNS * F.size), at: new Float64Array(A.ferns + MAX_FERNS * 2), tag: new Uint8Array(MAX_BODIES) });

const rootSlot = (k: number): number => S.roots + k * R.size, fernSlot = (k: number): number => S.rest + k * F.size;
const by = (list: readonly number[], w: World): number => list[Math.max(0, Math.min(3, w.yoke!.state[S.party] - 1))];

export interface YokeRoot { k: number; is: number; /** Ticks at that. */ t: number; /** It can be cut now. */ taut: boolean; x: number; y: number; long: number; /** 0 to 1. */ hp: number }
export interface YokeFern { k: number; x: number; y: number; fromX: number; fromY: number; on: boolean; t: number; hp: number }
export interface YokeNow { phase: number; t: number; round: number; /** 0 to 1. */ hp: number; open: boolean; roots: YokeRoot[]; ferns: YokeFern[]; body: number; cut: number; line: number; lineT: number }
/** The fight, for whoever draws it, or null in a world without one. */
export function yokeNow(w: World): YokeNow | null {
  const q = w.yoke;
  if (!q) return null;
  const st = q.state, at = q.at, b = w.bodies, roots: YokeRoot[] = [], ferns: YokeFern[] = [];
  for (let k = 0; k < MAX_ROOTS; k++) {
    const s = rootSlot(k), a = A.roots + k * 4;
    if (st[s + R.is]) roots.push({ k, is: st[s + R.is], t: st[s + R.t], taut: st[s + R.taut] > 0, x: at[a], y: at[a + 1], long: at[a + 2], hp: at[a + 3] / rootHp(w) });
  }
  for (let k = 0; k < MAX_FERNS; k++) {
    const s = fernSlot(k), i = st[s + F.body] - 1;
    if (i >= 0 && b.arch[i] === ARCH.fern && b.kind[i] === KIND.enemy) ferns.push({ k, x: b.x[i], y: b.y[i], fromX: at[A.ferns + k * 2], fromY: at[A.ferns + k * 2 + 1], on: st[s + F.on] > 0, t: st[s + F.t], hp: b.hp[i] / b.maxHp[i] });
  }
  return { phase: st[S.phase], t: st[S.t], round: st[S.round], hp: at[A.max] ? at[A.hp] / at[A.max] : 1, open: yokeOpen(w), roots, ferns, body: st[S.body] - 1, cut: st[S.cut], line: st[S.line], lineT: w.clock[0] - st[S.lineAt] };
}
/** Where it is fought in this world, for whoever draws it. */
export const yokeSite = (w: World): YokeSite | undefined => (w.yoke ? w.mode.yokeAt?.(w) : undefined);
/** What Turid says now, for the box over her head. */
export function yokeLine(w: World): FolkLine | undefined {
  const st = w.yoke?.state, at = yokeSite(w)?.turid;
  if (!st || !at || !st[S.line] || w.clock[0] - st[S.lineAt] >= T(YOKE_TALK.stands)) return undefined;
  return { key: `yoke-${st[S.line]}-${st[S.lineAt]}`, who: 'Turid', text: YOKE_SAYS[st[S.line]], body: -1, at: [at.x, at.y] };
}
/** Does he sleep at his door, the yoke off him? */
export const yokeHome = (w: World): boolean => !!w.yoke && w.yoke.state[S.phase] === YOKE_PHASE.sleeps;
/** Is a round of it being fought (or the moment between two)? */
export const yokeOn = (w: World): boolean => !!w.yoke && w.yoke.state[S.phase] >= YOKE_PHASE.gathers && w.yoke.state[S.phase] <= YOKE_PHASE.lull;
/** Is it, with somebody there, standing or fallen? With everybody gone it waits in the yard, and the rules round about are the mode's own again. */
export function yokeHolds(w: World): boolean {
  const at = yokeOn(w) ? yokeSite(w) : undefined;
  if (at) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(w.bodies.x[s] - at.mid.x, w.bodies.y[s] - at.mid.y) < at.r + YOKE.leaves) return true;
  return false;
}
/** Can the yoke be hurt? */
export function yokeOpen(w: World): boolean {
  const st = w.yoke!.state;
  if (st[S.phase] !== YOKE_PHASE.fights) return false;
  if (st[S.round] === 2) return hung(w) && atDoor(w) && ferns(w) < YOKE.ferns.shut;
  return holding(w) === 0;
}
/** Roots that hold him, or are about to. */
function holding(w: World): number { let n = 0; for (let k = 0; k < MAX_ROOTS; k++) if (w.yoke!.state[rootSlot(k) + R.is]) n++; return n; }
/** Ferns on his legs. */
function ferns(w: World): number { let n = 0; for (let k = 0; k < MAX_FERNS; k++) if (w.yoke!.state[fernSlot(k) + F.body] && w.yoke!.state[fernSlot(k) + F.on]) n++; return n; }
const hung = (w: World): boolean => !!thingOf(w, THING.bell)?.fixed;
/** Has he come as near to his door as the last roots let him? */
const atDoor = (w: World): boolean => w.yoke!.state[S.ferns] > 0;
const rootHp = (w: World): number => YOKE.root * Math.sqrt(by(YOKE.party, w));
/** What the yoke has at the start of a round, and at its end. */
const cap = (w: World, round: number): number => (w.yoke!.at[A.max] * (3 - round)) / 3;

/** Does the fight wait for its bell to be hung up? */
export const yokeWantsHook = (w: World): boolean => !!w.yoke && w.yoke.state[S.phase] === YOKE_PHASE.fights && w.yoke.state[S.round] === 2 && !hung(w);

const stands = (w: World, s: number): boolean => !!w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && alive(w, s) && !w.bodies.downed[s];
/** Is a wizard on their feet within `d` u of a spot? */
function anyNear(w: World, p: Spot, d: number): boolean { for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && len(w.bodies.x[s] - p.x, w.bodies.y[s] - p.y) < d) return true; return false; }
/** The seat who stands nearest a spot, or -1. */
function nearestTo(w: World, p: Spot): number { let best = -1, bd = Infinity; for (let s = 0; s < MAX_SEATS; s++) { const d = stands(w, s) ? len(w.bodies.x[s] - p.x, w.bodies.y[s] - p.y) : Infinity; if (d < bd) { bd = d; best = s; } } return best; }
/** Does seat s count for the round? Whoever has left does not, unless nobody is at the keys at all. */
function counts(w: World, s: number): boolean { if (atKeys(w, s)) return true; for (let q = 0; q < MAX_SEATS; q++) if (atKeys(w, q)) return false; return !!w.seats.active[s]; }
function playedNear(w: World, p: Spot, d: number): boolean { for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && counts(w, s) && len(w.bodies.x[s] - p.x, w.bodies.y[s] - p.y) < d) return true; return false; }
function anyPlayedUp(w: World): boolean { for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && counts(w, s)) return true; return false; }
function say(w: World, line: number): void {
  const st = w.yoke!.state, c = w.clock[0];
  if (st[S.line] === line && c - st[S.lineAt] < T(YOKE_TALK.stands)) return;
  if (st[S.said + line] && c - st[S.said + line] < T(YOKE_TALK.again)) return;
  st[S.line] = line; st[S.lineAt] = c; st[S.said + line] = c + 1;
}
const note = (w: World, ev: number, x: number, y: number, amount = 1): void => {
  w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x, y, ev });
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x, y, amount, look: EL.earth });
};
const gone = (w: World, i: number, arch: number): void => { if (i >= 0 && w.bodies.arch[i] === arch && w.bodies.kind[i] === KIND.enemy) w.bodies.kind[i] = KIND.none; };

// ---- roots ----

/** Root k comes out of the yoke and goes down at (x, y). */
function takesHold(w: World, k: number, x: number, y: number, long: number, is: number = ROOT_IS.grows): void {
  const st = w.yoke!.state, at = w.yoke!.at, s = rootSlot(k), a = A.roots + k * 4;
  st.fill(0, s, s + R.size); st[s + R.is] = is;
  at[a] = x; at[a + 1] = y; at[a + 2] = long; at[a + 3] = rootHp(w);
}
function clearRoot(w: World, k: number): void {
  const st = w.yoke!.state, s = rootSlot(k);
  for (let q = 0; q < ROOT_BODIES; q++) gone(w, st[s + R.body + q] - 1, ARCH.yokeRoot);
  st.fill(0, s, s + R.size);
}
/** One takes hold again, behind him: he has to pull anew to tighten it. */
function regrow(w: World, site: YokeSite, ox: OxNow): void {
  let x = ox.chest[0] - cosTurns(ox.face) * YOKE.back, y = ox.chest[1] - sinTurns(ox.face) * YOKE.back;
  const d = len(x - site.mid.x, y - site.mid.y), far = Math.max(YOKE.out, Math.min(site.r - 4, d));
  if (d > 0.5) { x = site.mid.x + ((x - site.mid.x) / d) * far; y = site.mid.y + ((y - site.mid.y) / d) * far; }
  else { x = site.mid.x - cosTurns(ox.face) * far; y = site.mid.y - sinTurns(ox.face) * far; }
  takesHold(w, 0, x, y, Math.min(YOKE.long, Math.max(YOKE.short, len(x - ox.chest[0], y - ox.chest[1]) + 3)));
}
/** By which end of the yoke's beam root k goes to (x, y): the nearer one (1 his right, -1 his left), and straight behind him along the flank that faces the view, where it is seen. */
export function rootSide(ox: OxNow, k: number, x: number, y: number): 1 | -1 {
  const aside = (x - ox.chest[0]) * -sinTurns(ox.face) + (y - ox.chest[1]) * cosTurns(ox.face);
  return Math.abs(aside) > 2.5 ? (aside > 0 ? 1 : -1) : Math.abs(cosTurns(ox.face)) > 0.25 ? (cosTurns(ox.face) > 0 ? 1 : -1) : k % 2 ? -1 : 1;
}
/** Where root k, on its way from the yoke's beam to the ground at (x, y), is clear of him: past his hip when it goes back along his flank. */
export function rootFrom(ox: OxNow, k: number, x: number, y: number): [number, number] {
  const side = rootSide(ox, k, x, y), cx = ox.chest[0] + cosTurns(ox.face) - sinTurns(ox.face) * side * OX.r, cy = ox.chest[1] + sinTurns(ox.face) + cosTurns(ox.face) * side * OX.r, d = len(x - cx, y - cy);
  const bx = ox.middle[0] - ox.hind[0], by = ox.middle[1] - ox.hind[1], l = len(bx, by) || 1, hx = ox.hind[0] - (by / l) * side * (OX.r + 0.35), hy = ox.hind[1] + (bx / l) * side * (OX.r + 0.35);
  for (let u = 3; u < d; u += 0.5) if (segLen(cx + ((x - cx) * u) / d, cy + ((y - cy) * u) / d, ox.middle[0], ox.middle[1], ox.hind[0], ox.hind[1]) < OX.r + 0.1) return len(x - hx, y - hy) > 2 ? [hx, hy] : [x, y];
  for (let u = 0; u < d; u += 0.25) {
    const px = cx + ((x - cx) * u) / d, py = cy + ((y - cy) * u) / d;
    if (Math.min(segLen(px, py, cx, cy, ox.middle[0], ox.middle[1]), segLen(px, py, ox.middle[0], ox.middle[1], ox.hind[0], ox.hind[1])) > OX.r + 0.2) return [px, py];
  }
  return [x, y];
}
/** Taut roots can be hit: a few bodies along what is seen of each, which share its health, so that a wide spell counts once. */
function tickRoots(w: World, ox: OxNow): void {
  const { state: st, at } = w.yoke!, b = w.bodies, pulls = ox.does === OX_DOES.walks || ox.does === OX_DOES.strains;
  for (let k = 0; k < MAX_ROOTS; k++) {
    const s = rootSlot(k), a = A.roots + k * 4;
    if (!st[s + R.is]) continue;
    st[s + R.t]++;
    if (st[s + R.is] === ROOT_IS.grows && st[s + R.t] >= T(YOKE.grows)) { st[s + R.is] = ROOT_IS.holds; st[s + R.t] = 0; note(w, EV.rootHolds, at[a], at[a + 1], 0.9); }
    if (st[S.round] === 2) continue;
    witherThorns(w, (x1, y1, x2, y2) => nearRoot(at, a, ox, x1, y1, x2, y2));
    if (st[s + R.is] !== ROOT_IS.holds) continue;
    if (pulls && len(ox.chest[0] - at[a], ox.chest[1] - at[a + 1]) >= at[a + 2] - YOKE.taut) st[s + R.taut] = T(YOKE.slacks);
    else if (st[s + R.taut]) st[s + R.taut]--;
    // (what the last tick did to any of its bodies)
    let left = at[a + 3];
    for (let q = 0; q < ROOT_BODIES; q++) { const i = st[s + R.body + q] - 1; if (i >= 0 && b.arch[i] === ARCH.yokeRoot) left = Math.min(left, b.hp[i]); }
    at[a + 3] = left;
    if (left <= 0) { snaps(w, k, ox); continue; }
    if (!st[s + R.taut]) { for (let q = 0; q < ROOT_BODIES; q++) { gone(w, st[s + R.body + q] - 1, ARCH.yokeRoot); st[s + R.body + q] = 0; } continue; }
    say(w, SAYS.tight);
    const [fx, fy] = rootFrom(ox, k, at[a], at[a + 1]);
    for (let q = 0; q < ROOT_BODIES; q++) {
      const u = (q + 0.5) / ROOT_BODIES, x = fx + (at[a] - fx) * u, y = fy + (at[a + 1] - fy) * u;
      let i = st[s + R.body + q] - 1;
      if (i < 0) { i = spawnEnemy(w, ARCH.yokeRoot, x, y, { hp: rootHp(w) }); st[s + R.body + q] = i + 1; if (i < 0) continue; }
      b.x[i] = x; b.y[i] = y; b.hp[i] = left; still(w, i);
    }
  }
}
/** Do thorns from (x1, y1) to (x2, y2) hide the root in slot `a`, between him and where it is fast? */
const nearRoot = (at: Float64Array, a: number, ox: OxNow, x1: number, y1: number, x2: number, y2: number): boolean => segsApart(ox.chest[0], ox.chest[1], at[a], at[a + 1], x1, y1, x2, y2) < YOKE.thorns.root;
/** u between two short lines, near enough: their ends and middles tried against each other. */
function segsApart(ax: number, ay: number, bx: number, by: number, x1: number, y1: number, x2: number, y2: number): number {
  return Math.min(segLen(x1, y1, ax, ay, bx, by), segLen((x1 + x2) / 2, (y1 + y2) / 2, ax, ay, bx, by), segLen(x2, y2, ax, ay, bx, by));
}
/** May a boar's thorns come up from (x1, y1) to (x2, y2)? Not on him, not over a root, and never the whole yard full. */
function thornsMay(w: World, x1: number, y1: number, x2: number, y2: number): boolean {
  const ox = hasOx(w) ? oxNow(w) : null, { state: st, at } = w.yoke!;
  if (!ox) return true;
  if (countThorns(w) >= YOKE.thorns.most || segsApart(...ox.chest, ...ox.hind, x1, y1, x2, y2) < YOKE.thorns.him) return false;
  for (let k = 0; k < MAX_ROOTS; k++) if (st[rootSlot(k) + R.is] && nearRoot(at, A.roots + k * 4, ox, x1, y1, x2, y2)) return false;
  return true;
}
/** Nothing moves it or freezes it. */
function still(w: World, i: number): void { const b = w.bodies; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.frozen[i] = b.stun[i] = b.down[i] = 0; }
/** Root k is cut through: he stumbles ahead, over whoever stands there. */
function snaps(w: World, k: number, ox: OxNow): void {
  const { state: st, at } = w.yoke!, [x, y] = rootFrom(ox, k, at[A.roots + k * 4], at[A.roots + k * 4 + 1]);
  clearRoot(w, k);
  st[S.cut]++; st[S.cuts]++; st[S.open] = 0; st[S.still] = 0;
  note(w, EV.rootSnaps, x, y, 1.3);
  lurchOx(w);
  if (!holding(w)) say(w, SAYS.open);
}
/** Whoever stands before his chest as he stumbles is knocked over, once a time. */
function tramples(w: World, ox: OxNow): void {
  if (!oxLurches(w)) return;
  const b = w.bodies, ux = cosTurns(ox.face), uy = sinTurns(ox.face);
  for (let i = 0; i < MAX_BODIES; i++) {
    if (b.kind[i] === KIND.none || !alive(w, i) || (i < MAX_SEATS ? !stands(w, i) : b.kind[i] !== KIND.enemy || ARCHETYPES[b.arch[i]].passive) || carriedBy(w, i)?.kind === THING.bell && i >= MAX_SEATS) continue;
    const dx = b.x[i] - ox.chest[0], dy = b.y[i] - ox.chest[1], ahead = dx * ux + dy * uy;
    if (ahead < 0 || len(dx, dy) > OX.r + b.r[i] + 0.5 || w.clock[0] - b.lastHit[i] < T(0.5)) continue;
    const side = dx * -uy + dy * ux >= 0 ? 1 : -1, kx = ux * 0.5 - uy * side, ky = uy * 0.5 + ux * side, l = len(kx, ky);
    strike(w, w.yoke!.state[S.body] - 1, i, YOKE.lurch.hurts, YOKE.lurch.throws, kx / l, ky / l);
  }
}

// ---- ferns ----

/** Which leg each fern makes for: how far back on him (0 his middle, 1 his hind part), the side, and from how far behind that side it comes (turns): the last roots lie before them. */
const LEGS = [[1, 1, 0.1], [1, -1, 0.1], [0.3, 1, 0.03], [0.3, -1, 0.03], [1.2, 1, 0.19], [1.2, -1, 0.19]] as const;
/** The spot at his legs that fern k makes for, and which way it comes from. */
function legAt(ox: OxNow, k: number): [number, number, number, number] {
  const [back, side, behind] = LEGS[k], px = ox.middle[0] + (ox.hind[0] - ox.middle[0]) * back, py = ox.middle[1] + (ox.hind[1] - ox.middle[1]) * back;
  const dx = ox.chest[0] - ox.hind[0], dy = ox.chest[1] - ox.hind[1], l = len(dx, dy) || 1, ux = (-dy / l) * side, uy = (dx / l) * side;
  const c = cosTurns(behind), s = sinTurns(behind);
  return [px + ux * (OX.r + 0.35), py + uy * (OX.r + 0.35), ux * c - (dx / l) * s, uy * c - (dy / l) * s];
}
/** Where fern k comes out of the ground: away from him, as far as the yard goes. */
function fernFrom(ox: OxNow, site: YokeSite, k: number): [number, number] {
  const [lx, ly, ux, uy] = legAt(ox, k);
  let u: number = YOKE.ferns.from;
  while (u > 4 && len(lx + ux * u - site.mid.x, ly + uy * u - site.mid.y) > site.r - 3) u -= 0.5;
  return [lx + ux * u, ly + uy * u];
}
function tickFerns(w: World, site: YokeSite, ox: OxNow): void {
  const { state: st, at } = w.yoke!, b = w.bodies, every = T(by(YOKE.ferns.every, w)), pace = (by(YOKE.ferns.pace, w) * BODY.pace) / 60;
  if (st[S.ferns]++ % every === 0) for (let k = 0; k < by(YOKE.ferns.most, w); k++) {
    const n = Math.floor(st[S.ferns] / every), slot = (n + k) % by(YOKE.ferns.most, w), q = fernSlot(slot);
    if (st[q + F.body]) continue;
    const [x, y] = fernFrom(ox, site, slot), i = spawnEnemy(w, ARCH.fern, x, y, { hp: YOKE.fern * Math.sqrt(by(YOKE.party, w)) });
    if (i < 0) break;
    st[q + F.body] = i + 1; st[q + F.t] = st[q + F.on] = 0; at[A.ferns + slot * 2] = x; at[A.ferns + slot * 2 + 1] = y;
    break;
  }
  for (let k = 0; k < MAX_FERNS; k++) {
    const s = fernSlot(k), i = st[s + F.body] - 1;
    if (i < 0) continue;
    if (b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.fern || b.hp[i] <= 0) { st.fill(0, s, s + F.size); continue; }
    st[s + F.t]++;
    const [lx, ly] = legAt(ox, k), dx = lx - b.x[i], dy = ly - b.y[i], d = len(dx, dy), u = Math.min(d, b.frozen[i] ? 0 : pace * (1 - Math.min(1, b.chill[i])));
    if (d > 1e-6) { b.x[i] += (dx / d) * u; b.y[i] += (dy / d) * u; b.face[i] = atan2Turns(dy, dx); }
    st[s + F.on] = d - u < 0.3 ? 1 : 0;
    const f = b.frozen[i]; still(w, i); b.frozen[i] = f;
  }
}

// ---- who comes ----

/** As many as the round has come in from out of sight, the others' places made good after a while. */
function tickComes(w: World, site: YokeSite): void {
  const { state: st, tag } = w.yoke!, b = w.bodies, party = st[S.party];
  COMES[st[S.round]].forEach(({ arch, most, every, singly }, g) => {
    if (st[S.came + g] > 0) { st[S.came + g]--; return; }
    let n = 0;
    // (those of a fight elsewhere on the same land are no part of it)
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === arch && b.hp[i] > 0 && (tag[i] || len(b.x[i] - site.mid.x, b.y[i] - site.mid.y) < site.r + YOKE.counts)) n++;
    const p = Math.max(0, Math.min(3, party - 1)), want = singly ? Math.min(n + 1, most[p]) : most[p];
    if (n >= want) { st[S.came + g] = T(1); return; }
    st[S.came + g] = T(every[p]);
    for (; n < want; n++) {
      // (from both sides only against three or more)
      const way = party > 2 ? n % site.ways.length : 0, from = site.ways[way].from, i = spawnEnemy(w, arch, from.x + (n % 2) * 1.4, from.y + ((n % 3) - 1) * 1.5, { face: atan2Turns(site.mid.y - from.y, site.mid.x - from.x) });
      if (i < 0) return;
      tag[i] = TAG.comes + 4 * way;
      if (arch === ARCH.rootwalker) givePods(w, i, 2);
    }
  });
  const bell = thingOf(w, THING.bell), free = !!bell && bell.by < 0 && !bell.fixed;
  let runner = -1, rd = Infinity;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!tag[i]) continue;
    if (b.kind[i] !== KIND.enemy) { tag[i] = TAG.none; continue; }
    const way = tag[i] >> 2, is = tag[i] & 3, to = site.ways[way % site.ways.length].to;
    if (is === TAG.comes && (len(b.x[i] - to.x, b.y[i] - to.y) < 3 || anyNear(w, { x: b.x[i], y: b.y[i] }, 6) || b.hp[i] < b.maxHp[i])) tag[i] = TAG.fights + 4 * way;
    if (is === TAG.runs && !free && bell?.by !== i) tag[i] = TAG.fights + 4 * way;
    if (free && b.arch[i] === ARCH.swarmer && is !== TAG.comes) { const d = len(b.x[i] - bell.x, b.y[i] - bell.y); if (d < rd) { rd = d; runner = i; } }
  }
  if (runner >= 0) {
    tag[runner] = (tag[runner] & ~3) | TAG.runs;
    if (rd < YOKE.grabs && !b.down[runner] && !b.frozen[runner] && !b.stun[runner]) giveThing(w, bell!.k, runner);
  }
}
/** Whoever is on their way in, runs for the bell or has it: where to, and how fast. */
function goesTo(w: World, site: YokeSite, i: number): Rest | undefined {
  const tag = w.yoke?.tag[i] ?? 0, way = site.ways[(tag >> 2) % site.ways.length];
  if (!tag) return undefined;
  if (w.yoke!.state[S.phase] >= YOKE_PHASE.home) return [way.from.x, way.from.y, YOKE.runs];
  if ((tag & 3) === TAG.comes) return [way.to.x, way.to.y];
  if ((tag & 3) !== TAG.runs) return undefined;
  const bell = thingOf(w, THING.bell);
  return bell?.by === i ? [way.to.x, way.to.y, YOKE.runs] : bell ? [bell.x, bell.y, YOKE.runs] : undefined;
}

// ---- the rounds ----

/** The round is set out: nobody left of the one before, the yoke as whole as it was when the round began. */
function setOut(w: World, round: number, fresh: boolean): void {
  const { state: st, at, tag } = w.yoke!;
  let party = 0;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) party++;
  const share = at[A.max] ? at[A.hp] / at[A.max] : 1;
  st[S.party] = Math.max(1, party); at[A.max] = YOKE.hp * by(YOKE.party, w); at[A.hp] = fresh ? cap(w, round) : Math.min(cap(w, round), share * at[A.max]);
  for (let k = 0; k < MAX_ROOTS; k++) clearRoot(w, k);
  at.fill(0, A.roots, A.ferns);
  for (let k = 0; k < MAX_FERNS; k++) { gone(w, st[fernSlot(k) + F.body] - 1, ARCH.fern); st.fill(0, fernSlot(k), fernSlot(k) + F.size); }
  if (fresh) { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (tag[i]) { if (w.bodies.kind[i] === KIND.enemy) w.bodies.kind[i] = KIND.none; tag[i] = TAG.none; } clearBoarThorns(w); }
  st[S.round] = round; st[S.cuts] = st[S.open] = st[S.still] = st[S.away] = st[S.down] = st[S.ferns] = 0;
  st.fill(0, S.said, S.said + YOKE_SAYS.length);
  // (whoever comes first is let take a breath, but not in the last round's place)
  st[S.came] = T(round === 1 ? 1 : 5); st[S.came + 1] = T(8); st[S.came + 2] = 0;
}
function to(w: World, phase: number): void { w.yoke!.state[S.phase] = phase; w.yoke!.state[S.t] = 0; }

/** The round begins, with him in the middle of the yard. */
function begins(w: World, site: YokeSite): void {
  const st = w.yoke!.state, n = by(YOKE.roots, w);
  to(w, YOKE_PHASE.fights);
  if (st[S.round] === 0) {
    const ox = oxNow(w)!;
    for (let k = 0; k < n; k++) {
      // (east and west first: a bell put down across the yard tightens the other)
      const a = [0, 0.5, 0.25, 0.75][k], x = site.mid.x + cosTurns(a) * YOKE.far, y = site.mid.y + sinTurns(a) * YOKE.far;
      takesHold(w, k, x, y, Math.max(YOKE.long, len(ox.chest[0] - x, ox.chest[1] - y) + 1));
    }
    say(w, SAYS.bell);
  } else if (st[S.round] === 1) say(w, SAYS.walk);
  else {
    // to either side of where they hold him, so that nothing lies between him and the yard
    const out = atan2Turns(site.mid.y - site.held.y, site.mid.x - site.held.x);
    for (let k = 0; k < YOKE.last; k++) { const a = out + (k % 2 ? 1 : -1) * (k < 2 ? 0.24 : 0.17), u = YOKE.short3 + (k < 2 ? 0 : 1.5); takesHold(w, k, site.held.x + cosTurns(a) * u, site.held.y + sinTurns(a) * u, 0, ROOT_IS.bars); }
    say(w, SAYS.hook);
  }
}

/**
 * Between two rounds: the world stands still while he bellows and the cut roots tear out of the ground (moment.ts), and as it goes on
 * he shakes himself once. Seen already, or with a wizard far off, the round waits YOKE.lull instead while he shakes.
 * why: design/2026-12-29-the-fight-stands-still
 */
function roundTurns(w: World): void {
  const stood = momentNow(w, w.yoke!.state[S.round] ? 'uproots' : 'stirs', oxNow(w)!.bodies[0]);
  if (stood) { const [x, y] = oxNow(w)!.chest; w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x, y, ev: EV.bellow }); }
  to(w, YOKE_PHASE.lull);
  w.yoke!.state[S.line] = 0; // (what she called was for the round that is over)
  if (stood) w.yoke!.state[S.t] = T(YOKE.lull - OX.shakes);
  shakeOx(w, stood ? OX.shakes : YOKE.lull);
}
/** Where the roots of the round just won went down: they lie cut in the ground until the next begins. */
export function rootsCut(w: World): Spot[] {
  const at = w.yoke!.at, cut: Spot[] = [];
  for (let k = 0; k < MAX_ROOTS; k++) { const a = A.roots + k * 4; if (at[a + 2] > 0) cut.push({ x: at[a], y: at[a + 1] }); }
  return cut;
}

/** The bell is hung on its hook by seat i, if they have it, stand there and the fight wants it. */
export function byYokeHook(w: World, site: YokeSite, i: number): boolean {
  return yokeWantsHook(w) && carriedBy(w, i)?.kind === THING.bell && len(w.bodies.x[i] - site.hook.x, w.bodies.y[i] - site.hook.y) < YOKE.hangs;
}
export function hangBell(w: World, site: YokeSite, i: number): void { moveThing(w, carriedBy(w, i)!.k, site.hook.x, site.hook.y, true); }

/** The same round afresh: they walked away, or all fell. A bell that hung comes off its hook. */
function startsOver(w: World, site: YokeSite): void {
  setOut(w, w.yoke!.state[S.round], true);
  const bell = thingOf(w, THING.bell);
  if (bell && (bell.fixed || bell.by >= MAX_SEATS)) moveThing(w, bell.k, bell.fixed ? site.hook.x : bell.x, bell.fixed ? site.hook.y + 2 : bell.y);
  to(w, YOKE_PHASE.gathers);
}
/** Round `round` (0 to 2) from its beginning, wherever the fight was: for its checkpoints. */
export function startYoke(w: World, site: YokeSite, round: number): void { setOut(w, round, true); w.yoke!.at[A.hp] = cap(w, round); startsOver(w, site); }
/** For a save: the round he is at + 1, or that he sleeps at his door, and whether she has said her last and given what she had. */
export const yokeKept = (w: World): Kept => {
  const st = w.yoke!.state, p = st[S.phase], gives = st[S.line] === SAYS.gift && w.clock[0] - st[S.lineAt] <= T(YOKE_TALK.hands);
  return { home: +(p >= YOKE_PHASE.home), round: p > YOKE_PHASE.waits && p < YOKE_PHASE.home ? st[S.round] + 1 : 0, small: st[S.said + SAYS.small], gift: +(!!st[S.said + SAYS.gift] && !gives) };
};
export function yokeHad(w: World, site: YokeSite, had: (name: string) => number): void {
  const st = w.yoke!.state;
  if (had('round') && !had('home')) startYoke(w, site, Math.min(2, had('round') - 1));
  if (!had('home')) return;
  st[S.phase] = YOKE_PHASE.sleeps; st[S.t] = T(600); st[S.said + SAYS.late] = 1; st[S.said + SAYS.small] = +(had('small') > 0); st[S.said + SAYS.gift] = +(had('gift') > 0);
}
/** It has not begun: he follows his bell. */
export function resetYoke(w: World): void {
  const q = w.yoke!;
  for (let k = 0; k < MAX_ROOTS; k++) clearRoot(w, k);
  gone(w, q.state[S.body] - 1, ARCH.yoke);
  q.state.fill(0); q.at.fill(0); q.tag.fill(0);
}

function director(w: World, site: YokeSite, { ready, asked, gives }: YokeRules): void {
  const { state: st, at, tag } = w.yoke!, b = w.bodies, ox = hasOx(w) ? oxNow(w) : null;
  st[S.t]++;
  if (!ox) return;
  const phase = st[S.phase];
  if (phase === YOKE_PHASE.waits) {
    if (asked) { /* she has asked already, somewhere else */ }
    else if (anyNear(w, site.turid, 12) && !st[S.said + SAYS.asks]) say(w, SAYS.asks);
    else if (st[S.line] === SAYS.asks && w.clock[0] - st[S.lineAt] > T(5) && !st[S.said + SAYS.small]) say(w, SAYS.small);
    if (!(ready?.(w) ?? true) || len(ox.chest[0] - site.mid.x, ox.chest[1] - site.mid.y) > site.r - 4 || !anyNear(w, site.mid, site.r)) return;
    setOut(w, 0, true); to(w, YOKE_PHASE.gathers); say(w, SAYS.small);
    return;
  }
  if (phase >= YOKE_PHASE.home) {
    // those who are left run back where they came from, and are gone once out of sight
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (tag[i]) { const f = site.ways[(tag[i] >> 2) % site.ways.length].from; if (b.kind[i] !== KIND.enemy || len(b.x[i] - f.x, b.y[i] - f.y) < 3) { gone(w, i, b.arch[i]); tag[i] = TAG.none; } }
    if (phase === YOKE_PHASE.home && (len(ox.chest[0] - site.door.x, ox.chest[1] - site.door.y) < 1.3 || (st[S.t] > T(3) && ox.does === OX_DOES.stands) || st[S.t] > T(20))) { to(w, YOKE_PHASE.sleeps); say(w, SAYS.late); }
    if (phase === YOKE_PHASE.sleeps && st[S.t] > T(YOKE_TALK.stands + 1) && !st[S.said + SAYS.small] && anyNear(w, site.turid, YOKE_TALK.near)) say(w, SAYS.small);
    // (the last thing she says, once she has said that and somebody is with her: the stone that woke all of it)
    if (gives && phase === YOKE_PHASE.sleeps) {
      if (!st[S.said + SAYS.gift]) { if (st[S.said + SAYS.small] && w.clock[0] - st[S.lineAt] > T(YOKE_TALK.stands + 0.6) && anyNear(w, site.turid, YOKE_TALK.near)) say(w, SAYS.gift); }
      else if (st[S.line] === SAYS.gift && w.clock[0] - st[S.lineAt] === T(YOKE_TALK.hands)) gives(w, nearestTo(w, site.turid));
    }
    return;
  }
  // walked away, or all fallen there: the round starts over
  st[S.away] = playedNear(w, site.mid, site.r + YOKE.leaves) ? 0 : st[S.away] + 1;
  st[S.down] = yokeHolds(w) && (allDown(w) || !anyPlayedUp(w)) ? st[S.down] + 1 : 0;
  if (st[S.down] > T(YOKE.down)) { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.downed[s]) getUp(w, s, 1); forgetFalls(w); startsOver(w, site); return; }
  if (st[S.away] === T(YOKE.away)) { startsOver(w, site); st[S.away] = T(YOKE.away); return; }
  // the yoke's own body: always where his neck is, and with no more health lost than it was open for
  let y = st[S.body] - 1;
  if (y < 0 || b.arch[y] !== ARCH.yoke || b.kind[y] !== KIND.enemy) { y = spawnEnemy(w, ARCH.yoke, ox.chest[0], ox.chest[1], { hp: at[A.max] }); st[S.body] = y + 1; }
  else if (yokeOpen(w)) at[A.hp] = Math.max(0, Math.min(at[A.hp], b.hp[y]));
  if (phase === YOKE_PHASE.gathers) { if (anyNear(w, site.mid, site.r) && len(ox.chest[0] - site.mid.x, ox.chest[1] - site.mid.y) < 2.5) begins(w, site); }
  else if (phase === YOKE_PHASE.lull) { if (st[S.t] >= T(YOKE.lull)) { setOut(w, st[S.round] + 1, false); begins(w, site); } }
  else fights(w, site, ox);
  if (y >= 0) { b.x[y] = ox.chest[0]; b.y[y] = ox.chest[1]; b.face[y] = ox.face; b.maxHp[y] = at[A.max]; b.hp[y] = Math.max(1, at[A.hp]); if (!yokeOpen(w)) b.burn[y] = 0; still(w, y); }
}

function fights(w: World, site: YokeSite, ox: OxNow): void {
  const { state: st, at } = w.yoke!, round = st[S.round];
  tickComes(w, site);
  tickRoots(w, ox);
  const held = holding(w), end = cap(w, round + 1);
  if (round < 2) {
    if (held) { at[A.hp] = Math.min(cap(w, round), at[A.hp] + (at[A.max] * YOKE.heals) / 60); st[S.open] = 0; }
    else st[S.open]++;
    st[S.still] = ox.does === OX_DOES.walks || ox.does === OX_DOES.backs ? 0 : st[S.still] + 1;
    if (round === 0 && !held && st[S.open] > T(YOKE.again)) regrow(w, site, ox);
    if (round === 1 && !held && st[S.still] > T(YOKE.stands) && (!st[S.cuts] || st[S.open] > T(YOKE.again))) { regrow(w, site, ox); say(w, SAYS.walk); }
    if (round === 1 && ox.does === OX_DOES.strains && !held && len(ox.chest[0] - site.mid.x, ox.chest[1] - site.mid.y) < site.r + YOKE.leash - 0.5) say(w, SAYS.thorns);
    // (nobody has got it yet: she says it again)
    if (held && st[S.t] % T(20) === 0 && !anyTaut(w)) say(w, SAYS.bell);
  } else if (!hung(w)) { if (st[S.t] % T(16) === 0) say(w, SAYS.hook); }
  else {
    if (!atDoor(w) && len(ox.chest[0] - site.held.x, ox.chest[1] - site.held.y) < 1) {
      for (let k = 0; k < YOKE.last; k++) { const a = A.roots + k * 4; st[rootSlot(k) + R.is] = ROOT_IS.holds; st[rootSlot(k) + R.t] = 0; at[a + 2] = len(site.held.x - at[a], site.held.y - at[a + 1]) + YOKE.reach; }
      note(w, EV.rootHolds, ox.chest[0], ox.chest[1], 1.2); say(w, SAYS.open);
      st[S.ferns] = 1;
    }
    if (atDoor(w)) { tickFerns(w, site, ox); if (ferns(w) >= YOKE.ferns.shut) say(w, SAYS.ferns); }
  }
  if (at[A.hp] > Math.max(1, end)) return; // (its body never falls below 1: mode.ts spares)
  at[A.hp] = end;
  if (round < 2) { for (let k = 0; k < MAX_ROOTS; k++) clearRoot(w, k); roundTurns(w); return; }
  cracks(w);
}
const anyTaut = (w: World): boolean => { for (let k = 0; k < MAX_ROOTS; k++) if (w.yoke!.state[rootSlot(k) + R.taut]) return true; return false; };

/** The yoke breaks in two. What it woke lies down, the others run, and he goes in at his door. */
function cracks(w: World): void {
  const { state: st, tag } = w.yoke!, b = w.bodies, ox = oxNow(w)!;
  for (let k = 0; k < MAX_ROOTS; k++) clearRoot(w, k);
  for (let k = 0; k < MAX_FERNS; k++) { const i = st[fernSlot(k) + F.body] - 1; if (i >= 0 && b.arch[i] === ARCH.fern && b.kind[i] === KIND.enemy) b.hp[i] = 0; st.fill(0, fernSlot(k), fernSlot(k) + F.size); }
  gone(w, st[S.body] - 1, ARCH.yoke); st[S.body] = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && (b.arch[i] === ARCH.rootwalker || b.arch[i] === ARCH.rootling || b.arch[i] === ARCH.pod)) { if (b.arch[i] === ARCH.rootwalker) givePods(w, i, 0); b.hp[i] = 0; tag[i] = TAG.none; }
  clearBoarThorns(w);
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.downed[s]) getUp(w, s, 0.5);
  forgetFalls(w);
  note(w, EV.yokeCracks, ox.chest[0], ox.chest[1], 2.4);
  to(w, YOKE_PHASE.home);
}

/** Where the roots let his chest go: no further from any than it is long, nor out of the yard (or than it already is). */
function heldTo(w: World, site: YokeSite, x: number, y: number, nx: number, ny: number): readonly [number, number] | undefined {
  const { state: st, at } = w.yoke!;
  let moved = false;
  for (let pass = 0; pass < 3; pass++) for (let k = 0; k < MAX_ROOTS; k++) {
    if (st[rootSlot(k) + R.is] !== ROOT_IS.holds) continue;
    const a = A.roots + k * 4, most = Math.max(at[a + 2], len(x - at[a], y - at[a + 1])), d = len(nx - at[a], ny - at[a + 1]);
    if (d <= most) continue;
    nx = at[a] + ((nx - at[a]) / d) * most; ny = at[a + 1] + ((ny - at[a + 1]) / d) * most; moved = true;
  }
  const m = site.mid, most = Math.max(site.r + YOKE.leash, len(x - m.x, y - m.y)), d = len(nx - m.x, ny - m.y);
  if (d > most) { nx = m.x + ((nx - m.x) / d) * most; ny = m.y + ((ny - m.y) / d) * most; moved = true; }
  return moved ? [nx, ny] : undefined;
}
/** What he does instead of following his bell. */
function bids(w: World, site: YokeSite): { to?: readonly [number, number]; lies?: boolean } | undefined {
  const st = w.yoke!.state;
  switch (st[S.phase]) {
    case YOKE_PHASE.gathers: return { to: [site.mid.x, site.mid.y] };
    case YOKE_PHASE.lull: return {};
    case YOKE_PHASE.home: return { to: [site.door.x, site.door.y] };
    case YOKE_PHASE.sleeps: return { lies: true };
    case YOKE_PHASE.fights: return st[S.round] === 2 && hung(w) ? { to: atDoor(w) ? [site.door.x, site.door.y] : [site.held.x, site.held.y] } : undefined;
    default: return undefined;
  }
}

/** Is nobody left in the yard who came there for something else? */
export function yardClear(w: World, site: YokeSite): boolean {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && alive(w, i) && len(b.x[i] - site.mid.x, b.y[i] - site.mid.y) < site.r + 4) return false;
  return true;
}
export interface YokeRules {
  /** May it begin, once he and they are in the yard? */
  readonly ready?: (w: World) => boolean;
  /** Only worlds of the mode for which this holds have it. */
  readonly when?: (w: World) => boolean;
  /** What she gives the party once he sleeps at his door goes to seat `to`, or -1 where nobody stands. She says so just before. */
  readonly gives?: (w: World, to: number) => void;
  /** Turid has asked about her ox before they come to the yard. */
  readonly asked?: boolean;
}
/** A mode with the fight in it, at `site`. It goes inside withOx and withCarry. */
export function withYoke(m: Mode, site: (w: World) => YokeSite, rules: YokeRules = {}): Mode {
  const mine = (w: World, i: number): boolean => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.yoke;
  return {
    ...m,
    yokeAt: site,
    thornsMay: (w, x1, y1, x2, y2) => !(w.yoke && yokeOn(w)) || thornsMay(w, x1, y1, x2, y2),
    state: (w, opts) => { m.state?.(w, opts); if (rules.when?.(w) ?? true) w.yoke = newYoke(); },
    director: (w) => { m.director(w); if (w.yoke) director(w, site(w), rules); },
    late: (w) => { m.late?.(w); if (w.yoke && yokeOn(w) && hasOx(w)) tramples(w, oxNow(w)!); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.yoke ? [w.yoke] : [])],
    ox: { bids: (w) => (w.yoke ? bids(w, site(w)) : undefined), held: (w, x, y, nx, ny) => (w.yoke && yokeOn(w) ? heldTo(w, site(w), x, y, nx, ny) : undefined), keeps: (w) => (w.yoke && yokeOn(w) ? YOKE.keeps : undefined), steady: (w) => !!w.yoke && yokeOn(w) },
    enemies: { ...m.enemies, restAt: (w, i) => (w.yoke ? goesTo(w, site(w), i) : undefined) ?? m.enemies?.restAt?.(w, i) },
    unhurt: (w, i) => (!!w.yoke && mine(w, i) && !yokeOpen(w)) || (m.unhurt?.(w, i) ?? false),
    struck: (w, src, t, o) => (w.yoke && mine(w, t) && !yokeOpen(w) ? 'skip' : m.struck?.(w, src, t, o)),
    spares: (w, i) => mine(w, i) || (m.spares?.(w, i) ?? false),
    onSpawn: (w, i) => { if (w.yoke) w.yoke.tag[i] = 0; m.onSpawn?.(w, i); },
  };
}
