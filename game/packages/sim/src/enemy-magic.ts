/**
 * Magic that enemies hold: a goblin shaman's pane of glass, and the portals shamans haul open.
 *
 *   GLASS    a barrier like a wizard's (walls.ts), owned by the shaman's body: it stops the party's bodies, shots and beams, and
 *            lets goblins and their shots through. A shaman has no Concentration, so the pane is held by a pool of its own
 *            (Walls.hp), which blows and Arcane drain by the rates that drain a wizard's. It goes with its owner. He
 *            stays behind it, so you beat it down or go round it.
 *   PORTAL   a rip that one or two shamans haul open and hold. Goblins come through while a holder is at his place and can act.
 *            Bring the holders down and it stays open, with nobody coming. Any Arcane hit, on the portal, on a holder or
 *            on a holder's glass, undoes the lot: the portal shuts, the glass bursts, the holders reel.
 *            (Not while a mode keeps it `firm`: then the hit only bites.)
 *   SPELLS   a shaman with an element of his own and no portal to hold casts (casters.ts), and with CASTERS.trades priests and necromancers too (trades.ts).
 *
 * What spells meet of a portal is a row of bodies across it (ARCH.tear, Archetype.onlyArcane), so whatever form Arcane takes finds it;
 * everything else goes through as if it weren't there. What picks its own target (a turret, lightning's jumps) picks the holders. A mode has all this by `withEnemyMagic`, and lays its portals with `layRift`.
 * why: code/2026-12-24-enemies-hold-magic
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { WALL } from './compile';
import { castStand, castsMagic, tickCaster, undoCaster } from './casters';
import { forgetShade, newShades, tickShades } from './shades';
import { callsNow, forgetTrade, newTrades, plies, raises, tickTrades } from './trades';
import { T } from './config';
import { EL, N_EL } from './elements';
import { angleDiff, len } from './geom';
import type { EnemyRules, Mode } from './mode';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { breakGlass, damageWall, isEnemyGlass, paneOf } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TEAM, type EnemyMagic, type World } from './world';

export const HEX = {
  /** The pane: its pool, its width and how far in front of him it stands, u. */
  pool: 8, wide: 2.8, ahead: 1.3,
  /** What each point of a blow takes out of that pool: his own number, apart from a wizard's CASTING.barrierBlow. */
  blow: 0.25,
  /** u to the nearest wizard or ally at which he raises it, and past which one with no portal lets it go and follows. */
  raise: 11, lets: 14,
  /** The same for one who holds a portal: a wizard who could reach it is worth a pane, u. */
  guards: 22,
  /** How far to either side of the way his portal opens a holder's pane comes round after a wizard, turns, and how fast, turns a second. */
  shifts: { most: 0.07, turns: 0.05 },
  /** How much further than `ahead` he can be from it before he lets it go, u. */
  stray: 1,
  /** s after a pane has gone before he raises another, and after one he let go himself. */
  again: 8, soon: 1,
  /** s a rip takes to haul open, and s the holders reel when it is shut on them. */
  haul: 2.5, reel: 2.5,
  /** s before the first goblin comes through, and between two. */
  first: 0.6, every: 1.6,
  /** u from the portal's edge to where its holder stands, and how near that he has to be to hold it. */
  beside: 0.7, near: 0.9,
  /** s between two flinches of a portal that Arcane can't shut yet. */
  bites: 0.4,
  /** How wide a tear's body is (radius), so how far apart they stand across the portal. */
  tear: 0.7,
} as const;

/** What one frozen counts for (riftRoom), and how many times its cap a portal's goblins may be, ice or no ice. */
const ROOM = { frozen: 0.5, most: 1.5 } as const;

export const MAX_RIFTS = 4;
/** What a rift is: nothing there; a rip nobody has hold of; being hauled open; open (held or not); shut by Arcane. */
export const RIFT = { none: 0, rip: 1, hauling: 2, open: 3, shut: 4 } as const;

export const newMagic = (): EnemyMagic => ({
  st: new Uint8Array(MAX_RIFTS), t: new Int32Array(MAX_RIFTS), x: new Float64Array(MAX_RIFTS), y: new Float64Array(MAX_RIFTS), face: new Float64Array(MAX_RIFTS), half: new Float64Array(MAX_RIFTS),
  by: new Int16Array(MAX_RIFTS * 2).fill(-1), next: new Int32Array(MAX_RIFTS), cap: new Uint8Array(MAX_RIFTS), firm: new Int32Array(MAX_RIFTS), bit: new Int32Array(MAX_RIFTS).fill(-9999),
  tear: new Uint8Array(MAX_BODIES), from: new Uint8Array(MAX_BODIES), glassT: new Int32Array(MAX_BODIES),
  el: new Uint8Array(MAX_BODIES), cast: new Int32Array(MAX_BODIES), rest: new Int32Array(MAX_BODIES), onto: new Int16Array(MAX_BODIES), was: new Float64Array(MAX_BODIES), face0: new Float64Array(MAX_BODIES),
  cx: new Float64Array(MAX_BODIES), cy: new Float64Array(MAX_BODIES), laid: new Int32Array(MAX_BODIES), side: new Uint8Array(MAX_BODIES), undone: new Int32Array(MAX_BODIES),
  lx: new Float64Array(MAX_BODIES), ly: new Float64Array(MAX_BODIES), lonto: new Int16Array(MAX_BODIES),
});

const isShaman = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && w.bodies.arch[i] === ARCH.shaman;
const canAct = (w: World, i: number): boolean => !w.bodies.stun[i] && !w.bodies.frozen[i] && !w.bodies.down[i];

/** Leaves a rip at (x, y), `half` u to either side, that opens towards `face` (turns). `cap`: the most goblins out of it at once. */
export function layRift(w: World, k: number, x: number, y: number, face: number, half: number, cap: number): void {
  const m = w.magic!;
  clearRift(w, k);
  m.st[k] = RIFT.rip; m.t[k] = 0; m.x[k] = x; m.y[k] = y; m.face[k] = face; m.half[k] = half; m.cap[k] = cap;
}

/** Sends shaman i to haul rift k open and hold it, at its left end (side 0) or its right (1). */
export function holdRift(w: World, k: number, side: 0 | 1, i: number): void { w.magic!.by[k * 2 + side] = i; }

/** Rift k stands open from the start: for one that was open before anybody came. */
export function openRift(w: World, k: number): void {
  const m = w.magic!;
  if (m.st[k] !== RIFT.rip) return;
  m.st[k] = RIFT.open; m.t[k] = 0; m.next[k] = T(HEX.first);
  layTears(w, k);
}

/** Takes rift k away without a trace. */
export function clearRift(w: World, k: number): void {
  const m = w.magic!;
  dropTears(w, k);
  m.st[k] = RIFT.none; m.t[k] = 0; m.by[k * 2] = m.by[k * 2 + 1] = -1;
  for (let i = 0; i < m.from.length; i++) if (m.from[i] === k + 1) m.from[i] = 0;
}

function dropTears(w: World, k: number): void {
  const m = w.magic!;
  for (let i = MAX_SEATS; i < m.tear.length; i++) if (m.tear[i] === k + 1) { m.tear[i] = 0; w.bodies.kind[i] = KIND.none; }
}

/** The rift body i has hold of, or -1. */
export function riftHeldBy(w: World, i: number): number {
  const m = w.magic;
  if (!m || i < MAX_SEATS) return -1;
  for (let n = 0; n < m.by.length; n++) if (m.by[n] === i && (m.st[n >> 1] === RIFT.hauling || m.st[n >> 1] === RIFT.open)) return n >> 1;
  return -1;
}

/** Where the holder at an end of rift k stands: past its edge, a little out in front. */
export function holderSpot(w: World, k: number, side: number): [number, number] {
  const m = w.magic!, fx = cosTurns(m.face[k]), fy = sinTurns(m.face[k]), s = (side ? 1 : -1) * (m.half[k] + HEX.beside);
  return [m.x[k] - fy * s + fx * 0.3, m.y[k] + fx * s + fy * 0.3];
}

/** Is somebody holding rift k this moment: at his place, and able to? */
export function riftHeld(w: World, k: number): boolean {
  const m = w.magic!, b = w.bodies;
  for (let side = 0; side < 2; side++) {
    const i = m.by[k * 2 + side];
    if (i < 0 || !isShaman(w, i) || !canAct(w, i)) continue;
    const [x, y] = holderSpot(w, k, side);
    if (len(b.x[i] - x, b.y[i] - y) <= HEX.near) return true;
  }
  return false;
}

/** Arcane has met rift k: unless it is being hauled wider just then (`firm`: it flinches, and they stagger), it shuts, its holders' glass bursts, and they reel. */
export function shutRift(w: World, k: number): void {
  const m = w.magic!, b = w.bodies;
  if (m.st[k] !== RIFT.hauling && m.st[k] !== RIFT.open) return;
  if (m.firm[k] > 0) { if (w.clock[0] - m.bit[k] >= T(HEX.bites)) m.bit[k] = w.clock[0]; return; }
  m.st[k] = RIFT.shut; m.t[k] = 0;
  dropTears(w, k);
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.riftShut, who: k, x: m.x[k], y: m.y[k], amount: m.half[k], look: EL.arcane });
  for (let side = 0; side < 2; side++) {
    const i = m.by[k * 2 + side];
    m.by[k * 2 + side] = -1;
    if (i < 0 || !isShaman(w, i)) continue;
    const pane = paneOf(w, i);
    if (pane >= 0) breakGlass(w, pane);
    b.stun[i] = Math.max(b.stun[i], T(HEX.reel));
  }
}

/** Does body i, an enemy, hold magic Arcane can reach (glass, a portal, or an element to cast), or is it a portal itself? */
export const enemyHolds = (w: World, i: number): boolean => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && (paneOf(w, i) >= 0 || riftHeldBy(w, i) >= 0 || !!w.magic?.tear[i] || castsMagic(w, i) || raises(w, i));

/** Enemy body i has been hit with disruption `d`: a portal it holds shuts and all it held goes, or it is undone (casters.ts undoCaster). Returns the D that met something, as held.ts disruptSeat does. */
export function disruptEnemy(w: World, i: number, d: number): number {
  if (d <= 0 || !enemyHolds(w, i)) return 0;
  const k = w.magic!.tear[i] ? w.magic!.tear[i] - 1 : riftHeldBy(w, i);
  if (k >= 0) { shutRift(w, k); return d; }
  undoCaster(w, i);
  return d;
}

/** Takes `amount` out of the pool that holds pane k; it bursts when that is empty. */
export function drainGlass(w: World, k: number, amount: number): void {
  if ((w.walls.hp[k] -= amount) <= 0) breakGlass(w, k);
}

/** A blow, shot or beam has met an enemy's pane k: `dmg` and `disrupt` as walls.ts damageWall has them. Arcane goes through it to its owner: a portal he holds shuts, or he is undone. */
export function hitGlass(w: World, k: number, dmg: number, disrupt: number): void {
  if (disrupt > 0) { disruptEnemy(w, w.walls.owner[k], disrupt); return; }
  drainGlass(w, k, HEX.blow * dmg);
}

/** Arcane of disruption `d` from body `src` lands on an area: the enemies' panes that reach into it (`inside`, asked at points along each) take it. Not those of `struck`, the bodies it hit: theirs have (disruptEnemy). */
export function disruptPanes(w: World, src: number, d: number, struck: readonly number[], inside: (x: number, y: number) => boolean): void {
  if (!(w.magic || w.klass) || d <= 0 || w.bodies.team[src] === TEAM.enemies) return;
  const wl = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!isEnemyGlass(w, k) || struck.includes(wl.owner[k])) continue;
    for (let n = 0; n <= 4; n++) {
      const x = wl.x1[k] + ((wl.x2[k] - wl.x1[k]) * n) / 4, y = wl.y1[k] + ((wl.y2[k] - wl.y1[k]) * n) / 4;
      if (inside(x, y)) { damageWall(w, k, 0, 0, x, y, d); break; }
    }
  }
}

/** The nearest wizard on their feet to body i, or ally if `allies`, and how far; -1 for none. */
function nearestOf(w: World, i: number, allies: boolean): [number, number] {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let s = 0; s < b.kind.length; s++) {
    if (b.team[s] !== TEAM.players || b.downed[s] || (b.kind[s] !== KIND.wizard && !(allies && b.kind[s] === KIND.ally))) continue;
    const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (d < bd) { bd = d; best = s; }
  }
  return [best, bd];
}

/** Shaman i puts a pane in front of body `of` (himself, or a friend), towards `f` (turns). False: there is no room for one more. */
function raiseGlass(w: World, i: number, f: number, of = i): boolean {
  const wl = w.walls, b = w.bodies, k = wl.type.findIndex((type, n) => !type && !(wl.charge[n] > 0));
  if (k < 0) return false;
  const dx = cosTurns(f), dy = sinTurns(f), x = b.x[of] + dx * HEX.ahead, y = b.y[of] + dy * HEX.ahead, h = HEX.wide / 2;
  wl.type[k] = WALL.barrier; wl.owner[k] = i; wl.born[k] = w.clock[0]; wl.charge[k] = 0; wl.bit[k] = -T(1);
  wl.x1[k] = x - dy * h; wl.y1[k] = y + dx * h; wl.x2[k] = x + dy * h; wl.y2[k] = y - dx * h;
  wl.hp[k] = wl.maxHp[k] = HEX.pool;
  wl.els.fill(0, k * N_EL, (k + 1) * N_EL); wl.els[k * N_EL + EL.shield - 1] = 1;
  return true;
}

/** A holder's pane k comes round after the nearest wizard, slowly, and never far from the way his portal opens (`face`): his sides stay open. */
function shiftGlass(w: World, i: number, k: number, face: number, at: number): void {
  const wl = w.walls, b = w.bodies, s = HEX.shifts, now = atan2Turns((wl.y1[k] + wl.y2[k]) / 2 - b.y[i], (wl.x1[k] + wl.x2[k]) / 2 - b.x[i]);
  const to = face + Math.max(-s.most, Math.min(s.most, angleDiff(at, face))), f = now + Math.max(-s.turns / 60, Math.min(s.turns / 60, angleDiff(to, now)));
  const dx = cosTurns(f), dy = sinTurns(f), x = b.x[i] + dx * HEX.ahead, y = b.y[i] + dy * HEX.ahead, h = HEX.wide / 2;
  wl.x1[k] = x - dy * h; wl.y1[k] = y + dx * h; wl.x2[k] = x + dy * h; wl.y2[k] = y - dx * h;
}

/** Panes whose owner is gone go too. After the tick's deaths (step.ts), before a slot can be used again. */
export function dropOrphans(w: World): void {
  const wl = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] && wl.owner[k] >= MAX_SEATS && !(w.bodies.kind[wl.owner[k]] === KIND.enemy && w.bodies.hp[wl.owner[k]] > 0)) breakGlass(w, k);
}

const seated = (w: World): number => w.seats.active.reduce((n, a) => n + a, 0);

/** One tick of the portals and of the shamans' glass. */
export function tickMagic(w: World): void {
  const m = w.magic!, b = w.bodies;
  for (let k = 0; k < MAX_RIFTS; k++) {
    if (!m.st[k]) continue;
    if (m.firm[k] > 0) m.firm[k]--;
    for (let n = k * 2; n < k * 2 + 2; n++) if (m.by[n] >= 0 && !isShaman(w, m.by[n])) m.by[n] = -1;
    const held = riftHeld(w, k);
    if (m.st[k] === RIFT.rip) {
      if (!held) continue;
      m.st[k] = RIFT.hauling; m.t[k] = 0;
      layTears(w, k);
    } else if (m.st[k] === RIFT.hauling) {
      if (m.by[k * 2] < 0 && m.by[k * 2 + 1] < 0) { dropTears(w, k); m.st[k] = RIFT.rip; m.t[k] = 0; continue; } // whoever hauled it is down: it falls back to a rip
      if (held && ++m.t[k] >= T(HEX.haul)) {
        m.st[k] = RIFT.open; m.t[k] = 0; m.next[k] = T(HEX.first);
        w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.riftOpen, who: k, x: m.x[k], y: m.y[k], amount: m.half[k], look: EL.arcane });
      }
    } else if (m.st[k] === RIFT.open) {
      m.t[k]++;
      if (held && --m.next[k] <= 0) comeThrough(w, k);
    } else m.t[k]++;
  }
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    if (raises(w, i) && m.undone[i] > 0) m.undone[i]--;
    if (!isShaman(w, i) && !(b.kind[i] === KIND.enemy && b.hp[i] > 0 && m.el[i] && (w.mode.enemies?.casts?.(w, i) || plies(w, i)))) continue;
    const holds = riftOf(w, i);
    if (holds < 0 && m.el[i]) { if (m.glassT[i] > 0) m.glassT[i]--; tickCaster(w, i, (of, f) => raiseGlass(w, i, f, of)); continue; }
    if (m.undone[i] > 0) m.undone[i]--;
    let pane = paneOf(w, i);
    // sent or thrown away from his glass, he has let go of it
    if (pane >= 0 && strayed(w, i, pane)) { breakGlass(w, pane, true); m.glassT[i] = T(HEX.soon); pane = -1; }
    if (holds >= 0 && riftHeld(w, holds)) b.face[i] = m.face[holds];
    if (m.glassT[i] > 0) { m.glassT[i]--; continue; }
    if (!canAct(w, i)) continue;
    // (a holder's pane covers the way his portal opens, and leaves his sides open; allies are no reason to put it up, for they leave portals alone)
    const [t, d] = nearestOf(w, i, holds < 0);
    if (pane >= 0 && holds >= 0 && t >= 0) shiftGlass(w, i, pane, m.face[holds], atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]));
    if (pane >= 0) { if (holds < 0 && d > HEX.lets) { breakGlass(w, pane, true); m.glassT[i] = T(HEX.soon); } continue; }
    // one sent to a portal gets there first
    if (t >= 0 && d <= (holds < 0 ? HEX.raise : HEX.guards) && (holds < 0 || riftHeldBy(w, i) >= 0)) raiseGlass(w, i, holds < 0 ? atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]) : m.face[holds]);
  }
}

/** Does enemy i cast an element of his own, and nothing else? (A necromancer by his trade calls up the dead, and looses bolts like one without.) */
const castsOnly = (w: World, i: number): boolean => castsMagic(w, i) && !raises(w, i);

/** Is body i too far from its pane k to be behind it? */
function strayed(w: World, i: number, k: number): boolean {
  const wl = w.walls, b = w.bodies;
  return len((wl.x1[k] + wl.x2[k]) / 2 - b.x[i], (wl.y1[k] + wl.y2[k]) / 2 - b.y[i]) > HEX.ahead + HEX.stray;
}

/** The rift shaman i has been sent to, whether he has hold of it yet or not; -1 for none. */
function riftOf(w: World, i: number): number {
  const n = w.magic!.by.indexOf(i);
  return n < 0 ? -1 : n >> 1;
}

/** The bodies across rift k's opening: those there already move over, and more are laid if it needs them. */
function layTears(w: World, k: number): void {
  const m = w.magic!, b = w.bodies, fx = cosTurns(m.face[k]), fy = sinTurns(m.face[k]), n = Math.max(1, Math.ceil(m.half[k] / HEX.tear));
  let at = MAX_SEATS;
  for (let j = 0; j < n; j++) {
    const s = m.half[k] * ((2 * j + 1) / n - 1), x = m.x[k] - fy * s, y = m.y[k] + fx * s;
    while (at < MAX_BODIES && m.tear[at] !== k + 1) at++;
    if (at < MAX_BODIES) { b.x[at] = x; b.y[at] = y; at++; continue; }
    const i = spawnEnemy(w, ARCH.tear, x, y, { r: HEX.tear, face: m.face[k] });
    if (i >= 0) m.tear[i] = k + 1;
  }
}

/**
 * Is there room for one more out of rift k: fewer of its goblins there than `cap`, and half as many again for each of `n` wizards past
 * the first? One in ice counts for half, or freezing them would stop the rest from coming; but there are never more than ROOM.most of those in all.
 */
export function riftRoom(w: World, k: number, cap: number, n = seated(w)): boolean {
  const m = w.magic!, b = w.bodies, most = Math.round(cap * (0.5 + 0.5 * n));
  let out = 0, all = 0;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (m.from[i] === k + 1 && b.kind[i] === KIND.enemy) { all++; out += b.frozen[i] ? ROOM.frozen : 1; }
  return out < most && all < most * ROOM.most;
}

/** A goblin steps out of rift k, if there is room for it. */
function comeThrough(w: World, k: number): void {
  const m = w.magic!;
  if (riftRoom(w, k, m.cap[k]) && sendThrough(w, k, ARCH.swarmer)) m.next[k] = T(HEX.every);
}

/** One of kind `arch` steps out of rift k. Its slot, or 0 when the world is full. */
export function sendThrough(w: World, k: number, arch: number): number {
  const m = w.magic!, b = w.bodies;
  // they come out across its width in turn, by the clock
  const s = m.half[k] * 0.6 * (((w.clock[0] * 0.618034) % 1) * 2 - 1), fx = cosTurns(m.face[k]), fy = sinTurns(m.face[k]);
  const i = spawnEnemy(w, arch, m.x[k] - fy * s + fx * 0.4, m.y[k] + fx * s + fy * 0.4, { face: m.face[k] });
  if (i < 0) return 0;
  m.from[i] = k + 1;
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.riftOut, who: i, x: b.x[i], y: b.y[i], look: EL.arcane });
  return i;
}

/** Rift k, open, is `half` u wide to either side from now on: whoever holds it goes along with its edges, their glass with them. */
export function widenRift(w: World, k: number, half: number): void {
  const m = w.magic!, b = w.bodies, wl = w.walls, was = [0, 1].map((side) => holderSpot(w, k, side));
  if (m.st[k] !== RIFT.open || m.half[k] === half) return;
  m.half[k] = half;
  layTears(w, k);
  for (const side of [0, 1]) {
    const i = m.by[k * 2 + side], [x, y] = holderSpot(w, k, side), dx = x - was[side][0], dy = y - was[side][1];
    if (i < 0 || !canAct(w, i)) continue;
    b.x[i] += dx; b.y[i] += dy;
    const pane = paneOf(w, i);
    if (pane >= 0) { wl.x1[pane] += dx; wl.x2[pane] += dx; wl.y1[pane] += dy; wl.y2[pane] += dy; }
  }
}

/** Rift k, open, is `half` u wide to either side from now on, with nobody holding it. */
export function gapeRift(w: World, k: number, half: number): void {
  const m = w.magic!;
  if (m.st[k] !== RIFT.open || m.half[k] === half) return;
  if (half < m.half[k]) dropTears(w, k);
  m.half[k] = half;
  layTears(w, k);
}

/** Forgets what body slot i was, and lets go of what it held. */
function forget(w: World, i: number): void {
  const m = w.magic!, pane = paneOf(w, i);
  if (pane >= 0) breakGlass(w, pane, true);
  for (let n = 0; n < m.by.length; n++) if (m.by[n] === i) m.by[n] = -1;
  m.tear[i] = m.from[i] = m.el[i] = 0; m.glassT[i] = m.cast[i] = m.rest[i] = m.laid[i] = m.undone[i] = 0;
}

/** A mode whose shamans raise glass and hold portals. */
export function withEnemyMagic(mode: Mode): Mode {
  const own = mode.enemies;
  const enemies: EnemyRules = {
    ...own,
    restAt: (w, i) => {
      const n = isShaman(w, i) ? w.magic!.by.indexOf(i) : -1;
      if (n >= 0) return holderSpot(w, n >> 1, n & 1);
      const at = callsNow(w, i);
      if (at) return [w.bodies.x[i], w.bodies.y[i], 1, atan2Turns(at[1] - w.bodies.y[i], at[0] - w.bodies.x[i])];
      return castsMagic(w, i) && w.magic!.cast[i] ? [w.bodies.x[i], w.bodies.y[i]] : own?.restAt?.(w, i);
    },
    // one with an element looses no bolts
    shotRange: (w, i) => (castsOnly(w, i) && (!w.trip || w.magic!.cast[i] || plies(w, i)) ? 0 : own?.shotRange?.(w, i)),
    // behind his glass he stays where he is; a caster moves on a few steps between two spells
    standoff: (w, i, t) => own?.staysAt?.(w, i) ?? (castsOnly(w, i) ? castStand(w, i, t) : isShaman(w, i) && paneOf(w, i) >= 0 ? [w.bodies.x[i], w.bodies.y[i]] : own?.standoff?.(w, i, t)),
  };
  return {
    ...mode, enemies,
    state: (w, opts) => { mode.state?.(w, opts); w.magic = newMagic(); w.trades = newTrades(); if (mode.shades) w.shades = newShades(); },
    pools: (w) => [...(mode.pools?.(w) ?? []), w.magic!, w.trades!, ...(w.shades ? [w.shades] : [])],
    onSpawn: (w, i) => { mode.onSpawn?.(w, i); if (w.magic) { forget(w, i); forgetTrade(w, i); } if (w.shades) forgetShade(w, i); },
    director: (w) => { mode.director(w); tickMagic(w); tickTrades(w); if (w.shades) tickShades(w); },
  };
}

/** Is body i a piece of a portal: something only Arcane can touch? */
export const isTear = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && !!ARCHETYPES[w.bodies.arch[i]].onlyArcane;
/** Is body i such a piece, with no Arcane in what is about to meet it (els at `at`)? Then it goes through. */
export const passesTear = (w: World, i: number, els: Uint8Array, at: number): boolean => isTear(w, i) && !els[at * N_EL + EL.arcane - 1];
