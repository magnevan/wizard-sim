/**
 * A way whose roof falls in behind you (rated fights with `mine`, challenge.ts): the way out is at its far end, and reaching it is winning.
 *
 *   roof     comes down a section at a time, from the left. The next one cracks for MINE.warns s first. It buries whoever is still under it: enemies die, a wizard loses a share
 *            of their health and comes out on the far side. When everybody is far ahead of it, it hurries, so a lead is never worth more than MINE.lead u.
 *   props    a wall of rock or ice that a wizard has standing in the section that cracks holds it up for a while, once a section, and goes with it.
 *   blocks   rock that has come down already, and a tangle of timber, shut the way from wall to wall until they are shot, burnt or struck away. Timber goes fastest by Fire, but it was holding something up.
 *   sleepers everybody in it keeps their place until a wizard is near with nothing between, or hurts one of them.
 *
 * All of its state is in w.mine.st; its floors and walls are the fight's `rooms` (set-piece.ts), and view3d/mine.ts draws the rest. why: design/2027-01-02-a-mine-that-falls-in-behind-you
 */
import { WALL, solidWall } from './compile';
import { T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { walledOff } from './indoors';
import { inRooms } from './set-piece';
import { damageWall, wallAt } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TERRAIN, alive, type World } from './world';
import { PLACES, type Challenge, type MineWay } from './challenges';

export const MINE = {
  /** s a section cracks before it falls, s a prop holds it, and how many times faster the time goes while the last wizard is more than `lead` u from what has fallen. */
  warns: 4, holds: 10, hurries: 3, lead: 27,
  /** The share of a wizard's health the roof takes, and u past it where they come out. */
  buries: 1 / 3, out: 1.7,
  /** What a block can take, × what Fire does to timber, and s of roof it costs when timber goes. */
  rocks: 150, timber: 130, burns: 3, costs: 5,
  /** u from which a sleeper sees a wizard, and u round it in which the others wake with it. */
  sees: 10, with: 7,
} as const;
/** The most sections and blocks there can be. */
export const MINE_MOST = { sections: 20, blocks: 6 } as const;

/** `n`: MN. Per section: whether it was propped. Per block: what is left of it, ticks since it was last hit, and its two wall slots plus one, its near side and its far one. Per body: whether it is awake. */
export interface MineState { n: Int32Array; propped: Uint8Array; hp: Float64Array; hit: Int32Array; slots: Int32Array; woke: Uint8Array }
const MN = { fallen: 0, left: 1, held: 2, slot: 3, since: 4 } as const;
/** `fight` stays as it is while the mine is there, so it is no part of a snapshot. */
export interface Mine { readonly fight: Challenge; readonly st: MineState }
export const newMine = (fight: Challenge): Mine => ({ fight, st: {
  n: new Int32Array(5), propped: new Uint8Array(MINE_MOST.sections), hp: new Float64Array(MINE_MOST.blocks), hit: new Int32Array(MINE_MOST.blocks), slots: new Int32Array(MINE_MOST.blocks * 2), woke: new Uint8Array(MAX_BODIES),
} });

const standing = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
const wayOf = (w: World): MineWay => w.mine!.fight.mine!;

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
  m.n[MN.left] = T(way.sections[0][1]); m.n[MN.since] = T(99);
  way.blocks.forEach(({ kind, at: [x1, y1, x2, y2] }, k) => {
    m.hp[k] = MINE[kind]; m.hit[k] = T(9);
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

/** A blow of `dmg` on a block, with `fire` Fire runes in it, from body `by`. Only a wizard's counts: the others have a way round, or are glad of it. */
export function hitMine(w: World, block: number, dmg: number, fire: number, by: number): void {
  const m = w.mine!.st, { kind, at } = wayOf(w).blocks[block], [px, py] = PLACES[w.mine!.fight.place];
  if (by >= MAX_SEATS) return;
  m.hit[block] = 0;
  m.hp[block] -= dmg * (kind === 'timber' && fire > 0 ? MINE.burns : 1);
  if (m.hp[block] > 0) return;
  clearBlock(w, block);
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: px + (at[0] + at[2]) / 2, y: py + (at[1] + at[3]) / 2, amount: 1.5, look: kind === 'timber' ? EL.fire : EL.earth, ev: EV.wallBreak });
  if (kind !== 'timber' || m.n[MN.fallen] >= wayOf(w).sections.length) return;
  // (whoever holds it up has to hold it that much less long: its warning is never cut short)
  const cut = Math.max(0, Math.min(T(MINE.costs), m.n[MN.left] - T(MINE.warns)));
  m.n[MN.left] -= cut; m.n[MN.held] = Math.max(0, m.n[MN.held] - cut);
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

/** x up to where it has fallen, in the fight's own u. */
const fallenTo = (w: World, way: MineWay): number => (w.mine!.st.n[MN.fallen] ? way.sections[w.mine!.st.n[MN.fallen] - 1][0] : way.from);

/** Where a wizard comes out past the fallen roof: on the floor, and in nothing. */
function outAt(w: World, front: number, y: number): [x: number, y: number] {
  const way = wayOf(w), [px, py] = PLACES[w.mine!.fight.place];
  for (let dx = MINE.out; dx < 20; dx += 0.8) for (let k = 0; k < 50; k++) {
    const x = front + dx, v = y + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5;
    if (!inRooms(w.mine!.fight.rooms!, x, v) || wallAt(w, px + x, py + v, 0.55, -1, true) >= 0 || way.blocks.some((b, q) => w.mine!.st.hp[q] > 0 && x > b.at[0] - 0.9 && x < b.at[2] + 0.9 && v > b.at[1] && v < b.at[3])) continue;
    return [x, v];
  }
  return [front + MINE.out, y];
}

/** The next section comes down. */
function fall(w: World): void {
  const m = w.mine!.st, way = wayOf(w), [px, py] = PLACES[w.mine!.fight.place], b = w.bodies, wl = w.walls, was = fallenTo(w, way), front = way.sections[m.n[MN.fallen]][0], X = px + front;
  m.n[MN.fallen]++; m.n[MN.since] = 0; m.n[MN.held] = 0;
  m.n[MN.left] = m.n[MN.fallen] < way.sections.length ? T(way.sections[m.n[MN.fallen]][1]) : 0;
  way.blocks.forEach(({ at }, k) => { if (at[0] < front) clearBlock(w, k); });
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] && wl.owner[k] !== TERRAIN && (wl.x1[k] + wl.x2[k]) / 2 < X) wl.type[k] = WALL.none;
  const ys = w.mine!.fight.rooms!.flatMap((r) => [r.from[1], r.to[1]]), top = py + Math.min(...ys), low = py + Math.max(...ys);
  if (m.n[MN.slot]) wl.type[m.n[MN.slot] - 1] = WALL.none;
  m.n[MN.slot] = raise(w, X, top, X, low) + 1;
  for (let i = 0; i < MAX_BODIES; i++) {
    if (b.kind[i] === KIND.none || b.x[i] - b.r[i] * 0.5 >= X) continue;
    if (i >= MAX_SEATS) { if (b.kind[i] === KIND.enemy) b.hp[i] = 0; continue; }
    if (b.kind[i] !== KIND.wizard) continue;
    if (!b.downed[i]) {
      const harm = b.maxHp[i] * MINE.buries;
      w.tally?.harm(w, i, -1, harm, 0, null);
      b.hp[i] = b.hp[i] - harm < 1e-6 ? Math.min(0, b.hp[i] - harm) : b.hp[i] - harm; // (three thirds are all of it)
       b.lastEl[i] = EL.earth;
      w.events.push({ tick: w.clock[0], kind: 'hit', who: i, src: -1, x: b.x[i], y: b.y[i], amount: harm, look: EL.earth });
    }
    const [x, y] = outAt(w, front, b.y[i] - py);
    b.x[i] = px + x; b.y[i] = py + y; b.vx[i] = b.vy[i] = b.ky[i] = 0; b.kx[i] = 5;
  }
  for (const r of w.mine!.fight.rooms!) if (r.to[0] > was && r.from[0] < front) w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: px + (Math.max(was, r.from[0]) + Math.min(front, r.to[0])) / 2, y: py + (r.from[1] + r.to[1]) / 2, amount: 2.5, look: EL.earth, ev: EV.wallBreak });
}

/** Does a wizard's own rock or ice stand between these two x? */
function propIn(w: World, x1: number, x2: number): boolean {
  const wl = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) if (solidWall(wl.type[k]) && wl.owner[k] >= 0 && wl.owner[k] < MAX_SEATS) { const x = (wl.x1[k] + wl.x2[k]) / 2; if (x > x1 && x < x2) return true; }
  return false;
}

/** Once a tick, with the fight on. True: every wizard who stands is out. */
export function tickMine(w: World): boolean {
  const m = w.mine!.st, n = m.n, b = w.bodies, way = wayOf(w), [px] = PLACES[w.mine!.fight.place];
  for (let k = 0; k < way.blocks.length; k++) if (m.hit[k] < T(9)) m.hit[k]++;
  if (n[MN.since] < T(99)) n[MN.since]++;
  let last = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s)) last = Math.min(last, b.x[s] - px);
  if (last > way.out && last < Infinity) return true;
  wake(w);
  if (n[MN.fallen] >= way.sections.length) return false;
  const k = n[MN.fallen], from = fallenTo(w, way), [to] = way.sections[k];
  if (n[MN.held] > 0) { n[MN.held]--; n[MN.left]--; }
  else n[MN.left] -= n[MN.left] > T(MINE.warns) && last < Infinity && last - from > MINE.lead ? Math.min(MINE.hurries, n[MN.left] - T(MINE.warns)) : 1;
  if (n[MN.left] <= T(MINE.warns) && !m.propped[k] && propIn(w, px + from, px + to)) { m.propped[k] = 1; n[MN.held] = T(MINE.holds); n[MN.left] += T(MINE.holds); }
  if (n[MN.left] <= 0) fall(w);
  return false;
}

/** Who has seen a wizard, or been hurt, wakes and tells those about. */
function wake(w: World): void {
  const m = w.mine!.st, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy) { m.woke[i] = 0; continue; }
    if (m.woke[i]) continue;
    let up = b.hp[i] < b.maxHp[i];
    for (let s = 0; s < MAX_SEATS && !up; s++) up = standing(w, s) && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < MINE.sees && !walledOff(w, b.x[i], b.y[i], b.x[s], b.y[s]);
    if (!up) continue;
    for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (b.kind[j] === KIND.enemy && alive(w, j) && len(b.x[j] - b.x[i], b.y[j] - b.y[i]) < MINE.with) m.woke[j] = 1;
    m.woke[i] = 1;
  }
}
/** Does enemy i still keep their place? */
export const mineSleeps = (w: World, i: number): boolean => !!w.mine && !w.mine.st.woke[i];

/**
 * For whoever shows it, in the fight's own u: how many sections have fallen and s since the last did, up to what x, where the next ends, s until it falls, whether it cracks, and s a prop holds it yet (0: none). `next` is null with none left.
 */
export function mineNow(w: World): { fallen: number; since: number; to: number; next: { to: number; secs: number; cracks: boolean; held: number } | null } | null {
  if (!w.mine) return null;
  const m = w.mine.st, way = wayOf(w);
  const k = m.n[MN.fallen], secs = m.n[MN.left] / T(1);
  return { fallen: k, since: m.n[MN.since] / T(1), to: fallenTo(w, way), next: k < way.sections.length ? { to: way.sections[k][0], secs, cracks: secs <= MINE.warns || m.n[MN.held] > 0, held: m.n[MN.held] / T(1) } : null };
}
/** How much of block k is left, 0 to 1, and s since it was last hit. */
export const mineBlock = (w: World, k: number): { whole: number; hit: number } => ({ whole: Math.max(0, w.mine!.st.hp[k] / MINE[wayOf(w).blocks[k].kind]), hit: w.mine!.st.hit[k] / T(1) });
