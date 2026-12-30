/**
 * The lake that old brass arms hold open ("The lake"): where an arm points, the water stands aside, and a dry road or a dry square lies
 * between walls of water. All of it is a few plain shapes: a box (a lane, a street) or a disc (a square), each eased open and shut.
 * A point of the lake is dry when one of them has it, or when it is on ground as high as the shore.
 *
 * Water stops every spell and shot, whoever's it is (walls.ts asks `waterOn`, indoors.ts too). A body that walks into it is held at the wall. One
 * the water closes over is carried to the nearest dry ground and gets there soaked; an enemy who can't swim is swept away.
 *
 * An arm in its stand turns after the aim of whoever stands at it, no faster than its `turns`, and back to where it belongs once they leave.
 *
 * Where: marker `lake-0` is the lake's middle, `arm-shore` and `arm-well` its arms. The numbers in LAKE are u from that middle; every point that a function takes or gives is one of the room's.
 * A mode that has a lake puts newLake(w) on w.lake in its `state` and in its `pools`, and calls tickLake.
 * why: design/2026-12-29-the-lake-stands-aside, code/2026-12-29-dry-shapes-in-a-lake
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { angleDiff, len } from './geom';
import { drench } from './hit';
import { newPike } from './pike';
import { markerOf } from './room';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { workAdd } from './work';
import { EV, KIND, MAX_BODIES, MAX_SEATS, TERRAIN, alive, type World } from './world';

export const LAKE = {
  /** The shore: |x / a|^4 + |y / b|^4 = 1. */
  a: 53.5, b: 40,
  /** Ground as high as the shore: the church's and the knoll. [x1, y1, x2, y2] */
  high: [[-3, -38, 31, -15], [33, -29, 45, -15]],
  /** u the water stands over its floor (a wizard is 2.7 with the hat). */
  deep: 5.2,
  /** The dry road: half as wide, and as long as from one shore to the other. */
  road: { half: 4, long: 114 },
  /** The drowned street, and the square round the well: x1, y1, x2, y2; x, y, r. */
  street: [-34, -16, 1, 17], square: { x: 14, y: 6, r: 16 },
  /** The well's arm, tilted: half as wide as its lane, and the share of the square that stays dry meanwhile. */
  well: { half: 3.8, keeps: 0.55 },
  /** s that a shape takes to open and to close. A lane is torn open from its arm outward: s to its full width, u/s that the tear runs, and u behind its tip until it is that wide. */
  opens: 0.6, closes: 1.5, tears: { wide: 0.6, runs: 19, tip: 12 },
  /** u from an arm that whoever turns it stands, and turns a second: the arm on the shore, and the one in the square. */
  at: 1.9, turns: { shore: 0.05, well: 0.022 },
  /** s that somebody must stand at an arm before it moves (so nobody turns it by running past), and s after they leave until it goes home. */
  takes: 0.35, leaves: 0.8,
  /** u a body may be into the water and only be held at the wall; further in, it is carried, u/s. */
  holds: 0.75, carries: 13,
  /** s under water after which an enemy who can't swim is gone. */
  drowns: 0.5,
  /** The share of a body's radius that stays out of the water. */
  shoulder: 0.8,
} as const;

/** The shapes the lake has room for. `own` is the Landlord's lane and `fallen` and `bares` those of the arm he drops (landlord.ts); `knoll` is the ground at the knoll's foot, and `west` the road beyond it (knoll.ts). */
export const DRY = { road: 0, street: 1, square: 2, well: 3, own: 4, fallen: 5, bares: 6, knoll: 7, west: 8 } as const;
export const N_DRY = 9;
const NONE = 0, BOX = 1, DISC = 2;
/** A shape's slots. A box starts at (x, y) and runs `long` along (ux, uy), `half` to either side; a disc has `half` for its radius. `open` eases to `want`, both 0 to 1; `run`: u of its length torn open so far. */
const P = { kind: 0, x: 1, y: 2, ux: 3, uy: 4, half: 5, long: 6, open: 7, want: 8, run: 9, size: 10 } as const;
/** The arms that stand: x, y, where each points (turns), where it belongs, and how fast it turns now (turns/s). */
export const ARM = { shore: 0, well: 1 } as const;
export const N_ARMS = 2;
const A = { x: 0, y: 1, a: 2, home: 3, pace: 4, size: 5 } as const;
/** Per arm: whether it is there, the seat at it (+ 1), ticks they have been, ticks since anybody was. */
const S = { there: 0, seat: 1, t: 2, left: 3, size: 4 } as const;
/** Slots of Lake.began: the last fight (lakeside.ts), the first word from the church tower, the flood that ends the first round; and `says`, not a tick but the body (+ 1) of the tenant who has a word for the end. */
export const BEGAN = { fight: 0, word: 1, flood: 2, says: 3 } as const;
export interface Lake { at: Float64Array; arms: Int32Array; /** Ticks each body has been under water. */ under: Int32Array; /** The lake's middle in the room, and the square's. */ readonly mid: Float64Array; /** Ticks at which things in it last began (BEGAN). */ began: Int32Array; /** Whether the gangs of its street are at each other (tenants.ts QUARREL). */ quarrel: Int32Array; /** Its pike (pike.ts), and who has been hit by this leap of it. */ pike: Float64Array; bitten: Uint8Array; /** The water at the knoll (knoll.ts). */ knoll: Float64Array; /** Per bed of the old den: whether nobody is on it any more (den.ts). */ beds: Uint8Array }
export const newLake = (w: World): Lake => { const m = markerOf(w.def, 'lake-0') ?? { x: 0, y: 0 }; return { at: new Float64Array(N_DRY * P.size + N_ARMS * A.size), arms: new Int32Array(N_ARMS * S.size), under: new Int32Array(MAX_BODIES), mid: Float64Array.of(m.x, m.y), began: new Int32Array(4), quarrel: new Int32Array(3), pike: newPike(), bitten: new Uint8Array(MAX_BODIES), knoll: new Float64Array(4), beds: new Uint8Array(3) }; };
/** The room's x, or y, of a point of LAKE's. */
export const lakeX = (w: World, x: number): number => w.lake!.mid[0] + x;
export const lakeY = (w: World, y: number): number => w.lake!.mid[1] + y;
/** The middle of the square, where its arm stands. */
export const squareX = (w: World): number => lakeX(w, LAKE.square.x);
export const squareY = (w: World): number => lakeY(w, LAKE.square.y);
const a0 = (k: number): number => N_DRY * P.size + k * A.size;

/** Lays shape k as a box from (x, y) along `a` (turns). It keeps how far it is open. */
export function layBox(w: World, k: number, x: number, y: number, a: number, half: number, long: number): void {
  const p = w.lake!.at, o = k * P.size;
  p[o + P.kind] = BOX; p[o + P.x] = x; p[o + P.y] = y; p[o + P.ux] = cosTurns(a); p[o + P.uy] = sinTurns(a); p[o + P.half] = half; p[o + P.long] = long;
}
export function layDisc(w: World, k: number, x: number, y: number, r: number): void {
  const p = w.lake!.at, o = k * P.size;
  p[o + P.kind] = DISC; p[o + P.x] = x; p[o + P.y] = y; p[o + P.half] = r; p[o + P.ux] = 1; p[o + P.uy] = 0; p[o + P.long] = 0;
}
/** How far shape k is to be open, 0 to 1; `now`: at once. */
export function openTo(w: World, k: number, want: number, now = false): void {
  const p = w.lake!.at, o = k * P.size, was = p[o + P.want];
  if (!now && was !== want && (want === 0 || was === 0) && p[o + P.kind]) w.events.push({ tick: w.clock[0], kind: 'note', ev: want ? EV.lakeOpens : EV.lakeCloses, who: TERRAIN, x: p[o + P.x], y: p[o + P.y], x2: p[o + P.x] + p[o + P.ux] * p[o + P.long], y2: p[o + P.y] + p[o + P.uy] * p[o + P.long], amount: k });
  p[o + P.want] = want;
  if (now) { p[o + P.open] = want; p[o + P.run] = want ? p[o + P.long] : 0; }
}
export interface DryNow { kind: number; x: number; y: number; ux: number; uy: number; /** As wide as it is open now. */ half: number; long: number; open: number; /** u of its length torn open: under `long`, it narrows to a tip there. */ run: number }
/** Shape k as it is now, for whoever draws it. `half` 0: it isn't there. */
export function dryNow(w: World, k: number): DryNow {
  const p = w.lake!.at, o = k * P.size;
  return { kind: p[o + P.kind], x: p[o + P.x], y: p[o + P.y], ux: p[o + P.ux], uy: p[o + P.uy], half: p[o + P.kind] === NONE ? 0 : widthOf(p, o), long: p[o + P.long], open: p[o + P.open], run: p[o + P.run] };
}
export interface ArmNow { there: boolean; x: number; y: number; /** Where it points, turns. */ a: number; /** The seat at it, or -1. */ seat: number; /** Turns/s it goes round at, either way. */ pace: number; /** Somebody has hold of it. */ held: boolean }
export function armNow(w: World, k: number): ArmNow {
  const q = w.lake!, s = k * S.size, o = a0(k);
  return { there: !!q.arms[s + S.there], x: q.at[o + A.x], y: q.at[o + A.y], a: q.at[o + A.a], seat: q.arms[s + S.seat] - 1, pace: q.at[o + A.pace], held: q.arms[s + S.seat] > 0 && q.arms[s + S.t] >= T(LAKE.takes) };
}
/** Sets arm k up in its stand, pointing where it belongs. `there` false: it is gone. */
export function setArm(w: World, k: number, there: boolean, x = 0, y = 0, a = 0): void {
  const q = w.lake!, o = a0(k);
  q.arms.fill(0, k * S.size, (k + 1) * S.size); q.arms[k * S.size + S.there] = there ? 1 : 0;
  if (there) { q.at[o + A.x] = x; q.at[o + A.y] = y; q.at[o + A.a] = q.at[o + A.home] = a; }
  q.at[o + A.pace] = 0;
}

/** Half as wide as a shape is open now (a disc's radius). A lane's walls fall in faster and faster. */
const widthOf = (p: Float64Array, o: number): number => { const open = p[o + P.open]; return p[o + P.half] * (p[o + P.kind] === BOX ? open * (2 - open) : open); };
/** u that a point is inside shape k: under 0, outside it. */
function inShape(p: Float64Array, k: number, x: number, y: number): number {
  const o = k * P.size, kind = p[o + P.kind];
  let half = widthOf(p, o);
  if (kind === NONE || half <= 0.01) return -1e3;
  const dx = x - p[o + P.x], dy = y - p[o + P.y];
  if (kind === DISC) return half - len(dx, dy);
  const along = dx * p[o + P.ux] + dy * p[o + P.uy], side = Math.abs(dy * p[o + P.ux] - dx * p[o + P.uy]);
  const run = Math.min(p[o + P.run], p[o + P.long]);
  if (run < p[o + P.long]) half *= Math.max(0, Math.min(1, (run - along) / LAKE.tears.tip));
  return within(Math.min(along, run - along), half - side);
}
/** From how far a point is inside a box by its length and by its width: how far it is inside, or (under 0) outside by the straight way. */
const within = (u: number, v: number): number => (u >= 0 || v >= 0 ? Math.min(u, v) : -len(u, v));
/** u that a point (from the lake's middle) is out on the shore: under 0, in the lake. No more than there really are. */
const onShore = (x: number, y: number): number => { const u = x / LAKE.a, v = y / LAKE.b, q = Math.sqrt(Math.sqrt(u * u * u * u + v * v * v * v)); return (q - 1) * LAKE.b * 0.9; };
const onHigh = (n: number, x: number, y: number): number => { const [x1, y1, x2, y2] = LAKE.high[n]; return within(Math.min(x - x1, x2 - x), Math.min(y - y1, y2 - y)); };

/** Is a point within the lake's shores, on its floor or on what stands in it? */
export const inLake = (w: World, x: number, y: number): boolean => onShore(x - w.lake!.mid[0], y - w.lake!.mid[1]) < 0;

/** What airAt found the most air in: a shape, HIGH + n, or SHORE. */
const HIGH = N_DRY, SHORE = HIGH + LAKE.high.length;
let best = 0;
/** u from a point to the nearest water, or (under 0) from a point in the water to the nearest air. */
export function airAt(w: World, x: number, y: number): number {
  const { at: p, mid } = w.lake!, lx = x - mid[0], ly = y - mid[1];
  let air = onShore(lx, ly);
  best = SHORE;
  for (let n = 0; n < LAKE.high.length; n++) { const d = onHigh(n, lx, ly); if (d > air) { air = d; best = HIGH + n; } }
  for (let k = 0; k < N_DRY; k++) { const d = inShape(p, k, x, y); if (d > air) { air = d; best = k; } }
  return air;
}
/** Is this point under water? Never without a lake. */
export const underWater = (w: World, x: number, y: number): boolean => !!w.lake && airAt(w, x, y) < 0;
/** The least that a ray goes on at a time, u. */
const STEP = 0.12;
/** u along a ray (unit d) to the wall of water, or `reach` if there is none before that. In the water already: 0. */
export function waterOn(w: World, x: number, y: number, dx: number, dy: number, reach: number): number {
  let at = 0, steps = 0;
  for (; at < reach; steps++) {
    const air = airAt(w, x + dx * at, y + dy * at);
    if (air < 0) break;
    at += Math.max(STEP, air);
  }
  workAdd('water', steps + 1);
  return Math.min(at, reach);
}

/** The nearest point of what airAt last found that a body of radius r can stand at, into `to`. */
const to = { x: 0, y: 0 };
function dryPoint(w: World, x: number, y: number, r: number): void {
  const { at: p, mid: [mx, my] } = w.lake!, clamp = (v: number, lo: number, hi: number): number => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
  if (best === SHORE) {
    // (along the line from the lake's middle, which is near enough to the shortest way)
    const lx = x - mx, ly = y - my, d = Math.max(1, len(lx, ly)), by = 1 + (r - onShore(lx, ly)) / d;
    to.x = mx + lx * by; to.y = my + ly * by; return;
  }
  if (best >= HIGH) { const [x1, y1, x2, y2] = LAKE.high[best - HIGH]; to.x = mx + clamp(x - mx, x1 + r, x2 - r); to.y = my + clamp(y - my, y1 + r, y2 - r); return; }
  const o = best * P.size, px = p[o + P.x], py = p[o + P.y], ux = p[o + P.ux], uy = p[o + P.uy], half = widthOf(p, o), dx = x - px, dy = y - py;
  if (p[o + P.kind] === DISC) { const d = len(dx, dy) || 1, k = Math.min(1, Math.max(0, half - r) / d); to.x = px + dx * k; to.y = py + dy * k; return; }
  const along = clamp(dx * ux + dy * uy, r, Math.min(p[o + P.run], p[o + P.long]) - r), side = clamp(dy * ux - dx * uy, r - half, half - r);
  to.x = px + ux * along - uy * side; to.y = py + uy * along + ux * side;
}

/** Those at home in the water, whom it neither holds nor carries. */
const swims = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && (w.bodies.arch[i] === ARCH.landlord || w.bodies.arch[i] === ARCH.pike);
/** Is the water carrying body i? Nothing of the place stops it then (walls.ts). */
export const carriedOff = (w: World, i: number): boolean => !!w.lake && w.lake.under[i] > 0;

/** Is this the lane of an arm that somebody is turning now? */
const turning = (w: World, k: number): boolean => (k === DRY.road || k === DRY.well) && w.lake!.at[a0(k === DRY.road ? ARM.shore : ARM.well) + A.pace] > 0.01;
/** After everybody has moved: the water holds them at its wall, and carries whoever it has closed over. */
export function holdAtWater(w: World): void {
  const q = w.lake!, b = w.bodies;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || b.kind[i] === KIND.dummy || swims(w, i)) { q.under[i] = 0; continue; }
    const r = b.r[i] * LAKE.shoulder, x = b.x[i], y = b.y[i], air = airAt(w, x, y);
    if (air >= r) { q.under[i] = 0; continue; }
    // (the wall of a lane that is being turned goes over an enemy, and doesn't push them along)
    if (b.kind[i] === KIND.enemy && turning(w, best)) {
      if (air >= 0) { q.under[i] = 0; continue; }
      drench(w, i); b.kx[i] = b.ky[i] = b.vx[i] = b.vy[i] = 0;
      if (++q.under[i] >= T(LAKE.drowns)) b.hp[i] = 0;
      continue;
    }
    // (a shape narrower than the body is no help: it is closing, and what is left of it holds them in its middle)
    dryPoint(w, x, y, r);
    const dx = to.x - x, dy = to.y - y, d = len(dx, dy);
    if (d < 1e-9) { q.under[i] = 0; continue; }
    // (where two shapes meet there is more room than either has alone)
    if (air > 0 && airAt(w, to.x, to.y) <= air) { q.under[i] = 0; continue; }
    if (!q.under[i] && d <= LAKE.holds) {
      const ux = dx / d, uy = dy / d, into = b.kx[i] * ux + b.ky[i] * uy;
      b.x[i] = to.x; b.y[i] = to.y;
      if (into < 0) { b.kx[i] -= ux * into; b.ky[i] -= uy * into; }
      continue;
    }
    if (b.kind[i] === KIND.enemy && q.under[i] >= T(LAKE.drowns)) { b.hp[i] = 0; continue; }
    q.under[i]++;
    drench(w, i);
    const go = Math.min(d, LAKE.carries / 60);
    b.x[i] += (dx / d) * go; b.y[i] += (dy / d) * go; b.kx[i] = b.ky[i] = b.vx[i] = b.vy[i] = 0;
    if (go >= d) q.under[i] = 0;
  }
}

/** Whoever may turn an arm at (x, y): the seat that has it, as long as they stay, else the nearest standing there; -1 for nobody. */
export function whoAt(w: World, x: number, y: number, has = -1): number {
  const b = w.bodies, d = (s: number): number => (w.seats.active[s] && b.kind[s] === KIND.wizard && alive(w, s) && !b.downed[s] ? len(b.x[s] - x, b.y[s] - y) : Infinity);
  if (has >= 0 && d(has) <= LAKE.at) return has;
  let who = -1, near: number = LAKE.at;
  for (let s = 0; s < MAX_SEATS; s++) if (d(s) <= near) { near = d(s); who = s; }
  return who;
}
/** Is seat s near enough to an arm, one that stands or the one the Landlord dropped in the square's middle, that it would turn with their aim? */
export function byArm(w: World, s: number): boolean {
  if (!w.lake) return false;
  const near = (x: number, y: number): boolean => len(w.bodies.x[s] - x, w.bodies.y[s] - y) <= LAKE.at, shore = armNow(w, ARM.shore);
  return near(squareX(w), squareY(w)) || (shore.there && near(shore.x, shore.y));
}
/** Where seat s aims from a point, turns. */
export const aimFrom = (w: World, s: number, x: number, y: number): number => atan2Turns(w.bodies.y[s] + w.seats.aimY[s] - y, w.bodies.x[s] + w.seats.aimX[s] - x);
/** An angle `rate` turns/s nearer to another, a tick on. */
export const turnTo = (a: number, want: number, rate: number): number => { const off = angleDiff(want, a), most = rate / 60, next = a + Math.max(-most, Math.min(most, off)); return next - Math.floor(next); };

function tickArm(w: World, k: number, rate: number): void {
  const q = w.lake!, s = k * S.size, o = a0(k), was = q.at[o + A.a], had = q.arms[s + S.seat] - 1;
  if (!q.arms[s + S.there]) return;
  const x = q.at[o + A.x], y = q.at[o + A.y], who = whoAt(w, x, y, had);
  if (who !== had) q.arms[s + S.t] = 0;
  q.arms[s + S.seat] = who + 1;
  if (who >= 0) { q.arms[s + S.t]++; q.arms[s + S.left] = 0; } else q.arms[s + S.left]++;
  let a = was;
  if (who >= 0 && q.arms[s + S.t] >= T(LAKE.takes)) {
    // (the well's arm stands upright until somebody tilts it, and tilts the way they aim)
    const wants = aimFrom(w, who, x, y);
    a = k === ARM.well && q.arms[s + S.t] === T(LAKE.takes) && q.at[DRY.well * P.size + P.open] < 0.05 ? wants : turnTo(was, wants, rate);
  } else if (who < 0 && k !== ARM.well && q.arms[s + S.left] > T(LAKE.leaves)) a = turnTo(was, q.at[o + A.home], rate);
  q.at[o + A.a] = a;
  const pace = Math.abs(angleDiff(a, was)) * 60, moved = q.at[o + A.pace] > 1e-4, moves = pace > 1e-4;
  if (moved !== moves) w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.lakeArm, who: who >= 0 ? who : TERRAIN, x, y, amount: moves ? 1 : 0 });
  q.at[o + A.pace] = pace;
}

/** The lake at rest: the road from shore to shore, and the street and the square round the upright arm. */
export function calmLake(w: World, village = true): void {
  const q = w.lake!, x = squareX(w), y = squareY(w), { r } = LAKE.square, [x1, y1, x2, y2] = LAKE.street, shore = markerOf(w.def, 'arm-shore');
  // (not the knoll's, which is no part of his fight)
  q.at.fill(0, 0, DRY.knoll * P.size); q.at.fill(0, N_DRY * P.size); q.under.fill(0);
  setArm(w, ARM.shore, !!shore, shore?.x, shore?.y, 0.5);
  setArm(w, ARM.well, village, x, y, 0.25);
  if (shore) { layBox(w, DRY.road, shore.x, shore.y, 0.5, LAKE.road.half, LAKE.road.long); openTo(w, DRY.road, 1, true); }
  layBox(w, DRY.street, lakeX(w, x1), lakeY(w, (y1 + y2) / 2), 0, (y2 - y1) / 2, x2 - x1); openTo(w, DRY.street, village ? 1 : 0, true);
  layDisc(w, DRY.square, x, y, r); openTo(w, DRY.square, village ? 1 : 0, true);
}

/** A tick of the water: the arms turn, their lanes with them, and every shape opens or closes a little. Whoever fights here has said first what else is to be open. */
export function tickLake(w: World, roadLong: number = LAKE.road.long): void {
  const q = w.lake!, p = q.at;
  tickArm(w, ARM.shore, LAKE.turns.shore); tickArm(w, ARM.well, LAKE.turns.well);
  if (q.arms[ARM.shore * S.size + S.there]) { const o = a0(ARM.shore); layBox(w, DRY.road, p[o + A.x], p[o + A.y], p[o + A.a], LAKE.road.half, roadLong); }
  if (q.arms[ARM.well * S.size + S.there]) {
    const o = a0(ARM.well), { held } = armNow(w, ARM.well);
    layBox(w, DRY.well, p[o + A.x], p[o + A.y], p[o + A.a], LAKE.well.half, LAKE.a * 2);
    openTo(w, DRY.well, held ? 1 : 0); openTo(w, DRY.square, held ? LAKE.well.keeps : 1);
  } else openTo(w, DRY.well, 0);
  for (let k = 0; k < N_DRY; k++) {
    const o = k * P.size, open = p[o + P.open], want = p[o + P.want];
    if (p[o + P.kind] === BOX) p[o + P.run] = want > 0 || open > 0 ? Math.min(1e3, p[o + P.run] + (want > 0 ? LAKE.tears.runs / 60 : 0)) : 0;
    if (open !== want) p[o + P.open] = open < want ? Math.min(want, open + 1 / T(p[o + P.kind] === BOX ? LAKE.tears.wide : LAKE.opens)) : Math.max(want, open - 1 / T(LAKE.closes));
  }
}
