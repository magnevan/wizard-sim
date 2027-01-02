/**
 * An ox as big as a cottage who follows a bell (carry.ts THING.bell), whoever carries it and wherever it lies. He walks up to it
 * and stops a few steps off, turns in a curve, and stands and bellows when it is too far away. Nothing hurts him: a blow makes
 * him shake his head and stop a moment. Goblins in his way go under his feet, wizards are pushed aside.
 *
 * His chest walks and the rest of him comes after it, over the very ground it went over. That trail is kept (w.ox.trail): it is what
 * his hind part follows, what he backs out along where he can't turn, and the furrow the ferns grow in. Since his chest
 * only ever stands where a body his size fits, all of him does. why: code/2026-12-29-an-ox-on-his-own-trail
 *
 * He finds his way round rock over a small patch of coarse grid about himself, never the whole map. Log fences (markers
 * `log-<n>-a` and `-b`) and cast walls are nothing to him: he walks through and they break. A hedge boar's thorns he stops at.
 *
 * A fight about him tells him things through Mode.ox (OxRules): where to walk instead of after the bell, and what holds him back.
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { boarThorns } from './boars';
import { THING, thingOf } from './carry';
import { BODY, STRUCT, T } from './config';
import { angleDiff, len } from './geom';
import { addKnock } from './hit';
import type { Mode } from './mode';
import { markerOf } from './room';
import { spawnAlly } from './spawn';
import { terrainNear, type Terrain } from './terrain';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { clipRay, damageWall, segLen, segT, wallAt } from './walls';
import { workAdd } from './work';
import { EL } from './elements';
import { EV, KIND, MAX_SEATS, MAX_WALLS, alive, isApart, type World } from './world';
import { solidWall } from './compile';

export const OX = {
  /** Half his width, and from his chest's middle back to his hind part's, u. He is 3.4 m high; 1 u is 0.6 m. */
  r: 2, long: 4,
  /** u/s with the bell just ahead of him, and with it as far off as he still goes after it; how fast he gathers speed (u/s a second), and what share of it he backs at. */
  slow: 2.2, fast: 3.8, gathers: 3, backs: 0.55,
  /** u from his chest to the bell: where he stops, where he sets off again, where he gives up and bellows, and from where he comes again. */
  keeps: 5.6, goes: 6.8, loses: 30, hears: 26,
  /** Turns a second his chest turns, and the tightest curve he walks where there is room, u. */
  turns: 0.12, curve: 3.2,
  /** s between two looks for the way, and u beside him he likes to leave free for whoever walks there. */
  looks: 0.2, berth: 1.1,
  /** s he stands shaking his head at a blow, and s before the next one troubles him. */
  shakes: 0.9, minds: 5,
  /** s that whoever has the bell must press against his head before he backs off (or anybody is shut in between him and a wall), and how near that is, u from his chest. */
  pressed: 0.5, presses: 3.1,
  /** What going under his feet does: damage, u/s aside, s on the ground. */
  hurts: 12, throws: 9, floors: 1.3,
  /** u/s that he moves whoever stands in his way. */
  shoves: 14,
  /** s between two bellows. */
  bellows: 4,
  /** u a step back may lie outside what holds him. */
  hair: 0.005,
  /** What held him gives way: u he stumbles ahead, and in how many s. */
  lurch: { u: 3.5, s: 0.6 },
} as const;
/** What he is at. `strains`: he pulls with all he has and something holds him; `lies`: he has lain down for good. */
export const OX_DOES = { stands: 0, walks: 1, backs: 2, bellows: 3, strains: 4, lies: 5 } as const;
/** What a fight about him may tell him (mode.ts Mode.ox). */
export interface OxRules {
  /** What he does instead of following the bell: walk to a spot, lie down, or (neither) stand. Undefined: he follows it. */
  bids?(w: World): { to?: readonly [number, number]; lies?: boolean } | undefined;
  /** His chest is at (x, y) and would go to (nx, ny): where it is let to, if something holds him. */
  held?(w: World, x: number, y: number, nx: number, ny: number): readonly [number, number] | undefined;
  /** u from his chest to the bell that he stops at now, instead of OX.keeps; and he hears it however far off it is. */
  keeps?(w: World): number | undefined;
  /** Blows don't stop him now. */
  steady?(w: World): boolean;
}
/** Log fences there is room for. */
export const MAX_LOGS = 4;
/** u between two marks of his trail, and how many are kept. */
export const TRAIL_STEP = 0.5, TRAIL_KEPT = 512;

/** Slots: what he is at and for how long; ticks left of shaking his head and before he minds another blow; the tick of the last blow seen; ticks pressed; the way he is coming about (1 or -1); the trail's newest mark and how many there are; his bodies, plus one; per fence the tick it broke, plus one; ticks left of lurching ahead. */
const S = { does: 0, t: 1, shake: 2, minds: 3, seen: 4, pressed: 5, about: 6, head: 7, n: 8, body: 9, logs: 12, lurch: 12 + MAX_LOGS } as const;
/** Where his chest is, which way it points (turns), how fast he goes (u/s), where he is headed, and u walked in all. */
const A = { x: 0, y: 1, face: 2, v: 3, toX: 4, toY: 5, went: 6 } as const;
/** `state` and `at`: the slots above; the trail, a ring: an x and a y each, and the tick his chest came by. */
export interface Ox { state: Int32Array; at: Float64Array; trail: Float64Array; since: Int32Array }
export const newOx = (): Ox => ({ state: new Int32Array(S.lurch + 1), at: new Float64Array(7), trail: new Float64Array(TRAIL_KEPT * 2), since: new Int32Array(TRAIL_KEPT) });

export const hasOx = (w: World): boolean => !!w.ox && w.ox.state[S.n] > 0;
/** Mark `back` of his trail, counted from the newest. */
const mark = (o: Ox, back: number): number => (o.state[S.head] - back + TRAIL_KEPT) % TRAIL_KEPT;

/** The marks of his furrow, the newest first, for whoever draws it: each where, when, and `k`, its place in the ring, which it keeps. */
export const furrowLength = (w: World): number => w.ox?.state[S.n] ?? 0;
export function furrowMark(w: World, back: number): { k: number; x: number; y: number; since: number } {
  const o = w.ox!, k = mark(o, back);
  return { k, x: o.trail[k * 2], y: o.trail[k * 2 + 1], since: o.since[k] };
}

/** The point `d` u behind his chest along his trail. */
function behind(o: Ox, d: number): [number, number] {
  let x = o.at[A.x], y = o.at[A.y], left = d;
  for (let q = 0; q < o.state[S.n]; q++) {
    const k = mark(o, q), dx = o.trail[k * 2] - x, dy = o.trail[k * 2 + 1] - y, l = len(dx, dy);
    if (l >= left && l > 1e-9) return [x + (dx / l) * left, y + (dy / l) * left];
    left -= l; x += dx; y += dy;
  }
  return [x, y];
}

export interface OxNow { does: number; t: number; /** His chest, his middle and his hind part. */ chest: readonly [number, number]; middle: readonly [number, number]; hind: readonly [number, number]; face: number; speed: number; went: number; /** Ticks left of shaking his head. */ shakes: number; /** The bodies along his back, fore to hind. */ bodies: readonly number[] }
/** Him, for whoever draws him, or null where there is none. */
export function oxNow(w: World): OxNow | null {
  if (!hasOx(w)) return null;
  const o = w.ox!, a = o.at;
  return { does: o.state[S.does], t: o.state[S.t], chest: [a[A.x], a[A.y]], middle: behind(o, OX.long / 2), hind: behind(o, OX.long), face: a[A.face], speed: a[A.v], went: a[A.went], shakes: o.state[S.shake], bodies: [0, 1, 2].map((q) => o.state[S.body + q] - 1) };
}

/** Is body i a part of him? */
export const isOx = (w: World, i: number): boolean => i >= MAX_SEATS && w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.ox;

/** A log fence, and the tick it broke (0: it stands). */
export interface LogFence { x1: number; y1: number; x2: number; y2: number; broke: number }
export function logFences(w: World): LogFence[] {
  const out: LogFence[] = [];
  if (w.ox) for (let k = 0; k < MAX_LOGS; k++) {
    const a = markerOf(w.def, `log-${k}-a`), b = markerOf(w.def, `log-${k}-b`);
    if (!a || !b) break;
    out.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, broke: w.ox.state[S.logs + k] });
  }
  return out;
}

/** The log fences lie broken, as he has been through already. */
export function breakLogs(w: World): void { for (let k = 0; k < MAX_LOGS; k++) w.ox!.state[S.logs + k] ||= w.clock[0] + 1; }

/** Puts him down, facing `face` (turns), with room for all of him behind that spot. */
export function layOx(w: World, x: number, y: number, face: number): void {
  const o = w.ox!, dx = cosTurns(face), dy = sinTurns(face), n = OX.long / TRAIL_STEP + 3;
  for (let q = 0; q < 3; q++) { const i = o.state[S.body + q] - 1; if (i >= 0 && isOx(w, i)) w.bodies.kind[i] = KIND.none; }
  o.state.fill(0); o.at.fill(0); o.trail.fill(0); o.since.fill(0);
  o.at[A.x] = o.at[A.toX] = x; o.at[A.y] = o.at[A.toY] = y; o.at[A.face] = face;
  o.state[S.seen] = w.clock[0];
  // (the ground he stands on is his trail already)
  for (let q = n - 1; q >= 0; q--) tread(w, x - dx * q * TRAIL_STEP, y - dy * q * TRAIL_STEP);
  hold(w);
}
function tread(w: World, x: number, y: number): void {
  const o = w.ox!, st = o.state, k = st[S.n] ? (st[S.head] + 1) % TRAIL_KEPT : 0;
  st[S.head] = k; st[S.n] = Math.min(TRAIL_KEPT, st[S.n] + 1);
  o.trail[k * 2] = x; o.trail[k * 2 + 1] = y; o.since[k] = w.clock[0];
}

/** What spells and blades meet of him: three bodies along his back, there as long as he is, never hurt, burnt or moved. */
function hold(w: World): void {
  const o = w.ox!, b = w.bodies;
  for (let q = 0; q < 3; q++) {
    const [x, y] = behind(o, (OX.long / 2) * q);
    let i = o.state[S.body + q] - 1;
    if (i < 0 || !isOx(w, i)) { i = spawnAlly(w, ARCH.ox, x, y); o.state[S.body + q] = i + 1; if (i < 0) continue; }
    b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = o.at[A.face]; b.hp[i] = b.maxHp[i];
    b.wet[i] = b.soak[i] = b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = b.root[i] = 0; b.chill[i] = b.iced[i] = 0;
    if (b.lastHit[i] > o.state[S.seen]) { o.state[S.seen] = b.lastHit[i]; if (!o.state[S.minds] && !w.mode.ox?.steady?.(w)) { o.state[S.shake] = T(OX.shakes); o.state[S.minds] = T(OX.minds); } }
  }
}

/** Is (x, y) clear of the place's own rock for a body of radius r? */
function clearAt(tr: Terrain, x: number, y: number, r: number): boolean {
  const lim = r + STRUCT.wallThickness;
  for (let q = 0, n = terrainNear(tr, x, y, lim); q < n; q++) { const k = tr.out[q]; if (segLen(x, y, tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k]) < lim) return false; }
  return true;
}
/** Can his chest go straight from one spot to another, `spare` u to either side? */
function clearLine(w: World, x: number, y: number, x2: number, y2: number, spare: number): boolean {
  const d = len(x2 - x, y2 - y), n = Math.ceil(d / 0.6);
  for (let q = 1; q <= n; q++) if (!clearAt(w.terrain, x + ((x2 - x) * q) / n, y + ((y2 - y) * q) / n, OX.r + spare)) return false;
  return true;
}

// The grid he looks over for his way: REACH cells of 1 u each way from him. Whether he fits on a cell follows from the room's rock
// and the wall thickness alone, so it is worked out once a cell and kept for the last few rooms, outside state (as nav.ts keeps its rock marks).
const REACH = 38, SIDE = REACH * 2 + 1, CELLS = SIDE * SIDE, ROOMS_KEPT = 4;
const FIT = { unknown: 0, no: 1, tight: 2, free: 3 } as const;
const fits: { terrain: Terrain; thick: number; gw: number; cells: Uint8Array }[] = [];
function fitGrid(w: World): { gw: number; cells: Uint8Array } {
  const seen = fits.find((f) => f.terrain === w.terrain && f.thick === STRUCT.wallThickness);
  if (seen) return seen;
  const gw = Math.ceil(w.dims.w), f = { terrain: w.terrain, thick: STRUCT.wallThickness, gw, cells: new Uint8Array(gw * Math.ceil(w.dims.h)) };
  if (fits.length >= ROOMS_KEPT) fits.shift();
  fits.push(f);
  return f;
}
// Scratch for the search, used up at once.
const cost = new Int32Array(CELLS), from = new Int32Array(CELLS), next = new Int32Array(CELLS * 8), cellIn = new Int32Array(CELLS * 8), buckets = new Int32Array(64), INF = 0x3fffffff;
const NX = [1, -1, 0, 0, 1, -1, 1, -1] as const, NY = [0, 0, 1, -1, 1, 1, -1, -1] as const, STEP = [10, 10, 10, 10, 14, 14, 14, 14] as const;

/**
 * Where he heads next to come near (tx, ty): the farthest spot of the way that he can walk straight to; null when he is as near as he
 * gets. It floods the patch about him and goes for the cell nearest the bell, so a bell he can't reach draws him as close as he can come.
 */
function wayTo(w: World, x: number, y: number, tx: number, ty: number): [number, number] | null {
  const { gw, cells } = fitGrid(w), hw = w.dims.w / 2, hh = w.dims.h / 2, gh = Math.ceil(w.dims.h);
  const cx = Math.floor(x + hw), cy = Math.floor(y + hh), ox = cx - REACH, oy = cy - REACH;
  const mx = (c: number): number => ox + (c % SIDE) + 0.5 - hw, my = (c: number): number => oy + Math.floor(c / SIDE) + 0.5 - hh;
  const fit = (gx: number, gy: number): number => {
    if (gx < OX.r || gy < OX.r || gx >= gw - OX.r || gy >= gh - OX.r) return FIT.no;
    const g = gy * gw + gx;
    if (!cells[g]) { const px = gx + 0.5 - hw, py = gy + 0.5 - hh; cells[g] = !clearAt(w.terrain, px, py, OX.r) ? FIT.no : clearAt(w.terrain, px, py, OX.r + OX.berth) ? FIT.free : FIT.tight; }
    return cells[g];
  };
  cost.fill(INF); buckets.fill(-1);
  let used = 0, pending = 0, looked = 0;
  const push = (d: number, c: number): void => { const e = used++, k = d & 63; cellIn[e] = c; next[e] = buckets[k]; buckets[k] = e; pending++; };
  const start = REACH * SIDE + REACH;
  cost[start] = 0; from[start] = -1; push(0, start);
  let best = start, bd = len(mx(start) - tx, my(start) - ty);
  for (let d = 0; pending > 0; d++) while (buckets[d & 63] >= 0) {
    const e = buckets[d & 63]; buckets[d & 63] = next[e]; pending--;
    const c = cellIn[e];
    if (cost[c] !== d) continue;
    looked++;
    const far = len(mx(c) - tx, my(c) - ty);
    if (far < bd - 1e-9) { bd = far; best = c; }
    const lx = c % SIDE, ly = (c - lx) / SIDE;
    for (let q = 0; q < 8; q++) {
      const nx = lx + NX[q], ny = ly + NY[q];
      if (nx < 0 || ny < 0 || nx >= SIDE || ny >= SIDE) continue;
      const f = fit(ox + nx, oy + ny), n = ny * SIDE + nx;
      if (f === FIT.no) continue;
      const nd = d + STEP[q] * (f === FIT.tight ? 2 : 1);
      if (nd < cost[n]) { cost[n] = nd; from[n] = c; push(nd, n); }
    }
  }
  workAdd('ox way', looked);
  if (best === start) return null;
  // (against a wall no line is clear: then a step or two along the way, and he slides off it)
  let c = best, short = best;
  while (from[c] !== start && !clearLine(w, x, y, mx(c), my(c), 0)) { c = from[c]; if (len(mx(c) - x, my(c) - y) > 1.2) short = c; }
  if (len(mx(c) - x, my(c) - y) <= 1.2) c = short;
  return [mx(c), my(c)];
}

/** Which way he has room to come about: `first` if he can, else the other; 0 for neither. */
function roomToTurn(w: World, x: number, y: number, face: number, first: number): number {
  for (const side of [first, -first]) {
    const ox = x + cosTurns(face + 0.25 * side) * OX.curve, oy = y + sinTurns(face + 0.25 * side) * OX.curve;
    let free = true;
    for (let q = 1; q <= 5 && free; q++) free = clearAt(w.terrain, ox + cosTurns(face + side * (q * 0.1 - 0.25)) * OX.curve, oy + sinTurns(face + side * (q * 0.1 - 0.25)) * OX.curve, OX.r);
    if (free) return side;
  }
  return 0;
}

const near = (w: World, x: number, y: number): boolean => { const b = w.bodies; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(b.x[s] - x, b.y[s] - y) < 90) return true; return false; };

/** Does a wizard stand between his flank and a wall, with no room to step away from him? */
function shutsIn(w: World): boolean {
  const o = w.ox!, a = o.at, b = w.bodies, m = behind(o, OX.long / 2), h = behind(o, OX.long);
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.downed[i]) continue;
    const x = b.x[i], y = b.y[i], r = b.r[i], near = OX.r + r + 0.3;
    if (len(x - m[0], y - m[1]) > near + OX.long) continue;
    const t1 = segT(x, y, a[A.x], a[A.y], m[0], m[1]), t2 = segT(x, y, m[0], m[1], h[0], h[1]);
    const x1 = x - a[A.x] - (m[0] - a[A.x]) * t1, y1 = y - a[A.y] - (m[1] - a[A.y]) * t1, x2 = x - m[0] - (h[0] - m[0]) * t2, y2 = y - m[1] - (h[1] - m[1]) * t2;
    const d1 = len(x1, y1), d2 = len(x2, y2), d = Math.min(d1, d2), ux = (d1 <= d2 ? x1 : x2) / (d || 1), uy = (d1 <= d2 ? y1 : y2) / (d || 1);
    if (d < near && wallAt(w, x + ux * 0.6, y + uy * 0.6, r, b.team[i], true) >= 0) return true;
  }
  return false;
}

/** His tick. */
export function tickOx(w: World): void {
  const o = w.ox!, st = o.state, a = o.at;
  if (!near(w, a[A.x], a[A.y])) return;
  hold(w);
  st[S.t]++;
  if (st[S.minds]) st[S.minds]--;
  const bell = thingOf(w, THING.bell), was = st[S.does], x = a[A.x], y = a[A.y];
  const bid = w.mode.ox?.bids?.(w);
  let does: number = OX_DOES.stands;
  if (st[S.shake]) st[S.shake]--;
  if (st[S.lurch]) { st[S.lurch]--; lurches(w); does = OX_DOES.walks; }
  else if (bid?.lies) does = OX_DOES.lies;
  else if (bid) { if (bid.to && len(bid.to[0] - x, bid.to[1] - y) > 1) does = go(w, bid.to[0], bid.to[1], len(bid.to[0] - x, bid.to[1] - y) + OX.keeps, was); }
  else if (st[S.shake]) does = OX_DOES.stands;
  else if (bell) {
    const near = w.mode.ox?.keeps?.(w), keeps = near ?? OX.keeps, d = len(bell.x - x, bell.y - y), sees = clipRay(w, x, y, (bell.x - x) / (d || 1), (bell.y - y) / (d || 1), d, -1, true)[1] < 0;
    // whoever has the bell comes at his head and leans on it, or somebody is shut in beside him where he would stay: he gives way
    const ahead = Math.abs(angleDiff(atan2Turns(bell.y - y, bell.x - x), a[A.face])) < 0.2;
    const calls = d > (was === OX_DOES.walks || was === OX_DOES.backs || was === OX_DOES.strains ? keeps : keeps + OX.goes - OX.keeps) || !sees;
    st[S.pressed] = (bell.by >= 0 && bell.by < MAX_SEATS && d < OX.presses && ahead) || (!calls && shutsIn(w)) ? st[S.pressed] + 1 : was === OX_DOES.backs && ahead && d < OX.keeps - 1 ? st[S.pressed] : 0;
    if (near === undefined && d > (was === OX_DOES.bellows ? OX.hears : OX.loses)) does = OX_DOES.bellows;
    else if (st[S.pressed] > T(OX.pressed)) does = OX_DOES.backs;
    else if (calls) does = go(w, bell.x, bell.y, d, was);
  }
  if (does === OX_DOES.backs && !back(w)) does = OX_DOES.stands;
  if (does !== OX_DOES.walks && does !== OX_DOES.strains) st[S.about] = 0;
  if (does === OX_DOES.stands || does === OX_DOES.bellows || does === OX_DOES.lies) a[A.v] = 0;
  if (does === OX_DOES.stands) { a[A.toX] = a[A.x]; a[A.toY] = a[A.y]; } // (he looks for a way again when `looks` comes round)
  if (does !== was) { st[S.does] = does; st[S.t] = 0; }
  if (does === OX_DOES.bellows && st[S.t] % T(OX.bellows) === 0) w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x, y, ev: EV.bellow });
  if (does !== OX_DOES.stands && does !== OX_DOES.bellows && does !== OX_DOES.lies) breaks(w);
}

/** A step towards the bell: walking, backing out where he can't turn, or standing when he is as near as he gets. */
function go(w: World, tx: number, ty: number, d: number, was: number): number {
  const o = w.ox!, st = o.state, a = o.at, x = a[A.x], y = a[A.y], span = len(tx - x, ty - y);
  if (w.clock[0] % T(OX.looks) === 0 || was === OX_DOES.bellows || (was !== OX_DOES.stands && len(a[A.toX] - x, a[A.toY] - y) < 0.6)) {
    const to = clearLine(w, x, y, tx - ((tx - x) / span) * Math.min(span, 3), ty - ((ty - y) / span) * Math.min(span, 3), 0) ? [tx, ty] as const : wayTo(w, x, y, tx, ty);
    a[A.toX] = to ? to[0] : x; a[A.toY] = to ? to[1] : y;
  }
  const dx = a[A.toX] - x, dy = a[A.toY] - y, far = len(dx, dy);
  if (far < 0.6) return OX_DOES.stands;
  const want = atan2Turns(dy, dx), off = angleDiff(want, a[A.face]), wide = Math.abs(off);
  // to come about he needs room, and looks for it before he begins; what he has begun he ends
  if (wide < 0.1) st[S.about] = 0;
  else if (!st[S.about] && (wide > 0.27 || was === OX_DOES.backs)) {
    st[S.about] = roomToTurn(w, x, y, a[A.face], off >= 0 ? 1 : -1);
    if (!st[S.about]) { if (st[S.n] * TRAIL_STEP > OX.long + 2) return OX_DOES.backs; st[S.about] = off >= 0 ? 1 : -1; }
  }
  // (never a curve so wide that he goes round and round the spot: also not as he comes about, when it lies inside the circle he would walk)
  const side = a[A.face] + 0.25 * st[S.about], round = !st[S.about] || len(a[A.toX] - x - cosTurns(side) * OX.curve, a[A.toY] - y - sinTurns(side) * OX.curve) < OX.curve + 0.3;
  const v0 = (OX.slow + (OX.fast - OX.slow) * Math.max(0, Math.min(1, (d - OX.keeps) / 10))) * BODY.pace, curve = !round ? OX.curve : Math.max(0.7, Math.min(OX.curve, far / 2.5));
  const v1 = wide > 0.02 ? Math.min(v0, curve * OX.turns * 6.2832) : v0, v = a[A.v] = Math.min(v1, a[A.v] + OX.gathers / 60);
  const turn = (v / curve / 6.2832) / 60;
  a[A.face] += st[S.about] ? st[S.about] * turn : Math.max(-turn, Math.min(turn, off));
  a[A.face] -= Math.floor(a[A.face]);
  const nx = x + (cosTurns(a[A.face]) * v) / 60, ny = y + (sinTurns(a[A.face]) * v) / 60;
  const held = lets(w, x, y, nx, ny);
  const step = len(a[A.x] - x, a[A.y] - y);
  a[A.went] += step;
  // up against a wall, or held back, he turns on the spot
  if (step < v / 240 || held) a[A.face] += st[S.about] ? (st[S.about] * OX.turns) / 60 : Math.max(-OX.turns / 60, Math.min(OX.turns / 60, off));
  const k = mark(o, 0);
  if (len(a[A.x] - o.trail[k * 2], a[A.y] - o.trail[k * 2 + 1]) >= TRAIL_STEP) tread(w, a[A.x], a[A.y]);
  return held ? OX_DOES.strains : OX_DOES.walks;
}
/** His chest goes from (x, y) as far towards (nx, ny) as rock, thorns and whatever holds him let it. True when it is thorns or a hold that keep him back. */
function lets(w: World, x: number, y: number, nx: number, ny: number): boolean {
  const a = w.ox!.at, wl = w.walls, want = len(nx - x, ny - y);
  for (let k = 0; k < MAX_WALLS; k++) if (boarThorns(w, k)) {
    const d = segLen(nx, ny, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (d < OX.r + 0.5 && d < segLen(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])) return true;
  }
  const to = w.mode.ox?.held?.(w, x, y, nx, ny);
  [a[A.x], a[A.y]] = to ? offRock(w, to[0], to[1]) : offRock(w, nx, ny);
  return !!to && len(a[A.x] - x, a[A.y] - y) < want * 0.5;
}
/** A step of being let go of all at once: straight ahead, faster than he ever walks. */
function lurches(w: World): void {
  const o = w.ox!, a = o.at, x = a[A.x], y = a[A.y], u = OX.lurch.u / T(OX.lurch.s);
  lets(w, x, y, x + cosTurns(a[A.face]) * u, y + sinTurns(a[A.face]) * u);
  a[A.went] += len(a[A.x] - x, a[A.y] - y); a[A.v] = OX.fast; a[A.toX] = a[A.x]; a[A.toY] = a[A.y];
  const k = mark(o, 0);
  if (len(a[A.x] - o.trail[k * 2], a[A.y] - o.trail[k * 2 + 1]) >= TRAIL_STEP) tread(w, a[A.x], a[A.y]);
}
/** What held him gave way: he stumbles ahead. */
export function lurchOx(w: World): void { w.ox!.state[S.lurch] = T(OX.lurch.s); }
/** Ticks left of that. */
export const oxLurches = (w: World): number => w.ox?.state[S.lurch] ?? 0;
/** He shakes himself, for `s` seconds. */
export function shakeOx(w: World, s: number): void { w.ox!.state[S.shake] = T(s); }
/** (x, y), or beside it off the place's rock. */
function offRock(w: World, x: number, y: number): [number, number] {
  const tr = w.terrain, lim = OX.r + STRUCT.wallThickness;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let q = 0, n = terrainNear(tr, x, y, lim); q < n; q++) {
      const k = tr.out[q], t = segT(x, y, tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k]), px = tr.x1[k] + (tr.x2[k] - tr.x1[k]) * t, py = tr.y1[k] + (tr.y2[k] - tr.y1[k]) * t, d = len(x - px, y - py);
      if (d >= lim - 1e-7 || d < 1e-9) continue;
      x = px + ((x - px) / d) * lim; y = py + ((y - py) / d) * lim; moved = true;
    }
    if (!moved) return [x, y];
  }
  // (wedged between two: he stays where he was)
  return clearAt(tr, x, y, OX.r - 0.01) ? [x, y] : [w.ox!.at[A.x], w.ox!.at[A.y]];
}
/** A step back over his own trail. False when there is none left to go back over. */
function back(w: World): boolean {
  const o = w.ox!, st = o.state, a = o.at;
  let left = (OX.slow * OX.backs) / 60;
  a[A.v] = -OX.slow * OX.backs; a[A.went] -= left;
  while (left > 0) {
    if (st[S.n] * TRAIL_STEP <= OX.long + 1.5) { a[A.v] = 0; return false; }
    const k = mark(o, 0), dx = o.trail[k * 2] - a[A.x], dy = o.trail[k * 2 + 1] - a[A.y], l = len(dx, dy);
    if (l) {
      const go = Math.min(l, left) / l, nx = a[A.x] + dx * go, ny = a[A.y] + dy * go, to = w.mode.ox?.held?.(w, a[A.x], a[A.y], nx, ny);
      // (what holds him holds him backwards too, but a hair is let by: along the edge his own trail lies that much further out)
      if (to && len(to[0] - nx, to[1] - ny) > OX.hair) { a[A.v] = 0; return false; }
    }
    if (l > left) { a[A.x] += (dx / l) * left; a[A.y] += (dy / l) * left; break; }
    a[A.x] += dx; a[A.y] += dy; left -= l;
    st[S.head] = mark(o, 1); st[S.n]--;
  }
  const [hx, hy] = behind(o, 1.5), want = atan2Turns(a[A.y] - hy, a[A.x] - hx), turn = OX.turns / 60;
  a[A.face] += Math.max(-turn, Math.min(turn, angleDiff(want, a[A.face])));
  a[A.face] -= Math.floor(a[A.face]);
  return true;
}

/** A step straight towards (x, y) through whatever rock stands there: how he gets out of a place he can't walk out of. False once he is there, or stands on open ground close by. */
export function shoulder(w: World, x: number, y: number): boolean {
  const a = w.ox!.at, dx = x - a[A.x], dy = y - a[A.y], d = len(dx, dy);
  if (d < 1 || (d < 4 && clearAt(w.terrain, a[A.x], a[A.y], OX.r + OX.berth))) return false;
  const v = Math.min(d, (OX.slow * BODY.pace) / 60), turn = OX.turns / 60;
  a[A.x] += (dx / d) * v; a[A.y] += (dy / d) * v; a[A.went] += v; a[A.v] = OX.slow;
  a[A.face] += Math.max(-turn, Math.min(turn, angleDiff(atan2Turns(dy, dx), a[A.face]))); a[A.face] -= Math.floor(a[A.face]);
  a[A.toX] = a[A.x]; a[A.toY] = a[A.y];
  const k = mark(w.ox!, 0);
  if (len(a[A.x] - w.ox!.trail[k * 2], a[A.y] - w.ox!.trail[k * 2 + 1]) >= TRAIL_STEP) tread(w, a[A.x], a[A.y]);
  return true;
}

/** What stands in front of his chest and is nothing to him: log fences and cast walls. */
function breaks(w: World): void {
  const o = w.ox!, wl = w.walls;
  const parts = [[o.at[A.x], o.at[A.y]], behind(o, OX.long)] as const;
  const meets = (x1: number, y1: number, x2: number, y2: number): boolean => parts.some(([x, y]) => segLen(x, y, x1, y1, x2, y2) < OX.r + 0.35);
  logFences(w).forEach((f, k) => {
    if (f.broke || !meets(f.x1, f.y1, f.x2, f.y2)) return;
    o.state[S.logs + k] = w.clock[0] + 1;
    const t = segT(o.at[A.x], o.at[A.y], f.x1, f.y1, f.x2, f.y2);
    w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x: f.x1 + (f.x2 - f.x1) * t, y: f.y1 + (f.y2 - f.y1) * t, amount: 1.2, look: EL.earth });
  });
  for (let k = 0; k < MAX_WALLS; k++) if (wl.owner[k] >= 0 && !boarThorns(w, k) && solidWall(wl.type[k]) && meets(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])) damageWall(w, k, 1e6, 0, o.at[A.x], o.at[A.y]);
}

/** Turns off straight outward that somebody is moved when straight outward is rock, the nearest first; between him and a wall, out by his other side. */
const ASIDE = [0, 0.08, -0.08, 0.16, -0.16, 0.25, -0.25, 0.5] as const;
/** Nobody stands in him, nor in a log fence. Whoever can't be moved without going into rock stays, and he passes over them. */
export function lateOx(w: World): void {
  const o = w.ox!, a = o.at, b = w.bodies;
  hold(w);
  const m = behind(o, OX.long / 2), h = behind(o, OX.long), walks = o.state[S.does] === OX_DOES.walks && a[A.v] > 1, by = thingOf(w, THING.bell)?.by ?? -1;
  const fences = logFences(w);
  for (let i = 0; i < b.kind.length; i++) {
    if (b.kind[i] === KIND.none || isOx(w, i) || isApart(w, i)) continue;
    const r = b.r[i], x = b.x[i], y = b.y[i];
    for (const f of fences) if (!f.broke) {
      const lim = r + 0.3, t = segT(x, y, f.x1, f.y1, f.x2, f.y2), px = f.x1 + (f.x2 - f.x1) * t, py = f.y1 + (f.y2 - f.y1) * t, d = len(x - px, y - py);
      if (d < lim && d > 1e-9) { b.x[i] = px + ((x - px) / d) * lim; b.y[i] = py + ((y - py) / d) * lim; }
    }
    if (len(b.x[i] - m[0], b.y[i] - m[1]) > OX.r + OX.long + r || b.down[i] || b.downed[i]) continue; // (he steps over whoever lies there)
    const t1 = segT(b.x[i], b.y[i], a[A.x], a[A.y], m[0], m[1]), t2 = segT(b.x[i], b.y[i], m[0], m[1], h[0], h[1]);
    const p1x = a[A.x] + (m[0] - a[A.x]) * t1, p1y = a[A.y] + (m[1] - a[A.y]) * t1, p2x = m[0] + (h[0] - m[0]) * t2, p2y = m[1] + (h[1] - m[1]) * t2;
    const d1 = len(b.x[i] - p1x, b.y[i] - p1y), d2 = len(b.x[i] - p2x, b.y[i] - p2y), fore = d1 <= d2, d = fore ? d1 : d2, px = fore ? p1x : p2x, py = fore ? p1y : p2y, min = OX.r + r;
    if (d >= min) continue;
    // which side of him they are on
    const left = cosTurns(a[A.face]) * (b.y[i] - py) - sinTurns(a[A.face]) * (b.x[i] - px) >= 0 ? 0.25 : -0.25;
    // (goblins who have the bell themselves know how to walk with him)
    if (walks && fore && by < MAX_SEATS && b.kind[i] === KIND.enemy && alive(w, i) && !ARCHETYPES[b.arch[i]].passive) trample(w, i, a[A.face] + left * 0.6);
    if (b.kind[i] !== KIND.wizard && ARCHETYPES[b.arch[i]].rooted) continue;
    const out = d > 0.05 ? atan2Turns(b.y[i] - py, b.x[i] - px) : a[A.face] + left, most = OX.shoves / 60;
    for (const turn of ASIDE) {
      const ux = cosTurns(out + turn), uy = sinTurns(out + turn), gx = px + ux * min, gy = py + uy * min, gd = len(gx - b.x[i], gy - b.y[i]);
      if (gd < 1e-9) break;
      // (a spot that is still under him is no way out)
      if (turn && Math.min(segLen(gx, gy, a[A.x], a[A.y], m[0], m[1]), segLen(gx, gy, m[0], m[1], h[0], h[1])) < min - 0.4) continue;
      if (wallAt(w, gx, gy, r - 0.02, b.team[i], true) >= 0) continue;
      const go = Math.min(most, gd);
      b.x[i] += ((gx - b.x[i]) / gd) * go; b.y[i] += ((gy - b.y[i]) / gd) * go;
      break;
    }
  }
}
/** Goblin i goes under his feet, and out to the side. */
function trample(w: World, i: number, way: number): void {
  const b = w.bodies;
  b.hp[i] -= OX.hurts; b.lastHit[i] = w.clock[0]; b.down[i] = T(OX.floors);
  w.events.push({ tick: w.clock[0], kind: 'hit', who: i, src: -1, x: b.x[i], y: b.y[i], amount: OX.hurts });
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.knock, who: i, src: -1, x: b.x[i], y: b.y[i] });
  addKnock(w, i, cosTurns(way), sinTurns(way), OX.throws);
}

/** A world with him in it, once its mode has put him down (layOx). It has things to carry too (carry.ts). `when`: only worlds of the mode for which this holds. */
export function withOx(m: Mode, when: (w: World) => boolean = () => true): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (when(w)) w.ox = newOx(); },
    director: (w) => { if (hasOx(w)) tickOx(w); m.director(w); },
    late: (w) => { if (hasOx(w)) lateOx(w); m.late?.(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.ox ? [w.ox] : [])],
    struck: (w, src, t, o) => { if (!isOx(w, t)) return m.struck?.(w, src, t, o); if (!o.p?.heal) w.bodies.lastHit[t] = w.clock[0]; return 'took'; },
    spares: (w, i) => isOx(w, i) || (m.spares?.(w, i) ?? false),
    planted: (w, i) => isOx(w, i) || (m.planted?.(w, i) ?? false),
    passes: (w, i) => isOx(w, i) || (m.passes?.(w, i) ?? false),
  };
}
