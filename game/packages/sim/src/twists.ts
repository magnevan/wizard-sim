/**
 * Trials of what else a fight can be about, each in rated fights of its own (Challenge.twist; challenge.ts runs them): in all of them,
 * keeping away and running circles until everybody is in one ball isn't enough, each time for another reason.
 *
 *   kegs     goblins with a lit keg of powder, faster than a wizard on foot. Killed or close, it goes off, on goblins as on wizards.
 *   bones    the dead get up again where they fell for as long as a necromancer stands. With the last of them gone they all drop.
 *   stone    the fight is won by standing near a stone until it is charged, not by beating who comes: they never stop coming.
 *   hedge    a ring of thorns that closes in on everybody until the shaman who sings to it is beaten.
 *   motes    runes hardly come back by themselves: whoever falls leaves some on the ground for a while, to be fetched.
 *   volleys  the archers shoot together, high, at marked places: where you are, where you are going, or all round you.
 *   might    the spells and blows of a wizard within a ring on the ground hit harder. In some fights the ring goes on to the next of its places every so often.
 *
 * All of its state is in w.twist. The drawing of it is view3d/twists.ts. why: design/2027-01-01-six-fights-with-a-rule-of-their-own
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { canAct } from './cast';
import { WALL } from './compile';
import { BODY, CASTERS, RUNES, T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { burstPot } from './jobs';
import { blowMine } from './mine';
import { postWants } from './post';
import { spawnEnemy } from './spawn';
import { THORNS, putThorns } from './thorns';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { walkOf } from './walls';
import { firstFoe, KIND, MAX_BODIES, MAX_SEATS, WILD, alive, runeMax, type World } from './world';

export const TWISTS = ['kegs', 'bones', 'stone', 'hedge', 'motes', 'volleys', 'push', 'might'] as const;
export type TwistKind = (typeof TWISTS)[number];
/** Has this fight that rule? */
export const hasTwist = (w: World, kind: TwistKind): boolean => !!w.twist && (w.twist.n[N.rules] & (1 << TWISTS.indexOf(kind))) !== 0;
/**
 * What `n` holds: which of TWISTS, a bit each. The stone's ticks of charge, ticks since the last group once all its own have come, and groups sent. The ring's radius in hundredths of a u, ticks since
 * its last step, and the wall slot of its first piece (the others are below it). Ticks until the next volley, and how many there were. The ticks that charge the stone, and hundredths of your regen there. Whether the hedge has nobody left to hold in (1).
 * Ticks until the ring of might goes on (0: it stays), and which of its places it is at.
 */
export const N = { rules: 0, charge: 1, waited: 2, sent: 3, ring: 4, still: 5, slot: 6, volley: 7, shot: 8, needs: 9, runes: 10, open: 11, goes: 12, place: 13 } as const;

export const TWIST = {
  /** u/s a keg runs at; u from a wizard at which its fuse is short, and s it then has; how far it reaches, u, and how hard, times one Fire rune. */
  keg: { runs: 6.3, lights: 2.6, fuse: 0.75, reach: 2.7, harm: 5 },
  /** s a necromancer calls for, and rests between two; s bones lie before they can be called; s it takes them to climb out; the share of their health they come back with; and the most dead on their feet at once. */
  bones: { calls: 1.1, rests: 1.6, lies: 2, climbs: 1.5, health: 0.7, most: 9 },
  /** u round the stone that counts, and × your regen there; s of standing there that charge it; s between two groups once all of the fight's own have come, and the most enemies there may be for one to come. */
  stone: { near: 4.5, runes: 2, needs: 30, every: 8, most: 13 },
  /** u from the middle to the ring at first and at the last; u it comes in at a time, and the s between; s until a piece that was burnt grows again. Of a shaman outside it (Challenge.outside): times his health, u from which he and his guards notice a wizard; and s it takes who comes to crawl out of it. */
  hedge: { from: 12.5, to: 4.5, step: 0.5, every: 2.2, again: 14, sings: 5, sees: 9, crawls: 1.1 },
  /** Runes a second that come back by themselves; s a mote lies there; u from which it comes to a wizard; and the health of an enemy for each one it leaves. */
  motes: { regen: 0.15, lies: 12, near: 1.9, per: 70, most: 4 },
  /** × RUNES.regen of a push without a light; u from which a light is taken; by its size, × RUNES.regen with it, and s it lasts; and u from which who keeps a place at one notices a wizard, and who near him does then. */
  push: { runes: 0.7, near: 1.9, light: { small: [2, 10], great: [4, 15] }, sees: 9, with: 8 },
  /** u from the middle of a ring of might that are within it; × the harm an enemy takes from a wizard there; and s before it goes on that its next place shows. */
  might: { near: 3, harm: 2.5, shows: 4 },
  /** s to the first volley, between two, and from the marks to the arrows; how wide a mark is, u; what one does and how hard it shoves. */
  volleys: { first: 2.5, every: 3.6, falls: 1.8, wide: 1.6, damage: 20, knock: 3 },
} as const;

/** What lies at a place for a while. */
export const SPOT = { none: 0, mote: 1, bones: 2, mark: 3, light: 4, ring: 5 } as const;
export const SPOTS = 64;

/**
 * `n`: numbers of the fight's own (N); `gap`: per piece of the ring, ticks since it was burnt. Per body: `has` a keg (1); `t` ticks of its fuse, or of a necromancer's call (below 0: of his rest); `of` the spot he calls, plus one (of who keeps a place outside the hedge or along a push: 1; of who has left one outside the hedge: 2);
 * and who it was a tick ago (`was`: its archetype, 0 for nobody) and where. Per spot: what lies there, its ticks, and of which archetype or element (a light: 1, or 2 for a great one). Per seat: ticks
 * that `lit` lasts, and which light it is of.
 */
export interface Twist {
  n: Int32Array; mid: Float64Array; gap: Int32Array;
  has: Uint8Array; t: Int32Array; of: Uint8Array; was: Uint8Array; px: Float64Array; py: Float64Array;
  kind: Uint8Array; st: Int32Array; what: Uint8Array; x: Float64Array; y: Float64Array;
  lit: Int32Array; glow: Uint8Array;
}
export const newTwist = (): Twist => ({
  n: new Int32Array(14), mid: new Float64Array(2), gap: new Int32Array(PIECES),
  has: new Uint8Array(MAX_BODIES), t: new Int32Array(MAX_BODIES), of: new Uint8Array(MAX_BODIES), was: new Uint8Array(MAX_BODIES), px: new Float64Array(MAX_BODIES), py: new Float64Array(MAX_BODIES),
  kind: new Uint8Array(SPOTS), st: new Int32Array(SPOTS), what: new Uint8Array(SPOTS), x: new Float64Array(SPOTS), y: new Float64Array(SPOTS),
  lit: new Int32Array(MAX_SEATS), glow: new Uint8Array(MAX_SEATS),
});

/** Slot i is somebody else's now (Mode.onSpawn). */
export function forgetTwist(w: World, i: number): void { const q = w.twist; if (q) q.has[i] = q.t[i] = q.of[i] = q.was[i] = 0; }

const foe = (w: World, i: number, arch: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0;
export const isDead = (arch: number): boolean => arch === ARCH.skeleton || arch === ARCH.deadKnight;
const standing = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
/** The nearest wizard on their feet; `e`: with room for a rune of that element. */
function nearestWizard(w: World, x: number, y: number, e = 0): [seat: number, d: number] {
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) { const d = standing(w, s) && (!e || w.seats.runes[s * N_EL + e - 1] < runeMax(w, s, e)) ? len(w.bodies.x[s] - x, w.bodies.y[s] - y) : Infinity; if (d < bd) { bd = d; best = s; } }
  return [best, bd];
}
function some(w: World, arch: number): number { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (foe(w, i, arch)) n++; return n; }

/** The dead who can be called up, as a fight's rule (Twist) or a caster's trade (trades.ts) keeps them: what lies where, and per body its ticks and the spot it calls. */
export type Calling = { readonly [k in keyof typeof TWIST.bones]: number };
export type Bones = Pick<Twist, 'kind' | 'st' | 'what' | 'x' | 'y' | 't' | 'of'>;
/** Something at (x, y) from now on; the oldest makes way when there is no room. */
export function lay(w: World, kind: number, x: number, y: number, what: number, q: Omit<Bones, 't' | 'of'> = w.twist!): void {
  let k = q.kind.indexOf(0);
  if (k < 0) { k = 0; for (let j = 1; j < SPOTS; j++) if (q.st[j] > q.st[k]) k = j; }
  q.kind[k] = kind; q.st[k] = 0; q.what[k] = what; q.x[k] = x; q.y[k] = y;
}

/** The fight is laid out round (x, y). `slot`: the last wall slot that is free for thorns. */
export function beginTwist(w: World, kinds: readonly TwistKind[], x: number, y: number, slot: number, stone: { readonly needs: number; readonly runes: number } = TWIST.stone): void {
  const q = w.twist!;
  q.mid[0] = x; q.mid[1] = y; q.n[N.rules] = kinds.reduce((bits, kind) => bits | (1 << TWISTS.indexOf(kind)), 0);
  q.n[N.needs] = T(stone.needs); q.n[N.runes] = Math.round(stone.runes * 100);
  if (hasTwist(w, 'volleys')) q.n[N.volley] = T(TWIST.volleys.first);
  if (hasTwist(w, 'hedge')) { q.n[N.ring] = Math.round(TWIST.hedge.from * 100); q.n[N.slot] = slot; for (let k = 0; k < PIECES; k++) putThorns(w, slot - k, pieceAt(w, k)); }
}

// ---- the hedge -----------------------------------------------------------------------------------------------------------

/** Pieces in the ring: no longer than a piece of any hedge while it is widest. */
export const PIECES = Math.ceil((2 * Math.PI * TWIST.hedge.from) / THORNS.piece);
function pieceAt(w: World, k: number): { x1: number; y1: number; x2: number; y2: number } {
  const q = w.twist!, r = q.n[N.ring] / 100, at = (n: number): [number, number] => [q.mid[0] + cosTurns(n / PIECES) * r, q.mid[1] + sinTurns(n / PIECES) * r], [x1, y1] = at(k), [x2, y2] = at(k + 1);
  return { x1, y1, x2, y2 };
}
const grows = (w: World, k: number): boolean => w.walls.type[k] === WALL.rock && w.walls.owner[k] === WILD;

function tickHedge(w: World): void {
  const q = w.twist!, b = w.bodies, wl = w.walls, h = TWIST.hedge;
  if (!some(w, ARCH.shaman) || q.n[N.open]) { // nobody sings to it, or nobody is left in it to fight: it withers
    for (let k = 0; k < PIECES; k++) if (grows(w, q.n[N.slot] - k)) wl.type[q.n[N.slot] - k] = 0;
    return;
  }
  // (what was burnt or cut down: its slot is empty, and `gap` counts the ticks)
  for (let k = 0; k < PIECES; k++) {
    const slot = q.n[N.slot] - k;
    if (grows(w, slot)) { q.gap[k] = 0; continue; }
    if (++q.gap[k] < T(h.again) || wl.type[slot] || wl.charge[slot] > 0) continue;
    const p = pieceAt(w, k), mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2;
    if (!b.kind.some((kind, i) => kind !== KIND.none && alive(w, i) && len(b.x[i] - mx, b.y[i] - my) < 2.2)) putThorns(w, slot, p);
  }
  if (q.n[N.ring] <= h.to * 100 || ++q.n[N.still] < T(h.every)) return;
  q.n[N.still] = 0; q.n[N.ring] -= Math.round(h.step * 100);
  for (let k = 0; k < PIECES; k++) { const slot = q.n[N.slot] - k; if (grows(w, slot)) { const p = pieceAt(w, k); wl.x1[slot] = p.x1; wl.y1[slot] = p.y1; wl.x2[slot] = p.x2; wl.y2[slot] = p.y2; } }
  // (whoever stood at a piece of it is carried in with that)
  const r = q.n[N.ring] / 100;
  for (let i = 0; i < MAX_BODIES; i++) {
    if (b.kind[i] === KIND.none) continue;
    const dx = b.x[i] - q.mid[0], dy = b.y[i] - q.mid[1], d = len(dx, dy), most = r * cosTurns(0.5 / PIECES) - b.r[i] - 0.45;
    if (d > most && d < r + h.step && grows(w, q.n[N.slot] - (Math.floor(atan2Turns(dy, dx) * PIECES + PIECES) % PIECES))) { b.x[i] = q.mid[0] + (dx / d) * most; b.y[i] = q.mid[1] + (dy / d) * most; }
  }
}

/** Those of the first group who stand outside the ring keep their places, and the shaman among them is sturdy. */
export function postOutside(w: World): void {
  const q = w.twist!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || len(b.x[i] - q.mid[0], b.y[i] - q.mid[1]) < TWIST.hedge.from + 1) continue;
    q.of[i] = 1;
    if (b.arch[i] === ARCH.shaman) b.hp[i] = b.maxHp[i] = b.maxHp[i] * TWIST.hedge.sings;
  }
}
const posted = (w: World, i: number): boolean => w.twist!.of[i] === 1 && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
/** Does enemy i keep a place outside the hedge? */
export const keepsPost = (w: World, i: number): boolean => !!w.twist && (hasTwist(w, 'hedge') || hasTwist(w, 'push')) && posted(w, i);
/** Once a tick for a hedge whose shaman is outside. `all`: everybody who comes later has come. True: nobody more needs to come, as the shaman is down. */
export function tickOutside(w: World, all: boolean): boolean {
  const q = w.twist!, b = w.bodies;
  const sings = some(w, ARCH.shaman) > 0;
  let wakes = !sings, inside = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (posted(w, i)) wakes ||= b.hp[i] < b.maxHp[i] || nearestWizard(w, b.x[i], b.y[i])[1] < TWIST.hedge.sees;
    else if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && q.of[i] !== 2) inside++;
  }
  if (wakes) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (posted(w, i)) q.of[i] = 2;
  if (all && !inside) q.n[N.open] = 1;
  return !sings;
}
/** Where the k-th of n crawls out of the thorns, side by side: where the nearest wizard is farthest. */
export function outOfThorns(w: World, k: number, n: number): [x: number, y: number] {
  const q = w.twist!, r = q.n[N.ring] / 100 - 1;
  let at = 0, most = -1;
  for (let e = 0; e < 16; e++) { const d = nearestWizard(w, q.mid[0] + cosTurns(e / 16) * r, q.mid[1] + sinTurns(e / 16) * r)[1]; if (d > most) { most = d; at = e / 16; } }
  const a = at + ((k - (n - 1) / 2) * 1.5) / (2 * Math.PI * r);
  return [q.mid[0] + cosTurns(a) * r, q.mid[1] + sinTurns(a) * r];
}

// ---- a push along a road -------------------------------------------------------------------------------------------------

/** The lights lie there, and who stands farther than `far` u from (x, y) keeps a place. */
export function beginPush(w: World, lights: readonly (readonly [x: number, y: number, great: boolean])[], x: number, y: number, far: number): void {
  const b = w.bodies;
  for (const [lx, ly, great] of lights) lay(w, SPOT.light, lx, ly, great ? 2 : 1);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && len(b.x[i] - x, b.y[i] - y) > far) w.twist!.of[i] = 1;
}
function tickPush(w: World): void {
  const q = w.twist!, b = w.bodies, o = TWIST.push;
  for (let s = 0; s < MAX_SEATS; s++) if (q.lit[s]) q.lit[s]--;
  for (let k = 0; k < SPOTS; k++) {
    if (q.kind[k] !== SPOT.light || nearestWizard(w, q.x[k], q.y[k])[1] > o.near) continue;
    // (whoever takes it, it is for all of them; a small one that would only dim a great one is left lying)
    let taken = false;
    for (let s = 0; s < MAX_SEATS; s++) {
      if (!w.seats.active[s] || (q.lit[s] && q.glow[s] > q.what[k])) continue;
      taken = true;
      q.glow[s] = q.what[k]; q.lit[s] = T(o.light[q.what[k] === 2 ? 'great' : 'small'][1]);
    }
    if (taken) q.kind[k] = SPOT.none;
  }
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!posted(w, i) || (b.hp[i] >= b.maxHp[i] && nearestWizard(w, b.x[i], b.y[i])[1] >= o.sees)) continue;
    for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (posted(w, j) && len(b.x[j] - b.x[i], b.y[j] - b.y[i]) < o.with) q.of[j] = 0;
  }
}
/** Is it time for the next group of its flow, with `about` enemies after the wizards? Which, counted from 0, or -1. */
export function pushSends(w: World, about: number, every: number, most: number): number {
  const q = w.twist!;
  if (++q.n[N.waited] < T(every) || about >= most) return -1;
  q.n[N.waited] = 0;
  return q.n[N.sent]++;
}

// ---- a ring of might -----------------------------------------------------------------------------------------------------

/** The ring is at the first of these places, and goes on to the next every so many s (0: never). */
export function beginMight(w: World, at: readonly (readonly [x: number, y: number])[], stays: number): void {
  const q = w.twist!;
  for (const [k, [x, y]] of at.entries()) lay(w, SPOT.ring, x, y, k);
  [q.mid[0], q.mid[1]] = at[0]; q.n[N.goes] = T(stays);
}
/** The spot of the ring's k-th place, round again after the last. */
function mightAt(w: World, k: number): number {
  const q = w.twist!; let n = 0;
  for (let j = 0; j < SPOTS; j++) if (q.kind[j] === SPOT.ring) n++;
  for (let j = 0; j < SPOTS; j++) if (q.kind[j] === SPOT.ring && q.what[j] === k % n) return j;
  return -1;
}
function tickMight(w: World, stays: number): void {
  const q = w.twist!;
  if (!q.n[N.goes] || --q.n[N.goes]) return;
  const k = mightAt(w, q.n[N.place] + 1);
  q.n[N.place] = q.what[k]; q.mid[0] = q.x[k]; q.mid[1] = q.y[k]; q.n[N.goes] = T(stays);
}
/** Is (x, y) within the ring? */
export const inMight = (w: World, x: number, y: number): boolean => hasTwist(w, 'might') && len(x - w.twist!.mid[0], y - w.twist!.mid[1]) <= TWIST.might.near;
/** × the harm that body t takes from `src`, by where that wizard is as it lands. */
export const mightShare = (w: World, t: number, src: number): number => (src >= 0 && src < MAX_SEATS && w.bodies.kind[t] === KIND.enemy && !w.bodies.downed[src] && inMight(w, w.bodies.x[src], w.bodies.y[src]) ? TWIST.might.harm : 1);
/** Where the ring goes next, and s until then; null while that doesn't show. */
export function mightNext(w: World): { x: number; y: number; secs: number } | null {
  const q = w.twist!, secs = q.n[N.goes] / T(1);
  if (!hasTwist(w, 'might') || !q.n[N.goes] || secs > TWIST.might.shows) return null;
  const k = mightAt(w, q.n[N.place] + 1);
  return { x: q.x[k], y: q.y[k], secs };
}

// ---- who has fallen ------------------------------------------------------------------------------------------------------

/** The element seat s is shortest of, by what it has of each and what lies there already. */
function shortOf(w: World, s: number): number {
  const q = w.twist!;
  let best: number = EL.fire, least = Infinity;
  for (let e = 1; e <= N_EL; e++) {
    const most = e === EL.sigil || e === EL.shield ? 0 : runeMax(w, s, e);
    if (most <= 0) continue;
    let n = w.seats.runes[s * N_EL + e - 1];
    for (let k = 0; k < SPOTS; k++) if (q.kind[k] === SPOT.mote && q.what[k] === e) n++;
    if (n / most < least - 1e-9) { least = n / most; best = e; }
  }
  return best;
}

/** An enemy of `arch` went down at (x, y). */
function fell(w: World, i: number, arch: number, x: number, y: number): void {
  const q = w.twist!;
  if (q.has[i]) { q.has[i] = 0; burstPot(w, i, x, y, TWIST.keg.reach, TWIST.keg.harm); if (w.mine) blowMine(w, x, y, TWIST.keg.reach); }
  if (hasTwist(w, 'bones') && isDead(arch)) lay(w, SPOT.bones, x, y, arch);
  if (hasTwist(w, 'motes')) {
    const s = Math.max(0, nearestWizard(w, x, y)[0]), n = Math.min(TWIST.motes.most, Math.ceil(ARCHETYPES[arch].hp / TWIST.motes.per));
    for (let k = 0; k < n; k++) lay(w, SPOT.mote, x + (n > 1 ? cosTurns(k / n) * 0.8 : 0), y + (n > 1 ? sinTurns(k / n) * 0.8 : 0), shortOf(w, s));
  }
}

/** Blows as an enemy's (enemies.ts strike). */
type Strike = (w: World, src: number, t: number, dmg: number, knock: number, dx: number, dy: number) => void;

/** Once a tick, before anybody else acts; before the fight is `on` it only sees who falls. `stays`: s a ring of might stays at a place. True: the fight is won, whoever still stands. */
export function tickTwist(w: World, on: boolean, strike: Strike, stays = 0): boolean {
  const q = w.twist!, b = w.bodies;
  for (let i = firstFoe(w); i < MAX_BODIES; i++) {
    const here = b.kind[i] === KIND.enemy && b.hp[i] > 0;
    if (q.was[i] && !here) fell(w, i, q.was[i], q.px[i], q.py[i]);
    q.was[i] = here ? b.arch[i] : 0; q.px[i] = b.x[i]; q.py[i] = b.y[i];
  }
  if (!on) return false;
  for (let k = 0; k < SPOTS; k++) if (q.kind[k]) q.st[k]++;
  if (hasTwist(w, 'hedge')) tickHedge(w);
  if (hasTwist(w, 'bones')) tickBones(w);
  if (hasTwist(w, 'motes')) tickMotes(w);
  if (hasTwist(w, 'volleys')) tickVolleys(w, strike);
  if (hasTwist(w, 'push')) tickPush(w);
  if (hasTwist(w, 'might')) tickMight(w, stays);
  return hasTwist(w, 'stone') && tickStone(w);
}

// ---- the dead who get up -------------------------------------------------------------------------------------------------

function tickBones(w: World): void {
  const q = w.twist!, b = w.bodies;
  if (!some(w, ARCH.necromancer)) {
    for (let k = 0; k < SPOTS; k++) if (q.kind[k] === SPOT.bones) q.kind[k] = SPOT.none;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && isDead(b.arch[i])) b.hp[i] = 0;
    return;
  }
  callUp(w, q);
}

/** Every necromancer calls up the dead that lie within `near` u of him, one at a time; `may`: which of them do it at all; `o`: the numbers they do it by. */
export function callUp(w: World, q: Bones, near = Infinity, may: (i: number) => boolean = () => true, o: Calling = TWIST.bones): void {
  const b = w.bodies, stand: number[] = [];
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (b.kind[j] === KIND.enemy && b.hp[j] > 0 && isDead(b.arch[j])) stand.push(j);
  /** How many are being called up already, there. */
  const coming = (there: (x: number, y: number) => boolean): number => q.of.reduce((n, k) => n + (k && there(q.x[k - 1], q.y[k - 1]) ? 1 : 0), 0);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!foe(w, i, ARCH.necromancer) || !may(i)) { q.of[i] = 0; continue; }
    const k = q.of[i] - 1, within = (x: number, y: number): boolean => near === Infinity || len(x - b.x[i], y - b.y[i]) <= near;
    if (!canAct(w, i)) { q.of[i] = 0; q.t[i] = -T(o.rests); continue; }
    if (k < 0) {
      if (q.t[i] < 0) { q.t[i]++; continue; }
      let best = -1;
      for (let j = 0; j < SPOTS; j++) if (q.kind[j] === SPOT.bones && q.st[j] >= T(o.lies) && (best < 0 || q.st[j] > q.st[best]) && !q.of.includes(j + 1) && within(q.x[j], q.y[j])) best = j;
      if (best >= 0 && stand.filter((j) => within(b.x[j], b.y[j])).length + coming(within) < o.most) { q.of[i] = best + 1; q.t[i] = 0; }
      continue;
    }
    if (q.kind[k] !== SPOT.bones) { q.of[i] = 0; continue; }
    if (++q.t[i] < T(o.calls)) continue;
    // (on a road he comes in as one a horn called does: one of that fight, gone when it starts over)
    const j = w.mode.enemies?.fetch?.(w, i, q.what[k], q.x[k], q.y[k]) ?? spawnEnemy(w, q.what[k], q.x[k], q.y[k]);
    if (j >= 0) { b.hp[j] = b.maxHp[j] *= o.health; b.face[j] = b.face[i]; b.down[j] = T(o.climbs); q.kind[k] = SPOT.none; stand.push(j); }
    q.of[i] = 0; q.t[i] = -T(o.rests);
  }
}

/** Whom necromancer i is calling up: where, and how far he is (0 to 1); null when he isn't. */
export function callsBones(w: World, i: number, q: Bones | null = w.twist, calls: number = TWIST.bones.calls): { x: number; y: number; k: number } | null {
  const k = q ? q.of[i] - 1 : -1;
  return q && k >= 0 && foe(w, i, ARCH.necromancer) ? { x: q.x[k], y: q.y[k], k: Math.min(1, q.t[i] / T(calls)) } : null;
}

// ---- the stone -----------------------------------------------------------------------------------------------------------

function tickStone(w: World): boolean {
  const q = w.twist!, b = w.bodies, o = TWIST.stone;
  for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s) && len(b.x[s] - q.mid[0], b.y[s] - q.mid[1]) <= o.near) { q.n[N.charge]++; break; }
  if (q.n[N.charge] < q.n[N.needs]) return false;
  for (let i = firstFoe(w); i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy) b.hp[i] = 0;
  w.events.push({ tick: w.clock[0], kind: 'burst', who: 0, x: q.mid[0], y: q.mid[1], amount: 12, look: EL.arcane });
  return true;
}
/** The regen of seat s where the fight has one of its own, runes a second. */
export function twistRegen(w: World, s: number): number | undefined {
  const q = w.twist;
  if (hasTwist(w, 'push')) return RUNES.regen * (q!.lit[s] ? TWIST.push.light[q!.glow[s] === 2 ? 'great' : 'small'][0] : TWIST.push.runes);
  if (hasTwist(w, 'motes')) return TWIST.motes.regen;
  return hasTwist(w, 'stone') && len(w.bodies.x[s] - q!.mid[0], w.bodies.y[s] - q!.mid[1]) <= TWIST.stone.near ? (RUNES.regen * q!.n[N.runes]) / 100 : undefined;
}
/** How much of the stone is charged, 0 to 1. */
export const stoneCharged = (w: World): number => Math.min(1, w.twist!.n[N.charge] / w.twist!.n[N.needs]);
/** All of the fight's own groups are there: how many necromancers stand when it is time for who comes again (Challenge.again), and the how manieth time it is. */
export function callersSend(w: World, every: number): { callers: number; nth: number } | null {
  const q = w.twist!, callers = some(w, ARCH.necromancer);
  if (!callers || ++q.n[N.waited] < T(every)) return null;
  q.n[N.waited] = 0;
  return { callers, nth: q.n[N.sent]++ };
}
/** All of the fight's own groups are there: is it time for one more, from which side, and the how manieth? */
export function stoneSends(w: World, left: number): number {
  const q = w.twist!;
  if (++q.n[N.waited] < T(TWIST.stone.every) && left > 2) return -1;
  if (left >= TWIST.stone.most) return -1;
  q.n[N.waited] = 0;
  return q.n[N.sent]++;
}

// ---- runes on the ground -------------------------------------------------------------------------------------------------

function tickMotes(w: World): void {
  const q = w.twist!, b = w.bodies, r = w.seats.runes;
  for (let k = 0; k < SPOTS; k++) {
    if (q.kind[k] !== SPOT.mote) continue;
    if (q.st[k] >= T(TWIST.motes.lies)) { q.kind[k] = SPOT.none; continue; }
    const [s, d] = nearestWizard(w, q.x[k], q.y[k], q.what[k]), e = q.what[k], at = s * N_EL + e - 1;
    if (s < 0 || d > TWIST.motes.near) continue;
    if (d > 0.6) { q.x[k] += ((b.x[s] - q.x[k]) / d) * (9 / 60); q.y[k] += ((b.y[s] - q.y[k]) / d) * (9 / 60); continue; }
    r[at] = Math.min(runeMax(w, s, e), r[at] + 1);
    q.kind[k] = SPOT.none;
  }
}

// ---- volleys -------------------------------------------------------------------------------------------------------------

function tickVolleys(w: World, strike: Strike): void {
  const q = w.twist!, b = w.bodies, o = TWIST.volleys;
  for (let k = 0; k < SPOTS; k++) {
    if (q.kind[k] !== SPOT.mark || q.st[k] < T(o.falls / BODY.pace)) continue;
    if (q.st[k] === T(o.falls / BODY.pace)) for (let s = 0; s < MAX_SEATS; s++) {
      const dx = b.x[s] - q.x[k], dy = b.y[s] - q.y[k], d = len(dx, dy);
      if (standing(w, s) && d <= o.wide + b.r[s] * 0.5) strike(w, q.what[k], s, o.damage, o.knock, d > 1e-6 ? dx / d : 0, d > 1e-6 ? dy / d : 1);
    }
    if (q.st[k] > T(o.falls / BODY.pace + 1)) q.kind[k] = SPOT.none; // (the arrows stand in the ground for a moment)
  }
  const bows: number[] = [];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (foe(w, i, ARCH.caster) && canAct(w, i)) bows.push(i);
  if (!bows.length || --q.n[N.volley] > 0) return;
  q.n[N.volley] = T(o.every);
  const [s] = nearestWizard(w, b.x[bows[0]], b.y[bows[0]]);
  if (s < 0) return;
  const [lx, ly] = walkOf(w, s, o.falls / BODY.pace), x = b.x[s], y = b.y[s], on = len(lx, ly), walks = on > BODY.walkSpeed * 0.4, ux = walks ? lx / on : 1, uy = walks ? ly / on : 0, n = Math.min(13, 2 + bows.length * 2), way = q.n[N.shot]++ % 3;
  const put = (k: number, px: number, py: number): void => lay(w, SPOT.mark, px, py, bows[k % bows.length]);
  if (way === 0) for (let k = 0; k < n; k++) { const side = ((k % 7) - 3) * 2.7, back = k < 7 ? 0 : 3; put(k, x + lx - uy * side - ux * back, y + ly + ux * side - uy * back); } // across the way they go
  else if (way === 1) { const a0 = atan2Turns(uy, ux); for (let k = 0; k < n; k++) { const a = a0 + ((k - (n - 1) / 2) * 0.82) / n; put(k, x + cosTurns(a) * 4.6, y + sinTurns(a) * 4.6); } } // all round them, open behind: the middle is safe
  else for (let k = 0; k < n; k++) { const a = k * 0.381966, r = 1.9 * Math.sqrt(k); put(k, x + lx * 0.5 + cosTurns(a) * r, y + ly * 0.5 + sinTurns(a) * r); } // a shower on where they are, and a little ahead
}

// ---- what an enemy does because of it ------------------------------------------------------------------------------------

/** What enemy i does because of the fight's rule instead of what it would do: true when that is all it does this tick. `run` takes it towards a spot at so many u/s. */
export function twistWork(w: World, i: number, run: (x: number, y: number, pace: number) => void): boolean {
  const q = w.twist!, b = w.bodies;
  if (hasTwist(w, 'volleys') && b.arch[i] === ARCH.caster) { b.aiT[i] = 0; return false; } // (he shoots with the others, and keeps his distance meanwhile)
  if (hasTwist(w, 'bones') && q.of[i]) { b.face[i] = atan2Turns(q.y[q.of[i] - 1] - b.y[i], q.x[q.of[i] - 1] - b.x[i]); return true; }
  if (!q.has[i]) return false;
  const [s, d] = nearestWizard(w, b.x[i], b.y[i]);
  if (s < 0) return false;
  if (q.t[i]) { if (++q.t[i] >= T(TWIST.keg.fuse)) { b.hp[i] = 0; return true; } } else if (d < TWIST.keg.lights) q.t[i] = 1;
  if (d > 0.9) run(b.x[s], b.y[s], TWIST.keg.runs);
  return true;
}
/** How far goblin i's fuse has burnt once it is short, 0 to 1; 0 while it only runs. */
export const fuseOf = (w: World, i: number): number => (w.twist?.has[i] ? Math.min(1, w.twist.t[i] / T(TWIST.keg.fuse)) : 0);

/** Where a script that can't read the rule had better be: a place, and how near it is near enough. null: anywhere. */
export function twistWants(w: World, s: number): { x: number; y: number; near: number } | null {
  const q = w.twist, b = w.bodies;
  if (w.post && !w.piece) return postWants(w, s);
  if (q && hasTwist(w, 'push')) { // (on to the next light that isn't behind him, or the stone, when not too many are after him; a great one no more than 25 u off)
    let about = 0, at = len(q.mid[0] - b.x[s], q.mid[1] - b.y[s]), best = -1;
    for (let i = firstFoe(w); i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && len(b.x[i] - b.x[s], b.y[i] - b.y[s]) < 16) about++;
    if (about > 4 && at > TWIST.stone.near) return null;
    for (let k = 0; k < SPOTS; k++) {
      const d = len(q.x[k] - b.x[s], q.y[k] - b.y[s]);
      if (q.kind[k] === SPOT.light && q.x[k] > b.x[s] - 12 && d < (q.what[k] === 2 ? Math.min(25, at) : at)) { at = d; best = k; }
    }
    return best < 0 ? { x: q.mid[0], y: q.mid[1], near: TWIST.stone.near - 1 } : { x: q.x[best], y: q.y[best], near: 1 };
  }
  if (q && hasTwist(w, 'might')) return { x: q.mid[0], y: q.mid[1], near: TWIST.might.near - 1 };
  if (q && hasTwist(w, 'stone')) return { x: q.mid[0], y: q.mid[1], near: TWIST.stone.near - 1 };
  if (q && hasTwist(w, 'motes')) { let best = -1, bd = 14; for (let k = 0; k < SPOTS; k++) { const d = q.kind[k] === SPOT.mote ? len(q.x[k] - b.x[s], q.y[k] - b.y[s]) : Infinity; if (d < bd) { bd = d; best = k; } } return best < 0 ? null : { x: q.x[best], y: q.y[best], near: 0.5 }; }
  if (!hasTwist(w, 'bones') && !(CASTERS.trades > 0 && w.trades)) return null;
  let best = -1, bd = Infinity;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) { const d = foe(w, i, ARCH.necromancer) ? len(b.x[i] - b.x[s], b.y[i] - b.y[s]) : Infinity; if (d < bd) { bd = d; best = i; } }
  return best < 0 ? null : { x: b.x[best], y: b.y[best], near: 8 };
}
