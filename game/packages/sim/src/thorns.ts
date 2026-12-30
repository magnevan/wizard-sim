/**
 * A ring of old stones that closes (the stop `stones`, trip-stops.ts). Once somebody stands well inside it, thorns grow up in the gaps
 * between the stones, first on the far side and last behind whoever came in, and stand until the fight is over. Nobody walks through
 * them, and Blink stops short of them. Fire burns a way out, and what was burnt grows again after a while.
 *
 * The thorns are living hedges (walls.ts: rock with Life in it) that nobody cast: their owner is WILD. The stones are the room's own
 * markers `thorn-<n>`, in order round the ring. What grows where is kept in w.trip.thorns.
 * why: design/2026-12-27-a-ring-that-closes
 */
import { WALL } from './compile';
import { T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { markerOf, type RoomDef } from './room';
import { segDist } from './walls';
import { alive, EV, KIND, MAX_WALLS, WILD, type World } from './world';

export const THORNS = {
  /** u of hedge in one piece at the most, and what it can take: Fire counts for STRUCT.hedgeBurn times as much. */
  piece: 3.4, hp: 150,
  /** s from the first gap to close until the last, and until a piece that was burnt or cut down grows again. */
  closes: 3, again: 12,
  /** u from its line that a body keeps a piece from coming up, and that a blink ends short of it. */
  room: 0.9, short: 1.1,
} as const;
/** Pieces round a ring at the most. */
const MOST = 60;
/** w.trip.thorns: ticks since it began to close (0: it hasn't, below: it has opened and stays so until the fight starts over); then for each piece the wall it is, plus one, or minus the ticks until it may grow. */
export const THORN_SLOTS = 1 + MOST;

interface Piece { x1: number; y1: number; x2: number; y2: number; /** Its share of the way round, 0 to 1. */ at: number }
let last: { def: RoomDef; pieces: Piece[] } | undefined;
/** Where thorns grow in this room: every gap in pieces, from stone to stone. */
export function thornPieces(def: RoomDef): readonly Piece[] {
  if (last?.def === def) return last.pieces;
  const pieces: Piece[] = [], stones: { x: number; y: number }[] = [];
  for (let m = markerOf(def, 'thorn-0'); m; m = markerOf(def, `thorn-${stones.length}`)) stones.push(m);
  stones.forEach((a, n) => {
    const b = stones[(n + 1) % stones.length], count = Math.ceil(len(b.x - a.x, b.y - a.y) / THORNS.piece), on = (u: number): [number, number] => [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u];
    for (let k = 0; k < count && pieces.length < MOST; k++) { const [x1, y1] = on(k / count), [x2, y2] = on((k + 1) / count); pieces.push({ x1, y1, x2, y2, at: (n + (k + 0.5) / count) / stones.length }); }
  });
  last = { def, pieces };
  return pieces;
}

/** The share of the way from (x, y) to (tx, ty) where it crosses a hedge, or undefined. */
function crossing(x: number, y: number, tx: number, ty: number, p: { x1: number; y1: number; x2: number; y2: number }): number | undefined {
  const ex = p.x2 - p.x1, ey = p.y2 - p.y1, cross = (tx - x) * ey - (ty - y) * ex;
  if (Math.abs(cross) < 1e-9) return undefined;
  const u = ((p.x1 - x) * ey - (p.y1 - y) * ex) / cross, v = ((p.x1 - x) * (ty - y) - (p.y1 - y) * (tx - x)) / cross;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? u : undefined;
}
const own = (w: World, k: number): boolean => w.walls.owner[k] === WILD && w.walls.type[k] === WALL.rock;
/** Is the ring closing, or closed? */
export const thornsUp = (w: World): boolean => !!w.trip && w.trip.thorns[0] > 0;
/** Can there be thorns that a Blink stops at: those of a closed ring, or of a rated fight (challenge.ts)? */
export const thornsStand = (w: World): boolean => thornsUp(w) || w.mode.id === 'challenge';

/** The pieces of a closed ring that were burnt or cut down, for whoever draws them: which, where, and how many s ago. */
export function thornsGone(w: World): { id: number; x1: number; y1: number; x2: number; y2: number; since: number }[] {
  if (!thornsUp(w)) return [];
  const t = w.trip!.thorns, whole = T(THORNS.again);
  // (while the ring first closes a piece waits no longer than THORNS.closes)
  return thornPieces(w.def).flatMap((p, n) => (-t[1 + n] > T(THORNS.closes) + 1 ? [{ id: n, x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2, since: (whole + t[1 + n]) / T(1) }] : []));
}

/** Thorns in wall slot k, from now on. */
export function putThorns(w: World, k: number, p: { x1: number; y1: number; x2: number; y2: number }): void {
  const wl = w.walls;
  wl.type[k] = WALL.rock; wl.owner[k] = WILD; wl.x1[k] = p.x1; wl.y1[k] = p.y1; wl.x2[k] = p.x2; wl.y2[k] = p.y2;
  wl.hp[k] = wl.maxHp[k] = THORNS.hp; wl.born[k] = w.clock[0]; wl.charge[k] = 0; wl.bit[k] = -T(1);
  wl.els.fill(0, k * N_EL, (k + 1) * N_EL); wl.els[k * N_EL + EL.earth - 1] = wl.els[k * N_EL + EL.life - 1] = 1;
}

function grow(w: World, p: Piece): number {
  const wl = w.walls, b = w.bodies;
  if (b.kind.some((kind, i) => kind !== KIND.none && alive(w, i) && segDist(b.x[i], b.y[i], p.x1, p.y1, p.x2, p.y2)[0] < THORNS.room)) return 0;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (wl.type[k] || wl.charge[k] > 0) continue;
    putThorns(w, k, p);
    return k + 1;
  }
  return 0;
}

/**
 * The ring's tick, once the fight in it is on. `mid` is its middle. `last`: nobody more comes, and those left have this number in
 * w.trip.stop; with none of them inside it opens for good, so that it never shuts the party in with nobody to fight, or out from them.
 */
export function tickThorns(w: World, mid: { x: number; y: number }, last?: number): void {
  const t = w.trip!.thorns, pieces = thornPieces(w.def), b = w.bodies;
  if (!pieces.length || t[0] < 0) return;
  const inside = (i: number): boolean => !pieces.some((p) => crossing(mid.x, mid.y, b.x[i], b.y[i], p) !== undefined);
  if (last !== undefined && !b.kind.some((kind, i) => kind === KIND.enemy && w.trip!.stop[i] === last && alive(w, i) && inside(i))) { dropThorns(w); t[0] = -1; return; }
  if (!t[0]) {
    // behind whoever came in closes last: the share of the way round that they are nearest to
    let near = 0, d = Infinity;
    for (let s = 0; s < w.seats.active.length; s++) if (w.seats.active[s] && alive(w, s) && !b.downed[s] && len(b.x[s] - mid.x, b.y[s] - mid.y) < d) { d = len(b.x[s] - mid.x, b.y[s] - mid.y); near = s; }
    let from = 0, e = Infinity;
    for (const p of pieces) { const q = len((p.x1 + p.x2) / 2 - b.x[near], (p.y1 + p.y2) / 2 - b.y[near]); if (q < e) { e = q; from = p.at; } }
    pieces.forEach((p, n) => { const off = Math.abs(p.at - from), way = Math.min(off, 1 - off) * 2; t[1 + n] = -Math.round(T(THORNS.closes) * (1 - way)) - 1; });
  }
  t[0]++;
  pieces.forEach((p, n) => {
    const k = t[1 + n] - 1;
    if (k >= 0) { if (!own(w, k) || w.walls.x1[k] !== p.x1 || w.walls.y1[k] !== p.y1) t[1 + n] = -T(THORNS.again); return; }
    if (t[1 + n] < 0) t[1 + n]++;
    if (!t[1 + n]) t[1 + n] = grow(w, p);
  });
}

/** The thorns wither, all at once: the fight is won, or was never there. */
export function dropThorns(w: World): void {
  const t = w.trip!.thorns, wl = w.walls;
  const stood = t[0] > 0;
  t.fill(0);
  if (stood) for (let k = 0; k < MAX_WALLS; k++) {
    if (!own(w, k)) continue;
    w.events.push({ tick: w.clock[0], kind: 'burst', who: WILD, x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.5, look: EL.earth, ev: EV.wallExpired });
    wl.type[k] = WALL.none;
  }
}

/** How much of the way from (x, y) to (tx, ty) is free of thorns, 0 to 1: a blink ends there. */
export function thornsClip(w: World, x: number, y: number, tx: number, ty: number): number {
  if (!thornsStand(w)) return 1;
  const l = len(tx - x, ty - y), wl = w.walls;
  let free = 1;
  if (l < 1e-6) return 1;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!own(w, k)) continue;
    const u = crossing(x, y, tx, ty, { x1: wl.x1[k], y1: wl.y1[k], x2: wl.x2[k], y2: wl.y2[k] });
    if (u !== undefined) free = Math.min(free, Math.max(0, u - THORNS.short / l));
  }
  return free;
}
