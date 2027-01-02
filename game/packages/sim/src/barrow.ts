/**
 * A barrow in plain blocks (?room=barrow), to try fights indoors: a first chamber, a gallery whose dead climb out of the wall behind
 * you, a side tomb nobody has to enter, a hall that shuts until its necromancer and his dead are beaten, and the way out. A room is empty
 * and dark (the view asks roomSeen) until a wizard sees into it, and who is in it waits until one comes in. When everybody has fallen the party
 * starts again at the last fight's door, whole. Its checkpoint `light` is no fight: a room to try the light in (inLightRoom).
 * why: design/2026-12-28-a-barrow-in-plain-blocks,
 * design/2027-01-02-see-into-a-room-before-you-step-in
 *
 * All of its state is in enc.state: [1] the bits of BIT, [2] ticks since the hall shut, [3] ticks everybody has been down or, at the
 * stairs at its end, somebody has stood on them. [0] stays 1: the downed stay down (sink.ts).
 */
import { ARCH } from './archetypes';
import { clearHands } from './battery';
import { giveElement } from './casters';
import { WALL } from './compile';
import { T } from './config';
import { EL, N_EL, elementName } from './elements';
import { withEnemyMagic } from './enemy-magic';
import { len } from './geom';
import { seesInto } from './indoors';
import type { Mode, Rest } from './mode';
import { getUp } from './rally';
import { ROUTE } from './route';
import { allDown, forgetFalls, here, tickSink } from './sink';
import { spawnEnemy } from './spawn';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TERRAIN, alive, fillSeat, newSinks, type World } from './world';

export const BARROW = {
  /** R there: runes per second. */
  regen: 0.5,
  /** The same where the light is tried. */
  freely: 4,
  /** The share of its first count that each friend adds to a fight's skeletons. */
  perFriend: 0.4,
  /** u at which those who wait in a room notice a wizard. */
  sees: 6,
  /** u from a room, with a clear line into it, at which a wizard sees it. */
  looks: 9,
  /** The gallery's dead climb out once a wizard is past this x. */
  past: 8,
  /** u past the hall's south door that everybody has to be before it falls. */
  inside: 1.2,
  /** The hall's dead climb out with this many skeletons left, and one more for each friend, or after this many s; and how often they do. */
  few: 1, waits: 14, times: 2,
  /** s with everybody down before the last fight starts over; s on the stairs before the barrow does; and the share of health the fallen get up with after a fight. */
  again: 2.5, stairs: 1.5, risen: 0.5,
  /** u from the grave goods in the tomb that a wizard takes them, and from the middle of the stairs that counts as on them. */
  takes: 1.6, on: 1.6,
} as const;

/** The rooms: x0, y0, x1, y1 of each one's floor, in the order of their bits. */
export const BARROW_ROOMS = { chamber: [-33, 4, -15, 16], gallery: [-11, 6, 19, 14], tomb: [21, 6, 33, 14], hall: [-7, -16, 19, 0], last: [-27, -12, -15, -4] } as const;
export type BarrowRoom = keyof typeof BARROW_ROOMS;
const ROOMS = Object.keys(BARROW_ROOMS) as BarrowRoom[];
/** The holes in the walls that the dead lie in, closed by a slab until they climb out: where each is, and which bit says so. */
export const NICHES: readonly { x: number; y: number; hall: boolean }[] = [
  ...[-4, 4, 12].map((x) => ({ x, y: 5, hall: false })), { x: 20, y: -11, hall: true }, { x: 20, y: -5, hall: true }, { x: -8, y: -13, hall: true },
];
/** The doors that fall: the line each closes. The way out of the hall is shut from the start. */
export const BARROW_DOORS = { south: [12.5, 1.2, 19.5, 1.2], west: [-8.2, -9, -8.2, -3] } as const;
/** Where the shut hall lets a latecomer in. */
const LET_IN = [16, -2.5] as const;
export const TOMB_GOODS = [31, 10] as const, BARROW_STAIRS = [-24, -8] as const;

/** Bits 0 to 4: the rooms somebody has been in; 13 to 17: those somebody has seen into. */
const BIT = { woke: 1 << 5, climbed: 1 << 6, shut: 1 << 7, won: 1 << 8, goods: 1 << 9, knight: 1 << 10, wave: 1 << 11, met: 1 << 12, stirred: 1 << 18, calm: 1 << 19 } as const;
const has = (w: World, bit: number): boolean => (w.enc.state[1] & bit) !== 0;
const bitOf = (r: BarrowRoom): number => 1 << ROOMS.indexOf(r), seenBit = (r: BarrowRoom): number => bitOf(r) << 13;

export const inBarrow = (w: World): boolean => w.mode.id === 'barrow';
/** Has anybody seen into this room yet? */
export const roomSeen = (w: World, r: BarrowRoom): boolean => has(w, seenBit(r));
/** Has anybody been in it? */
export const roomEntered = (w: World, r: BarrowRoom): boolean => has(w, bitOf(r));
/** Have the dead of niche k climbed out? */
export const nicheOpen = (w: World, k: number): boolean => has(w, NICHES[k].hall ? BIT.wave : BIT.climbed);
export const doorShut = (w: World, d: keyof typeof BARROW_DOORS): boolean => !has(w, BIT.won) && (d === 'west' || has(w, BIT.shut));
/** Is this the place as it stands to try its light in: every room open, and nobody who fights? */
export const inLightRoom = (w: World): boolean => inBarrow(w) && has(w, BIT.calm);
/** Shuts both of the hall's doors there, or opens them. */
export function shutLightRoom(w: World, shut: boolean): void { if (inLightRoom(w)) w.enc.state[1] = shut ? (w.enc.state[1] & ~BIT.won) | BIT.shut : w.enc.state[1] | BIT.won; }
export const goodsTaken = (w: World): boolean => has(w, BIT.goods);
/** The hall's fight as the HUD tells it: `waits` for friends still outside, `out` once it is won. */
export function barrowNow(w: World): 'waits' | 'out' | undefined {
  if (!inBarrow(w) || inLightRoom(w)) return undefined;
  if (roomEntered(w, 'last')) return 'out';
  return roomEntered(w, 'hall') && !has(w, BIT.shut) && !has(w, BIT.won) && stands(w).some((s) => through(w, s)) ? 'waits' : undefined;
}

/** Seats whose wizard is on its feet. */
const stands = (w: World): number[] => { const out: number[] = []; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && alive(w, s) && !w.bodies.downed[s]) out.push(s); return out; };
function inRoom(w: World, i: number, r: BarrowRoom, by = 0): boolean {
  const [x0, y0, x1, y1] = BARROW_ROOMS[r], x = w.bodies.x[i], y = w.bodies.y[i];
  return x > x0 + by && x < x1 - by && y > y0 + by && y < y1 - by;
}
/** Is this seat past the hall's south door, wherever in it? */
const through = (w: World, s: number): boolean => inRoom(w, s, 'hall', -1) && w.bodies.y[s] < BARROW_ROOMS.hall[3] - BARROW.inside;
const near = (w: World, x: number, y: number, d: number): number => stands(w).findIndex((s) => len(w.bodies.x[s] - x, w.bodies.y[s] - y) < d);
/** `n` skeletons, for as many as are in the party. */
function many(w: World, n: number): number { let party = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) party++; return Math.round(n * (1 + BARROW.perFriend * Math.max(0, party - 1))); }
/** Enemies in the hall, or its skeletons alone; whoever the south door fell in front of isn't. */
function inHall(w: World, only = 0): number {
  let n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && (!only || w.bodies.arch[i] === only) && inRoom(w, i, 'hall', -2) && w.bodies.y[i] < BARROW_DOORS.south[1]) n++;
  return n;
}

/** `n` skeletons over these spots in turn, those that find one taken beside it. */
function dead(w: World, n: number, at: readonly (readonly [number, number])[], face: number): void {
  for (let k = 0; k < n; k++) { const [x, y] = at[k % at.length], more = Math.floor(k / at.length); spawnEnemy(w, ARCH.skeleton, x + 0.8 * more, y + 0.5 * more, { face }); }
}
/** The slabs of one place's niches break and the dead climb out, but not where a wizard stands in the hole. */
function climb(w: World, hall: boolean): void {
  const here = NICHES.filter((q) => q.hall === hall), clear = here.filter((q) => near(w, q.x, q.y, 2) < 0), from = clear.length ? clear : here, all = many(w, here.length);
  for (const q of here) w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: q.x, y: q.y, amount: 0.8, look: EL.earth, ev: EV.wallBreak });
  // (those one niche doesn't hold come out after one another: a step nearer the room each)
  for (let k = 0; k < all; k++) {
    const q = from[k % from.length], more = Math.floor(k / from.length) * 0.75, inward = !hall ? [0, 1] : q.x > 0 ? [-1, 0] : [1, 0];
    spawnEnemy(w, ARCH.skeleton, q.x + inward[0] * more, q.y + inward[1] * more, { face: hall ? (q.x > 0 ? 0.5 : 0) : 0.25 });
  }
}

/** The skeletons that wait in a room, for one wizard. */
const WAITING = { chamber: 3, gallery: 2, hall: 4 } as const;
/** Somebody sees into a room for the first time: it is as they find it. */
function reveal(w: World, r: BarrowRoom): void {
  w.enc.state[1] |= seenBit(r);
  if (r === 'chamber') dead(w, many(w, WAITING.chamber), [[-27, 6.5], [-21, 6], [-18, 8]], 0.25);
  if (r === 'gallery') dead(w, many(w, WAITING.gallery), [[8, 8.5], [10, 11]], 0.5);
  if (r === 'tomb') spawnEnemy(w, ARCH.deadKnight, 29, 10, { face: 0.5 });
  if (r === 'hall') {
    giveElement(w, spawnEnemy(w, ARCH.necromancer, 6, -14, { face: 0.25 }), EL.cold);
    dead(w, many(w, WAITING.hall), [[1, -12], [4, -11], [8, -11], [11, -12]], 0.2);
  }
}

/** The bit that says a room's dead wait no more. */
const STIRS = { chamber: BIT.woke, gallery: BIT.stirred, hall: BIT.met } as const;
function skeletonsIn(w: World, r: BarrowRoom): number { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && w.bodies.arch[i] === ARCH.skeleton && inRoom(w, i, r)) n++; return n; }

/** What closes the place besides its rock: the doors, and the slab before each niche, on the side of the room. */
const SHUTS: readonly { line: readonly [number, number, number, number]; shut: (w: World) => boolean; door: boolean }[] = [
  { line: BARROW_DOORS.south, shut: (w) => doorShut(w, 'south'), door: true }, { line: BARROW_DOORS.west, shut: (w) => doorShut(w, 'west'), door: true },
  ...NICHES.map((q, k) => {
    const x = q.x - (q.x > 0 ? 0.85 : -0.85), y = q.y + 0.85;
    return { line: (q.hall ? [x, q.y - 1.2, x, q.y + 1.2] : [q.x - 1.2, y, q.x + 1.2, y]) as [number, number, number, number], shut: (w: World) => !nicheOpen(w, k), door: false };
  }),
];
/** Keeps what is shut standing as walls that nothing breaks, and takes away what is open. */
function tickDoors(w: World): void {
  const wl = w.walls;
  for (const { line: [x1, y1, x2, y2], shut: is, door } of SHUTS) {
    const shut = is(w);
    let at = -1, free = -1;
    for (let k = MAX_WALLS - 1; k >= 0 && at < 0; k--) {
      if (wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN && wl.x1[k] === x1 && wl.y1[k] === y1) at = k;
      else if (free < 0 && !wl.type[k] && !(wl.charge[k] > 0)) free = k;
    }
    if (shut === at >= 0) continue;
    const k = shut ? free : at;
    if (k < 0) continue;
    if (door) w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: (x1 + x2) / 2, y: (y1 + y2) / 2, amount: 0.8, look: EL.earth, ev: shut ? undefined : EV.wallExpired });
    if (!shut) { wl.type[k] = WALL.none; continue; }
    wl.type[k] = WALL.rock; wl.owner[k] = TERRAIN; wl.born[k] = w.clock[0]; wl.hp[k] = wl.maxHp[k] = 1; wl.x1[k] = x1; wl.y1[k] = y1; wl.x2[k] = x2; wl.y2[k] = y2;
    wl.els.fill(0, k * N_EL, (k + 1) * N_EL);
  }
}

/** The barrow from one of its fights on: the rooms before it are empty, and everybody stands whole at its door. */
export type BarrowStage = 'chamber' | 'gallery' | 'hall';
const FROM: Readonly<Record<BarrowStage, { bits: number; at: readonly [number, number][] }>> = {
  chamber: { bits: 0, at: [] },
  gallery: { bits: bitOf('chamber') | seenBit('chamber') | BIT.woke, at: [[-16.5, 9.2], [-16.5, 10.8], [-18, 9.2], [-18, 10.8]] },
  hall: { bits: bitOf('chamber') | bitOf('gallery') | seenBit('chamber') | seenBit('gallery') | BIT.woke | BIT.stirred | BIT.climbed, at: [[15.2, 5.5], [16.8, 5.5], [15.2, 7], [16.8, 7]] },
};
export function startBarrow(w: World, stage: BarrowStage): void {
  const b = w.bodies, { bits, at } = FROM[stage], kept = w.enc.state[1] & (BIT.goods | bitOf('tomb') | seenBit('tomb'));
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
  // (what was found in the tomb stays found, but not over a new beginning; its knight is back if he wasn't beaten)
  w.enc.state.set([1, stage === 'hall' && kept & BIT.goods ? bits | kept : bits, 0, 0]);
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1); clearHands(w, i); fillSeat(w, i);
    [b.x[i], b.y[i]] = at[i] ?? w.starts[i]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
  }
  forgetFalls(w);
  if (stage === 'chamber') reveal(w, 'chamber');
  tickDoors(w);
}

/** The light room: every room seen, the hall's doors up, and some of the dead standing about to be lit. */
function startLight(w: World): void {
  startBarrow(w, 'hall');
  w.enc.state[1] |= BIT.calm | BIT.won;
  for (const r of ROOMS) w.enc.state[1] |= bitOf(r) | seenBit(r);
  dead(w, 5, LIT_DEAD, 0.25);
  const b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && b.kind[i] === KIND.wizard) [b.x[i], b.y[i]] = [LIGHT_START[0] + 1.6 * i, LIGHT_START[1]];
  tickDoors(w);
}
const LIGHT_START = [5, -5] as const, LIT_DEAD = [[-4, -13], [3, -13], [10, -12.5], [16, -9], [8, 9]] as const;

function director(w: World): void {
  const st = w.enc.state, b = w.bodies;
  st[0] = 1;
  tickSink(w);
  if (has(w, BIT.calm)) {
    // (somebody can still burn themselves: they get up, whole)
    st[3] = allDown(w) ? st[3] + 1 : 0;
    if (st[3] >= T(BARROW.again)) { st[3] = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.downed[s]) getUp(w, s, 1); forgetFalls(w); }
    tickDoors(w); return;
  }
  if (allDown(w)) {
    if (++st[3] < T(BARROW.again)) return;
    // (once the hall is won there is nothing to start over: they get up)
    if (has(w, BIT.won)) { st[3] = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.downed[s]) getUp(w, s, BARROW.risen); forgetFalls(w); }
    else startBarrow(w, roomEntered(w, 'hall') ? 'hall' : roomEntered(w, 'gallery') ? 'gallery' : 'chamber');
    return;
  }
  const up = stands(w);
  for (const r of ROOMS) {
    if (!roomEntered(w, r) && up.some((s) => inRoom(w, s, r))) st[1] |= bitOf(r) | (r === 'gallery' ? BIT.stirred : 0);
    if (!roomSeen(w, r) && (roomEntered(w, r) || up.some((s) => seesInto(w, b.x[s], b.y[s], BARROW_ROOMS[r], BARROW.looks)))) reveal(w, r);
  }
  // everybody stands where they are until a wizard is near or hurts one of them, those in the gallery until one is in it, and those in the hall until it shuts at the latest
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || !(b.hp[i] < b.maxHp[i] || near(w, b.x[i], b.y[i], BARROW.sees) >= 0)) continue;
    if (inRoom(w, i, 'chamber')) st[1] |= BIT.woke;
    if (b.arch[i] === ARCH.deadKnight) st[1] |= BIT.knight;
    if (inRoom(w, i, 'gallery')) st[1] |= BIT.stirred;
    if (inRoom(w, i, 'hall')) st[1] |= BIT.met;
  }
  // (nor do the rest stand on when one of them was killed at a blow)
  for (const r of ['chamber', 'gallery', 'hall'] as const) if (roomSeen(w, r) && !has(w, STIRS[r]) && skeletonsIn(w, r) < many(w, WAITING[r])) st[1] |= STIRS[r];
  if (!has(w, BIT.climbed) && up.some((s) => b.x[s] > BARROW.past && inRoom(w, s, 'gallery'))) { st[1] |= BIT.climbed; climb(w, false); }
  if (!has(w, BIT.goods)) { const s = up[near(w, TOMB_GOODS[0], TOMB_GOODS[1], BARROW.takes)]; if (s !== undefined && !anyKnight(w)) takeGoods(w); }
  if (roomEntered(w, 'hall') && !has(w, BIT.won)) {
    if (!has(w, BIT.shut)) { const on = up.filter((s) => here(w, s)); if (on.length && on.every((s) => through(w, s))) { st[1] |= BIT.shut | BIT.met; st[2] = 0; } }
    else {
      // somebody who joins, or comes back to a seat they had left, is let in to their friends
      for (const s of up) if (!(inRoom(w, s, 'hall', -2) && b.y[s] < BARROW_DOORS.south[1]) && here(w, s)) [b.x[s], b.y[s]] = [LET_IN[0], LET_IN[1]];
      tickHall(w);
    }
  }
  // whoever nobody reached in time gets up again once a fight is over, so that they don't sit out the next one
  const out = w.wilds!.out;
  if (!fighting(w)) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.downed[s] && out[s]) getUp(w, s, BARROW.risen);
  if (roomEntered(w, 'last')) { st[3] = near(w, BARROW_STAIRS[0], BARROW_STAIRS[1], BARROW.on) >= 0 ? st[3] + 1 : 0; if (st[3] >= T(BARROW.stairs)) { startBarrow(w, 'chamber'); return; } }
  else st[3] = 0;
  tickDoors(w);
}

/** The hall while it is shut: its niches open one time after another, and with everybody beaten the doors rise. */
function tickHall(w: World): void {
  const st = w.enc.state, came = st[2] >> 16, t = (st[2] & 0xffff) + 1;
  let party = 0;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) party++;
  st[2] = (came << 16) | Math.min(0xffff, t);
  if (came < BARROW.times) {
    if (t > T(BARROW.waits) || (t > T(1) && inHall(w, ARCH.skeleton) <= BARROW.few + party - 1)) { st[1] |= BIT.wave; st[2] = (came + 1) << 16; climb(w, true); }
    return;
  }
  if (inHall(w)) return;
  st[1] |= BIT.won;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.downed[s]) getUp(w, s, BARROW.risen);
  forgetFalls(w);
}

/** Is anybody left to fight, other than those who still wait? */
const fighting = (w: World): boolean => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && !waits(w, i)) return true; return false; };
const anyKnight = (w: World): boolean => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.deadKnight && w.bodies.hp[i] > 0) return true; return false; };
/** What lies in the tomb stands in for a real find: everybody on their feet is whole again, with all their runes. */
function takeGoods(w: World): void {
  w.enc.state[1] |= BIT.goods;
  for (const s of stands(w)) { getUp(w, s, 1); fillSeat(w, s); w.events.push({ tick: w.clock[0], kind: 'burst', who: s, x: w.bodies.x[s], y: w.bodies.y[s], amount: 1.2, look: EL.life, ev: EV.rally }); }
}

/** Until they notice anybody, each keeps to where they are. */
function waits(w: World, i: number): Rest | undefined {
  const b = w.bodies, still = has(w, BIT.calm) || (b.arch[i] === ARCH.deadKnight ? !has(w, BIT.knight) : inRoom(w, i, 'chamber') ? !has(w, BIT.woke) : inRoom(w, i, 'gallery') ? !has(w, BIT.stirred) : !has(w, BIT.met) && inRoom(w, i, 'hall'));
  return still ? [b.x[i], b.y[i]] : undefined;
}

export const BARROW_MODE: Mode = withEnemyMagic({
  id: 'barrow',
  shaping: true,
  hunts: true,
  navRoom: true,
  indoors: true,
  state: (w) => { w.wilds = newSinks(); },
  setup: (w) => startBarrow(w, 'chamber'),
  director,
  regen: (w) => (has(w, BIT.calm) ? BARROW.freely : BARROW.regen),
  runeMax: (_w, _i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  pools: (w) => [w.wilds!],
  enemies: { restAt: waits },
  checkpoints: [
    { id: 'start', name: 'The way in', apply: () => {} },
    { id: 'gallery', name: 'The gallery', apply: (w) => startBarrow(w, 'gallery') },
    { id: 'hall', name: 'The hall that shuts', apply: (w) => startBarrow(w, 'hall') },
    { id: 'light', name: 'A room to try the light in', apply: startLight },
  ],
});
