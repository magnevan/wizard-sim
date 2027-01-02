/**
 * A mine that comes down behind you while everybody else in it runs for the same way out (rated fights with `mine`, challenge.ts). Three things want all you have: the wall of rock in front, the crowd, and the roof.
 *
 *   roof     after MineWay.begins s it is down up to MineWay.to, and from then on its edge comes on, at the pace of the stretch it is in and a lump at a time. It hurries while the last wizard is further ahead
 *            of it than that stretch lets them be, so no lead can be saved up. Whoever a lump falls on is buried. Ahead of its edge single stones fall, each marked first.
 *   blocks   rock from wall to wall, in MINE.parts parts. Spells and weapons break it, and so does what the crowd does by it: a keg that goes off and a brute's slam each take a whole part's worth.
 *   burrows  where the crowd comes from, a wave every so many s, whoever is left of the last one: who beats a wave sooner has longer until the next. Which ones, and who, depends on how far the wizards are.
 *
 * All of its state is in w.mine.st; its floors and walls are the fight's `rooms` (set-piece.ts), and view3d/places/mine.ts draws the rest. why: design/2027-01-02-the-wall-the-crowd-and-the-roof
 */
import { giveElement } from './casters';
import { FOE_ARCH } from './challenge-sizes';
import { WALL } from './compile';
import { T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { walledOff } from './indoors';
import { nextFloat } from './rng';
import { boon, inRooms } from './set-piece';
import { spawnEnemy } from './spawn';
import { atan2Turns } from './trig';
import { damageWall, segLen } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TERRAIN, alive, type World } from './world';
import { PLACES, type Challenge, type MineWay } from './challenges';

export const MINE = {
  /** u of roof that fall at once, and how many times faster it comes while everybody is too far ahead. */
  lump: 2.5, hurries: 4,
  /** Once the last block gives the whole mine goes: at this u/s, until it is so many u behind the last wizard. */
  chases: { pace: 15, lead: 9 },
  /** Single stones: one every so many s, up to so many u ahead of the edge, marked for so long; u from the middle that they strike, and what they take of a wizard's and of anybody else's health. */
  stones: { every: 0.3, ahead: 7, warns: 0.9, wide: 1, harm: 9, kills: 45 },
  /** The parts a block breaks in, how many of them a keg or a slam by it takes, and the share of it that no longer holds by itself. */
  parts: 4, blown: 1, crumbs: 0.05,
  /** Every part of a block that goes throws down the crowd within so many u, for so long, and the last one for `last`: that is when to breathe, or to strike. */
  bursts: { reach: 5, secs: 1, last: 3 },
  /** For each wizard past the first: by how much more rock takes, and by how many more come, as a share. */
  party: { rock: 0.6, crowd: 0.5 },
  /** u from a wizard within which burrows are used first. */
  near: 30,
  /** s a burrow shows that somebody is coming, s between two who come out of it, and s it takes one to climb out. */
  stirs: 1.2, apart: 0.35, climbs: 0.35,
} as const;
/** u at a time in which the seconds left are counted. */
const FINE = 0.25;
/** The most blocks and stones in the air there can be. */
export const MINE_MOST = { blocks: 6, stones: 24 } as const;

/** `n`: MN. `edge`: how far the roof has come, x. Per block: what is left of it, ticks since it was last hit, and its two wall slots plus one, its near side and its far one. Per stone in the air: where, and ticks until it lands (0: none). */
export interface MineState { n: Int32Array; edge: Float64Array; hp: Float64Array; hit: Int32Array; slots: Int32Array; sx: Float64Array; sy: Float64Array; st: Int32Array }
/** ticks it has gone on, its wall's slot plus one, ticks since a lump fell, which stand the wizards are at, which wave comes next there, ticks until it does, and how many of it are out. */
const MN = { ticks: 0, slot: 1, since: 2, stand: 3, wave: 4, next: 5, out: 6 } as const;
/** `fight` stays as it is while the mine is there, so it is no part of a snapshot. */
export interface Mine { readonly fight: Challenge; readonly st: MineState }
export const newMine = (fight: Challenge): Mine => ({ fight, st: {
  n: new Int32Array(7), edge: new Float64Array(1), hp: new Float64Array(MINE_MOST.blocks), hit: new Int32Array(MINE_MOST.blocks), slots: new Int32Array(MINE_MOST.blocks * 2),
  sx: new Float64Array(MINE_MOST.stones), sy: new Float64Array(MINE_MOST.stones), st: new Int32Array(MINE_MOST.stones),
} });

const standing = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
const wayOf = (w: World): MineWay => w.mine!.fight.mine!;
/** How many times as much it is with this many wizards, at `more` for each past the first. */
const forParty = (w: World, more: number): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) n += w.seats.active[s] ? 1 : 0; return 1 + more * Math.max(0, n - 1); };
/** What block k can take. */
const holdsOf = (w: World, k: number): number => wayOf(w).blocks[k].holds * forParty(w, MINE.party.rock);

function raise(w: World, x1: number, y1: number, x2: number, y2: number): number {
  const wl = w.walls;
  let k = MAX_WALLS - 1;
  while (k >= 0 && (wl.type[k] || wl.charge[k] > 0)) k--;
  if (k < 0) return -1;
  wl.type[k] = WALL.rock; wl.owner[k] = TERRAIN; wl.born[k] = w.clock[0]; wl.hp[k] = wl.maxHp[k] = 1; wl.charge[k] = 0;
  wl.x1[k] = x1; wl.y1[k] = y1; wl.x2[k] = x2; wl.y2[k] = y2; wl.els.fill(0, k * N_EL, (k + 1) * N_EL);
  return k;
}

/** Sets it out, once its rooms stand. */
export function beginMine(w: World): void {
  const m = w.mine!.st, way = wayOf(w), [px, py] = PLACES[w.mine!.fight.place];
  m.edge[0] = way.from; m.n[MN.since] = T(99); m.n[MN.stand] = -1;
  way.blocks.forEach(({ at: [x1, y1, x2, y2] }, k) => {
    m.hp[k] = holdsOf(w, k); m.hit[k] = T(9);
    [x1, x2].forEach((x, side) => { m.slots[k * 2 + side] = raise(w, px + x, py + y1, px + x, py + y2) + 1; });
  });
}

/** The block that wall slot k is a side of, or -1. */
export function mineBlockAt(w: World, k: number): number {
  const m = w.mine?.st;
  if (m) for (let q = 0; q < m.slots.length; q++) if (m.slots[q] === k + 1) return q >> 1;
  return -1;
}
/** Is wall slot k the side of a block that faces x? */
export function facesMine(w: World, k: number, x: number): boolean {
  const q = w.mine && w.walls.owner[k] === TERRAIN ? mineBlockAt(w, k) : -1;
  if (q < 0) return false;
  const [near, far] = [w.mine!.st.slots[q * 2] - 1, w.mine!.st.slots[q * 2 + 1] - 1];
  return k === (x < (w.walls.x1[near] + w.walls.x1[far]) / 2 ? near : far);
}
/** Is wall slot k drawn with the mine: a side of a block, or the end of what has fallen? */
export const mineWall = (w: World, k: number): boolean => !!w.mine && w.walls.owner[k] === TERRAIN && (mineBlockAt(w, k) >= 0 || w.mine.st.n[MN.slot] === k + 1);

function clearBlock(w: World, block: number): void {
  const m = w.mine!.st;
  m.hp[block] = 0;
  for (const q of [block * 2, block * 2 + 1]) if (m.slots[q]) { w.walls.type[m.slots[q] - 1] = WALL.none; m.slots[q] = 0; }
}

/** A blow of `dmg` on a block from body `by`. Only a wizard's counts; what the crowd does to it by the way is blowMine's. */
export function hitMine(w: World, block: number, dmg: number, by: number): void {
  const m = w.mine!.st, { at } = wayOf(w).blocks[block], holds = holdsOf(w, block), [px, py] = PLACES[w.mine!.fight.place], part = (hp: number): number => Math.ceil((hp / holds) * MINE.parts - 1e-9);
  if (by >= MAX_SEATS || m.hp[block] <= 0) return;
  const was = part(m.hp[block]);
  m.hit[block] = 0; m.hp[block] -= dmg * (by >= 0 ? boon(w, by, 'harm') : 1);
  // (a few last stones don't hold)
  if (m.hp[block] < MINE.crumbs * holdsOf(w, block)) m.hp[block] = 0;
  const gone = m.hp[block] <= 0;
  if (!gone && part(m.hp[block]) === was) return;
  if (gone) clearBlock(w, block);
  const b = w.bodies, { reach, secs, last } = MINE.bursts;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && segLen(b.x[i], b.y[i], px + at[0], py + at[1], px + at[0], py + at[3]) < reach) b.down[i] = Math.max(b.down[i], T(gone ? last : secs));
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: px + (at[0] + at[2]) / 2, y: py + (at[1] + at[3]) / 2, amount: gone ? 2.5 : 1.2, look: EL.earth, ev: EV.wallBreak });
}
/** A keg goes off or a brute's fists come down at (x, y), and reach `r` u: that breaks rock as no spell does. */
export function blowMine(w: World, x: number, y: number, r: number): void {
  const [px, py] = PLACES[w.mine!.fight.place];
  wayOf(w).blocks.forEach(({ at: [x1, y1, x2, y2] }, k) => {
    if (w.mine!.st.hp[k] > 0 && [x1, x2].some((q) => segLen(x, y, px + q, py + y1, px + q, py + y2) <= r)) hitMine(w, k, (holdsOf(w, k) * MINE.blown) / MINE.parts, -1);
  });
}

/** A wizard's burst or ring from (x, y) strikes the near side of whatever block it reaches: `hits` says which spots. Shots, beams and blows come by damageWall. */
export function burstOnMine(w: World, src: number, x: number, y: number, dmg: number, fire: number, hits: (x: number, y: number) => boolean): void {
  if (src < 0 || src >= MAX_SEATS) return;
  const [px, py] = PLACES[w.mine!.fight.place];
  wayOf(w).blocks.forEach(({ at: [x1, y1, x2, y2] }, k) => {
    if (w.mine!.st.hp[k] <= 0) return;
    const qx = px + (x < px + (x1 + x2) / 2 ? x1 : x2), off = qx > x ? -0.3 : 0.3;
    for (let v = py + y1 + 0.5; v < py + y2; v += 0.5) if (hits(qx, v) && !walledOff(w, x, y, qx + off, v)) return void damageWall(w, w.mine!.st.slots[k * 2 + (x < px + (x1 + x2) / 2 ? 0 : 1)] - 1, dmg, fire, qx, v, 0, 0, src);
  });
}

/** What of the roof is down, x: whole lumps. */
const downTo = (w: World, way: MineWay): number => (w.mine!.st.n[MN.ticks] < T(way.begins) ? way.from : way.to + Math.floor((w.mine!.st.edge[0] - way.to) / MINE.lump + 1e-9) * MINE.lump);
/** The stretch that x lies in: [to what x, u/s the roof comes, u a wizard may be ahead of it]. */
const stretchAt = (way: MineWay, x: number): MineWay['roof'][number] => way.roof.find(([to]) => x < to) ?? way.roof[way.roof.length - 1];

function hurt(w: World, i: number, harm: number): void {
  const b = w.bodies;
  if (i < MAX_SEATS) { w.tally?.harm(w, i, -1, harm, 0, null); b.lastEl[i] = EL.earth; }
  b.hp[i] -= harm;
  w.events.push({ tick: w.clock[0], kind: 'hit', who: i, src: -1, x: b.x[i], y: b.y[i], amount: harm, look: EL.earth });
}

/** It has come down from `was` to `to`. */
function fall(w: World, was: number, to: number): void {
  const m = w.mine!.st, way = wayOf(w), [px, py] = PLACES[w.mine!.fight.place], b = w.bodies, wl = w.walls, X = px + to, rooms = w.mine!.fight.rooms!;
  m.n[MN.since] = 0;
  way.blocks.forEach(({ at }, k) => { if (at[0] < to) clearBlock(w, k); });
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] && wl.owner[k] !== TERRAIN && (wl.x1[k] + wl.x2[k]) / 2 < X) wl.type[k] = WALL.none;
  const ys = rooms.flatMap((r) => [r.from[1], r.to[1]]), old = m.n[MN.slot] - 1;
  if (old >= 0) wl.x1[old] = wl.x2[old] = X; else m.n[MN.slot] = raise(w, X, py + Math.min(...ys), X, py + Math.max(...ys)) + 1;
  for (let i = 0; i < MAX_BODIES; i++) {
    if (b.kind[i] === KIND.none || b.x[i] >= X) continue;
    if (b.kind[i] === KIND.wizard) { if (!b.downed[i]) hurt(w, i, Math.max(0, b.hp[i])); } else if (b.kind[i] === KIND.enemy) b.hp[i] = 0;
  }
  for (const r of rooms) if (r.to[0] > was && r.from[0] < to) w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: px + (Math.max(was, r.from[0]) + Math.min(to, r.to[0])) / 2, y: py + (r.from[1] + r.to[1]) / 2, amount: 2.5, look: EL.earth, ev: EV.wallBreak });
}

/** Stones out of the roof just ahead of its edge: one more now and then, and those that land. */
function stones(w: World): void {
  const m = w.mine!.st, b = w.bodies, q = MINE.stones, rooms = w.mine!.fight.rooms!, [px, py] = PLACES[w.mine!.fight.place];
  for (let k = 0; k < MINE_MOST.stones; k++) {
    if (!m.st[k] || --m.st[k]) continue;
    for (let i = 0; i < MAX_BODIES; i++) if (b.kind[i] !== KIND.none && alive(w, i) && !b.downed[i] && len(b.x[i] - m.sx[k], b.y[i] - m.sy[k]) < q.wide + b.r[i]) hurt(w, i, i < MAX_SEATS ? q.harm : q.kills);
    w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: m.sx[k], y: m.sy[k], amount: q.wide, look: EL.earth });
  }
  if (m.n[MN.ticks] % T(q.every)) return;
  const k = m.st.indexOf(0), r = rooms.filter((v) => v.to[0] > m.edge[0] + 0.5 && v.from[0] < m.edge[0] + q.ahead), u = nextFloat(w.rng), v = nextFloat(w.rng), which = nextFloat(w.rng);
  if (k < 0 || !r.length) return;
  const on = r[Math.floor(which * r.length)], x = m.edge[0] + 0.5 + (q.ahead - 0.5) * u * u, y = on.from[1] + 0.6 + (on.to[1] - on.from[1] - 1.2) * v; // (thicker by the edge)
  if (inRooms(rooms, x, y)) { m.sx[k] = px + x; m.sy[k] = py + y; m.st[k] = T(q.warns); }
}

/** The crowd. */
function waves(w: World, far: number): void {
  const { n, edge } = w.mine!.st, way = wayOf(w), b = w.bodies, [px, py] = PLACES[w.mine!.fight.place];
  let at = -1;
  way.stands.forEach((s, k) => { if (far >= s.past) at = k; });
  if (at < 0) return;
  // (never back to one they have been at: its crowd would begin anew each time somebody steps over the line)
  at = Math.max(at, n[MN.stand]);
  if (at !== n[MN.stand]) { n[MN.stand] = at; n[MN.wave] = 0; n[MN.out] = 0; n[MN.next] = T(way.stands[at].first ?? MINE.stirs); }
  const s = way.stands[at], wave = waveOf(way, at, n[MN.wave]), many = Math.ceil(wave.length * forParty(w, MINE.party.crowd));
  if (!wave.length || --n[MN.next] > 0) return;
  if (-n[MN.next] % T(MINE.apart) === 0) {
    let about = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) about++;
    if (about >= s.most * forParty(w, MINE.party.crowd)) { n[MN.next]++; return; } // (the rest wait below)
    // (out of each of them that the roof hasn't buried, in turn, two at a time where there are many)
    const all = s.from.map((k) => way.burrows[k]).filter(([x]) => x > edge[0] + 2), close = all.filter((at) => nearBurrow(w, at)), open = close.length ? close : all;
    for (let q = 0; q < 2 && open.length && n[MN.out] < many; q++) {
      const [x, y] = open[(n[MN.out] + n[MN.wave]) % open.length], who = wave[n[MN.out]++ % wave.length], i = spawnEnemy(w, FOE_ARCH[who], px + x, py + y, { face: atan2Turns(-y, 1) });
      if (i < 0) continue;
      b.down[i] = T(MINE.climbs);
      if (who === 'powder goblin' && w.twist) w.twist.has[i] = 1;
      if (who === 'shaman') giveElement(w, i, EL.fire);
    }
    if (n[MN.out] >= many || !open.length) { n[MN.wave]++; n[MN.out] = 0; n[MN.next] = T(s.every); }
  }
}
/** Is a wizard near enough to burrow `at` for the crowd to come out of that one rather than another? */
function nearBurrow(w: World, [x, y]: MineWay['burrows'][number]): boolean {
  const b = w.bodies, [px, py] = PLACES[w.mine!.fight.place];
  for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s) && len(b.x[s] - px - x, b.y[s] - py - y) < MINE.near) return true;
  return false;
}
/** Its waves one after the other, and the last three again and again. */
function waveOf(way: MineWay, stand: number, k: number): MineWay['stands'][number]['waves'][number] {
  const { waves: all } = way.stands[stand], again = Math.min(3, all.length);
  return all[k < all.length ? k : all.length - again + ((k - all.length) % again)] ?? [];
}

/** How fast the roof's edge comes on from x `edge`, u/s, with the last of them at `last`: at the pace of the stretch they are in, faster while they are further ahead than it lets them, and headlong once the last block has given. */
function paceAt(w: World, edge: number, last: number): number {
  const way = wayOf(w), [, pace, lead] = stretchAt(way, last), q = way.blocks.length - 1, ends = w.mine!.st.hp[q] <= 0 && edge < way.blocks[q].at[0];
  return ends && last - edge > MINE.chases.lead ? MINE.chases.pace : pace * (last - edge > lead ? MINE.hurries : 1);
}
/** The one furthest behind of those who stand, x; Infinity: nobody. */
function lastOf(w: World): number {
  let last = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s)) last = Math.min(last, w.bodies.x[s] - PLACES[w.mine!.fight.place][0]);
  return last;
}

/** Once a tick, with the fight on. True: every wizard who stands is out. */
export function tickMine(w: World): boolean {
  const m = w.mine!.st, n = m.n, b = w.bodies, way = wayOf(w), [px] = PLACES[w.mine!.fight.place];
  for (let k = 0; k < way.blocks.length; k++) if (m.hit[k] < T(9)) m.hit[k]++;
  if (n[MN.since] < T(99)) n[MN.since]++;
  n[MN.ticks]++;
  let last = lastOf(w), far = -Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s)) { far = Math.max(far, b.x[s] - px); }
  if (last === Infinity) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) last = Math.min(last, Math.max(b.x[s] - px, m.edge[0])); // (all down, and one may yet rise)
  if (last > way.out && last < Infinity && far > -Infinity) return true;
  if (n[MN.ticks] < T(way.begins)) return false;
  if (n[MN.ticks] === T(way.begins)) { m.edge[0] = way.to; fall(w, way.from, way.to); return false; }
  waves(w, far);
  const was = downTo(w, way);
  m.edge[0] = Math.min(way.out, m.edge[0] + paceAt(w, m.edge[0], last) / T(1));
  const to = downTo(w, way);
  if (to > was) fall(w, was, to);
  stones(w);
  return false;
}
/** Does everybody in it still keep their place? Until the roof begins to come down. */
export const mineSleeps = (w: World): boolean => !!w.mine && w.mine.st.n[MN.ticks] < T(wayOf(w).begins);

/** For whoever shows it, in the fight's own u: what is down, up to what x; where its edge is; s since a lump fell, and whether it has begun. */
export function mineNow(w: World): { to: number; edge: number; since: number; begun: boolean; secs: number } | null {
  if (!w.mine) return null;
  const m = w.mine.st, way = wayOf(w);
  return { to: downTo(w, way), edge: m.edge[0], since: m.n[MN.since] / T(1), begun: !mineSleeps(w), secs: m.n[MN.ticks] / T(1) };
}
/** s until the roof comes down on x (the fight's own u) if the wizards stay where they are; 0: it is under it. */
export function mineLeft(w: World, x: number): number {
  const way = wayOf(w), q = mineNow(w)!, lump = way.to + Math.ceil((x - way.to) / MINE.lump - 1e-9) * MINE.lump; // (the lump that x is under falls once the edge is at its end)
  let s = q.begun ? 0 : way.begins - q.secs, at = q.begun ? q.edge : way.to;
  if (x <= q.to) return 0;
  for (const last = Math.min(lastOf(w), Math.max(x, at)); at < lump; at += FINE) s += Math.min(FINE, lump - at) / paceAt(w, at, last);
  return s;
}
/** How much of block k is left, 0 to 1, and s since it was last hit. */
export const mineBlock = (w: World, k: number): { whole: number; hit: number } => ({ whole: Math.max(0, Math.min(1, w.mine!.st.hp[k] / holdsOf(w, k))), hit: w.mine!.st.hit[k] / T(1) });
/** How much burrow k stirs, 0 to 1: somebody is about to come out of it. */
export function mineStirs(w: World, k: number): number {
  const { n } = w.mine!.st, way = wayOf(w), s = way.stands[n[MN.stand]];
  return s?.from.includes(k) && (nearBurrow(w, way.burrows[k]) || !s.from.some((q) => nearBurrow(w, way.burrows[q]))) && waveOf(way, n[MN.stand], n[MN.wave]).length && way.burrows[k][0] > w.mine!.st.edge[0] + 2 ? Math.max(0, Math.min(1, 1 - n[MN.next] / T(MINE.stirs))) : 0;
}
/** The stones in the air: where each comes down, and the share of its warning that is over. */
export function mineStones(w: World): { k: number; x: number; y: number; t: number }[] {
  const m = w.mine!.st;
  return Array.from(m.st).flatMap((left, k) => (left ? [{ k, x: m.sx[k], y: m.sy[k], t: 1 - left / T(MINE.stones.warns) }] : []));
}
