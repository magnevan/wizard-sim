/**
 * An ambush of highwaymen in a place made for it, as plain shapes: a model of its own, not the game's rules, for finding out what the fight should
 * be before it is built. README.md in the folder above, "The ambush". Lengths in u, times in s, y down the screen.
 *
 * THE PLACE    A yard with a bank round it and a coaching inn in the middle. Four ways out. You go round the inn, they go through it.
 * THE ORDERS   Few and long, each a whole change in who is in the open: SHUT, BOWS, CLEAR, GUARD, ALL, and RUN when the captain falls.
 */
export type Box = readonly [x: number, y: number, w: number, h: number];
export type P = { x: number; y: number };
export const WALK = 5.5, DT = 1 / 30;
const IX = 12, IY = 5, OX = 27, OY = 14, GAP = 3;
export const INN: Box = [-IX, -IY, IX * 2, IY * 2];
/** Where a fencer lies in wait at a way out: outside, behind the bank on either side of the gap. */
export const lurks = (k: number): [P, P] => { const e = EXITS[k], f = (p: P): P => ({ x: p.x + e.ux * 2.5 + Math.sign(p.x - e.x) * 1.5, y: p.y + e.uy * 2.5 + Math.sign(p.y - e.y) * 1.5 }); return [f(e.a), f(e.b)]; };
/** The ways out: the middle of each gap, where the rope's posts are, and where out is. */
export const EXITS = [
  { name: 'west', x: -OX, y: 0, a: { x: -OX, y: -GAP + 0.7 }, b: { x: -OX, y: GAP - 0.7 }, ux: -1, uy: 0 },
  { name: 'north', x: 4, y: -OY, a: { x: 4 - GAP + 0.7, y: -OY }, b: { x: 4 + GAP - 0.7, y: -OY }, ux: 0, uy: -1 },
  { name: 'east', x: OX, y: 0, a: { x: OX, y: -GAP + 0.7 }, b: { x: OX, y: GAP - 0.7 }, ux: 1, uy: 0 },
  { name: 'south', x: -4, y: OY, a: { x: -4 - GAP + 0.7, y: OY }, b: { x: -4 + GAP - 0.7, y: OY }, ux: 0, uy: 1 },
] as const;
/** The bank, and stacks to hide behind. */
export const BANK: Box[] = [
  [-OX - 2, -OY - 2, OX + 2 + 4 - GAP, 2], [4 + GAP, -OY - 2, OX + 2 - 4 - GAP, 2], [-OX - 2, OY, OX + 2 - 4 - GAP, 2], [-4 + GAP, OY, OX + 2 + 4 - GAP, 2],
  [-OX - 2, -OY, 2, OY - GAP], [-OX - 2, GAP, 2, OY - GAP], [OX, -OY, 2, OY - GAP], [OX, GAP, 2, OY - GAP],
];
export const STACKS: Box[] = [[-21, -9, 3.4, 1.4], [-21.5, 8, 3.4, 1.4], [18, -9.5, 3.4, 1.4], [17.5, 8, 3.4, 1.4]];
export const DOORS = [{ x: -IX, y: 0, ux: -1, uy: 0 }, { x: 4, y: -IY, ux: 0, uy: -1 }, { x: IX, y: 0, ux: 1, uy: 0 }, { x: -4, y: IY, ux: 0, uy: 1 }] as const;
const SOLID = [...BANK, ...STACKS], COACH: Box = [-OX - 1.1, -GAP, 2.2, GAP * 2];

const inBox = (b: Box, x: number, y: number, m: number): boolean => x > b[0] - m && x < b[0] + b[2] + m && y > b[1] - m && y < b[1] + b[3] + m;
function cuts(b: Box, p: P, q: P, m: number): boolean {
  let t0 = 0, t1 = 1;
  for (const [s, d, lo, hi] of [[p.x, q.x - p.x, b[0] - m, b[0] + b[2] + m], [p.y, q.y - p.y, b[1] - m, b[1] + b[3] + m]]) {
    if (Math.abs(d) < 1e-9) { if (s <= lo || s >= hi) return false; continue; }
    const a = (lo - s) / d, c = (hi - s) / d; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
  }
  return t0 < t1;
}
export const clear = (p: P, q: P, m = 0, inn = true): boolean => !(inn && cuts(INN, p, q, m)) && !SOLID.some((b) => cuts(b, p, q, m));
export const indoors = (p: P): boolean => inBox(INN, p.x, p.y, 0);
export const dist = (p: P, q: P): number => Math.hypot(p.x - q.x, p.y - q.y);

// Ways on foot: corners seen from each other, and for the gang the inn's doors as well.
const M = 0.55, nodes: P[] = [];
for (const b of [INN, ...STACKS]) for (const sx of [0, 1]) for (const sy of [0, 1]) nodes.push({ x: b[0] + sx * b[2] + (sx ? 1 : -1) * (M + 0.25), y: b[1] + sy * b[3] + (sy ? 1 : -1) * (M + 0.25) });
for (const e of EXITS) nodes.push({ x: e.x - e.ux * 1.2, y: e.y - e.uy * 1.2 }, { x: e.x + e.ux * 3.2, y: e.y + e.uy * 3.2 });
for (const i of [-1, 1]) for (const j of [-1, 1]) nodes.push({ x: i * (OX + 3), y: j * (OY + 3) }); // (behind the bank)
const outer = nodes.length;
for (const d of DOORS) nodes.push({ x: d.x + d.ux * 0.9, y: d.y + d.uy * 0.9 }, { x: d.x - d.ux * 0.9, y: d.y - d.uy * 0.9 });
/** Can one walk straight from p to q? Through a door only from before it to behind it; in the inn freely. */
function free(p: P, q: P, gang: boolean): boolean {
  const pi = indoors(p), qi = indoors(q);
  if (pi && qi) return true;
  if (pi !== qi) return gang && DOORS.some((d) => { const o = pi ? q : p, n = pi ? p : q; return Math.abs((o.x - d.x) * d.uy) + Math.abs((o.y - d.y) * d.ux) < 1.5 && Math.abs((n.x - d.x) * d.uy) + Math.abs((n.y - d.y) * d.ux) < 1.5 && (o.x - d.x) * d.ux + (o.y - d.y) * d.uy > 0 && (o.x - d.x) * d.ux + (o.y - d.y) * d.uy < 3; });
  return clear(p, q, M - 0.05) || (dist(p, q) < 3 && clear(p, q)); // (close by a wall one may always step away from it)
}
/** `d`: how far between two nodes; `next`: the first node on the way. */
function table(gang: boolean): { d: number[][]; next: number[][]; n: number } {
  const n = gang ? nodes.length : outer, d = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : free(nodes[i], nodes[j], gang) ? dist(nodes[i], nodes[j]) : Infinity)));
  const next = d.map((row) => row.map((_, j) => j));
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (d[i][k] + d[k][j] < d[i][j] - 1e-9) { d[i][j] = d[i][k] + d[k][j]; next[i][j] = next[i][k]; }
  return { d, next, n };
}
const GANGWAY = table(true), YOURS = table(false);
/** How far it is on foot from p to q, and the next point on the way. */
export function route(p: P, q: P, gang: boolean): { far: number; to: P } {
  if (free(p, q, gang)) return { far: dist(p, q), to: q };
  const { d, next, n } = gang ? GANGWAY : YOURS; let far = Infinity, to = q;
  const ends: [number, number][] = []; for (let j = 0; j < n; j++) if (free(nodes[j], q, gang)) ends.push([j, dist(nodes[j], q)]);
  for (let i = 0; i < n; i++) { const a = dist(p, nodes[i]); if (a >= far || (a > 0.35 && !free(p, nodes[i], gang))) continue; for (const [j, e] of ends) if (a + d[i][j] + e < far) { far = a + d[i][j] + e; to = a > 0.35 ? nodes[i] : i === j ? q : nodes[next[i][j]]; } }
  return { far, to };
}

export type Role = 'crossbow' | 'door' | 'fencer' | 'captain';
export interface Body extends P { id: number; role: Role; hp: number; max: number; vx: number; vy: number; down: number; team: number; t: number; rest: number; /** Fencer: 1 winds up, 2 lunges. Crossbow: 1 aims. */ does: number; /** No stagger until then. */ firm: number; /** Captain: s into his aim. */ aims: number; aim: P; out: boolean; waits: boolean; gone: boolean; /** Fencer: at the rope he sees to (`team`), or on his way to it. */ rope: boolean }
export interface Team { kind: 'rope' | 'bows'; exit: number; post: number; ready: number; taut: number; rest: number; called: number; /** s until a new rope lies there, after fire. */ burnt: number; /** You are right at it. */ near: boolean; /** Nobody can be there before you. */ late: boolean; /** Bows: where the band stands or has walked to, once out. */ at: P }
export interface Keg extends P { lit: number; gone: boolean; /** Rolling to there. */ to?: P }
export interface Bolt extends P { vx: number; vy: number; left: number; yours: boolean }
export const ORDER = { quiet: 0, shut: 1, bows: 2, clear: 3, guard: 4, all: 5, run: 6 } as const;
/** What is shouted: the order, or that a rope burns. */
export const says = (w: World): string => (w.order === ORDER.run ? SHOUT[w.order] : w.word ? SHOUT[w.word.order].replace(/[!,].*/, '…') : w.lull > LULL - 1.5 ? 'Agh!' : w.t - w.cry < 1.6 ? 'He is down! Now!' : w.holds && w.order === ORDER.bows ? (w.teams.some((T) => T.burnt > 0) ? 'He burns it! Hold the gap!' : 'Hold the gap!') : SHOUT[w.order]);
export const SHOUT = ['', 'Shut the road!', 'Bows!', 'Get clear!', 'To me!', 'All of you, now!', 'Run!'];
export interface World {
  t: number; you: P & { vx: number; vy: number; hp: number; held: number; mind: number; burst: number; fire: number; /** s until you may Blink again: as long as they need to pull a rope tight, or two in a row would go over it. */ blink: number; shoot: number; lost: number; out: number; trips: number };
  gang: Body[]; teams: Team[]; kegs: Keg[]; bolts: Bolt[]; booms: (P & { r: number; t: number })[]; fires: (P & { t: number })[]; coach: number;
  order: number; /** What the captain is about to shout: he steps out from behind his shield for it, and a blow then cuts him short. */ word: { order: number; t: number; holds: boolean } | null; /** s they stand about after an order was cut short. */ lull: number; cuts: number; /** s you have been at a way out that is shut. */ cornered: number; /** The bows are out because a rope is lost. */ holds: boolean; /** When the captain last saw you fall. */ cry: number; since: number; told: number; next: number; log: { t: number; order: number }[]; cap: number; guardRest: number; volley: number; volleys: number; reserve: number; rand: () => number; luck: boolean; /** How long this captain lets an order stand, of the usual. */ pace: number; /** s you have been about where you are. */ still: number; was: P;
}
const HP: Record<Role, number> = { crossbow: 70, door: 120, fencer: 130, captain: 240 };
const RUN: Record<Role, number> = { crossbow: 6.6, door: 6.6, fencer: 6.6, captain: 6.2 };
export const DOORHALF = 1.7, KEGR = 4.5, BURST = 4, BLINK = 16, FIRE = { reach: 10, r: 2.2, lasts: 3, /** s until a rope is burnt through: who saw to it can step into the gap by then */ through: 4, flies: 0.4, every: 6, harm: 30, burns: 14, rope: 11 };

/** Where those with a bow wait and come out: behind a stack, or in one of the inn's doors. `hide`, and the middle of where they stand once out. */
export const POSTS: { hide: P; out: P }[] = [
  ...DOORS.map((d) => ({ hide: { x: d.x - d.ux * 1.6, y: d.y - d.uy * 1.6 }, out: { x: d.x + d.ux * 1.7, y: d.y + d.uy * 1.7 } })),
  ...STACKS.map((b) => { const x = b[0] + b[2] / 2, y = b[1] + b[3] / 2, s = Math.sign(y); return { hide: { x, y: y + s * 1.6 }, out: { x: x - Math.sign(x) * 3.2, y: y - s * 0.3 } }; }),
];

/** The teams by number: three ropes, one at each way out, and two bands of bows. */
const ROPES = [0, 1, 2], BANDS = [3, 4];
/** `luck`: who sees to a rope is picked by chance, and the bows to a post picked by chance: what the thinking has to beat. */
export function create(seed: number, luck = false): World {
  let s = seed * 7919 + 13; const rand = (): number => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const w: World = { t: 0, you: { x: -36, y: 0, vx: 0, vy: 0, hp: 100, held: 0, mind: 100, burst: 0, fire: 0, blink: 0, shoot: 0, lost: 0, out: -1, trips: 0 }, gang: [], teams: [], kegs: [[-24.5, -5], [-24.5, 5], [8.8, -11.4], [-0.8, -11.4], [-8.8, 11.4], [0.8, 11.4], [24.4, -4.8], [24.4, 4.8]].map(([x, y]) => ({ x, y, lit: 0, gone: false })), bolts: [], booms: [], fires: [], coach: 0, order: 0, word: null, lull: 0, cuts: 0, cornered: 0, holds: false, cry: -9, since: 0, told: 0, next: 0, log: [], cap: 0, guardRest: 0, volley: 0, volleys: 0, reserve: 2, rand, luck, pace: 1, still: 0, was: { x: 0, y: 0 } };
  const add = (role: Role, x: number, y: number, team = -1): void => { w.gang.push({ id: w.gang.length, role, x, y, hp: HP[role], max: HP[role], vx: 0, vy: 0, down: 0, team, t: 0, rest: 1 + rand() * 2, does: 0, firm: 0, aims: 0, aim: { x, y }, out: false, waits: false, gone: false, rope: false }); };
  w.teams.push(...[1, 2, 3].map((exit): Team => ({ kind: 'rope', exit, post: -1, ready: 0, taut: 0, rest: 0, called: 0, burnt: 0, near: false, late: false, at: { x: 0, y: 0 } })), { kind: 'bows', exit: -1, post: 4, ready: 0, taut: 0, rest: 0, called: 0, burnt: 0, near: false, late: false, at: { x: 0, y: 0 } }, { kind: 'bows', exit: -1, post: 1, ready: 0, taut: 0, rest: 0, called: 0, burnt: 0, near: false, late: false, at: { x: 0, y: 0 } });
  const upper = rand() < 0.5; w.teams[3].post = upper ? 4 : STACKS.findIndex((b) => b[0] < 0 && b[1] > 0) + 4; w.teams[4].post = upper ? 1 : 3; for (const k of BANDS) w.teams[k].at = POSTS[w.teams[k].post].out; w.pace = 0.8 + rand() * 0.4;
  add('captain', 0, 0); add('door', -1.5, 0);
  for (const k of ROPES) for (const p of lurks(w.teams[k].exit)) { add('fencer', p.x, p.y, k); w.gang[w.gang.length - 1].rope = true; }
  for (const k of BANDS) { const h = POSTS[w.teams[k].post].hide; add('door', h.x, h.y, k); add('crossbow', h.x - 1.1, h.y, k); add('crossbow', h.x + 1.1, h.y, k); }
  return w;
}

const live = (q: Body): boolean => q.hp > 0 && !q.gone;
const unit = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
function solid(p: P, r: number, gang: boolean, w: World): void {
  for (const b of [INN, ...SOLID]) {
    if (!inBox(b, p.x, p.y, r)) continue;
    const l = p.x - b[0] + r, e = b[0] + b[2] + r - p.x, t = p.y - b[1] + r, d = b[1] + b[3] + r - p.y, m = Math.min(l, e, t, d);
    if (m === l) p.x -= l; else if (m === e) p.x += e; else if (m === t) p.y -= t; else p.y += d;
  }
  if (!gang && w.coach > 0.5 && Math.abs(p.y) < GAP + 0.5 && Math.abs(p.x + OX) < 1.8) p.x = p.x > -OX ? -OX + 1.8 : -OX - 1.8;
}
/** Towards `to` on foot, at `pace` u/s; true once there. */
function goes(q: Body, to: P, pace = RUN[q.role]): boolean {
  const r = route(q, to, true), d = dist(q, r.to);
  if (r.far < 0.2) { q.vx = q.vy = 0; return true; }
  const v = Math.min(pace, d / DT), [ux, uy] = unit(r.to.x - q.x, r.to.y - q.y); q.vx = ux * v; q.vy = uy * v;
  return false;
}
/** s the wizard needs on foot to each way out. */
export const yourWay = (w: World, k: number): number => route(w.you, { x: EXITS[k].x - EXITS[k].ux, y: EXITS[k].y - EXITS[k].uy }, false).far / WALK;
const innerDoor = (q: P): P => { let best: P = DOORS[0], d = Infinity; for (const o of DOORS) { const e = route(q, { x: o.x - o.ux * 2, y: o.y - o.uy * 2 }, true).far; if (e < d) { d = e; best = { x: o.x - o.ux * 2.2, y: o.y - o.uy * 2.2 }; } } return best; };

export function hurt(w: World, q: Body, much: number): void {
  if (q.role === 'captain' && w.word) { w.word = null; w.lull = LULL; w.cuts++; q.hp -= much + 90; q.down = 0.5; q.firm = w.t + 2; q.does = 0; return; } // (cut short: nobody hears the order, and a blow that he doesn't see coming counts for much more)
  q.hp -= much; if (w.t > q.firm) { q.down = q.role === 'captain' ? 0.3 : 0.7; q.firm = w.t + 2; q.does = 0; } // (one blow staggers them, the next within two seconds doesn't)
 
  if (q.role === 'captain' && q.hp > 0 && w.order !== ORDER.run && w.order !== ORDER.clear && w.lull <= 0 && w.guardRest <= 0 && (w.since > 7 || (w.since > 2 && q.hp < q.max * 0.6))) gives(w, ORDER.guard); // (a cry, not an order)
}
/** The captain means to give an order: a second and a bit in the open before it counts. The first and the last one are out at once. */
function call(w: World, order: number, holds = false): void {
  const cap = w.gang[w.cap], by = w.gang.find((q) => live(q) && q.role === 'door' && q.team < 0);
  if (live(cap) && order !== ORDER.shut && order !== ORDER.run && w.since < 20 && (indoors(cap) || dist(cap, w.you) < 5.5 || (by && dist(by, cap) > 2.6))) return; // (he comes out for it, not within your reach, and not before his shield is with him; after 20 s without a chance he shouts all the same)
  if (!live(cap) || indoors(cap) || order === ORDER.shut || order === ORDER.run) { gives(w, order); w.holds = holds; return; }
  w.word = { order, t: 0, holds };
}
function gives(w: World, order: number): void { w.word = null; w.order = order; w.since = 0; w.told = 0; w.holds = false; w.log.push({ t: w.t, order }); w.volley = 0; w.volleys = 0; if (order === ORDER.guard) w.guardRest = 14; }
function strike(w: World, much: number): void { w.you.hp -= much; w.you.lost += much; }
function boom(w: World, k: Keg): void {
  k.gone = true; w.booms.push({ x: k.x, y: k.y, r: KEGR, t: 0 });
  if (dist(w.you, k) < KEGR && clear(w.you, k)) strike(w, 30);
  for (const q of w.gang) if (live(q) && dist(q, k) < KEGR && !indoors(q)) hurt(w, q, 70);
  for (const o of w.kegs) if (!o.gone && o !== k && dist(o, k) < KEGR) o.lit = Math.max(o.lit, 2.1);
}

/** s he shouts before an order counts, and s they hesitate when he is cut short. */
export const WORD = 1.5, LULL = 3;
/** The captain's mind: one order at a time, each until it has worked or has had its time. */
function commands(w: World): void {
  const y = w.you, cap = w.gang[w.cap], O = ORDER, shots = w.gang.filter((q) => live(q) && q.role === 'crossbow').length, bows = shots > (w.reserve ? 1 : 0), fallen = w.gang.filter((q) => q.hp <= 0).length, fencers = w.gang.filter((q) => live(q) && q.role === 'fencer').length, near = w.kegs.filter((k) => !k.gone && dist(k, y) < 6).length;
  w.since += DT; w.guardRest -= DT; w.lull -= DT;
  if (!live(cap) && w.word) w.word = null;
  if (w.word) { const o = w.word; if (y.held > 0) o.t += DT; if ((o.t += DT) < WORD) return; gives(w, o.order); w.holds = o.holds; return; }
  if (w.lull > 0 && live(cap)) return;
  if (w.order !== O.run && w.since > 1.5 && !w.reserve && fencers + shots < 3) return call(w, O.run); // (too few to go on: they get away while they can)
  if (!live(cap)) { if (w.order !== O.run) call(w, O.run); return; }
  if (w.order === O.quiet) { if (y.x > -19 || (y.x > -25 && (w.gang.some((q) => q.hp < q.max) || [...w.fires, ...w.booms, ...w.bolts].some((f) => w.gang.some((q) => dist(q, f) < 7))))) call(w, O.shut); return; }
  if (w.order !== O.guard && w.order !== O.clear && y.held <= 0 && w.guardRest <= 0 && dist(cap, y) < 8 && !indoors(cap) && clear(cap, y) && w.since > 3) return gives(w, O.guard);
  if (w.order !== O.run && !w.holds && w.since > 2 && bows && ROPES.some((k) => { const T = w.teams[k]; return dist(EXITS[T.exit], y) < 16 && open(T); })) { call(w, O.bows, true); return; } // (a rope burns: the bows hold that way out until a new one lies)
  w.cornered = ROPES.some((k) => w.teams[k].near) ? w.cornered + DT : Math.max(0, w.cornered - DT);
  if (dist(w.was, y) > 7) { w.was = { x: y.x, y: y.y }; w.still = 0; } else w.still += DT;
  if (w.order === O.shut || w.order === O.all) {
    const lasts = (w.order === O.shut ? 12 : 10) * w.pace;
    if (y.held > 0 && w.since > 2 && w.kegs.some((k) => !k.gone && !k.lit && dist(k, y) < 6)) return call(w, O.clear);
    if ((y.held > 0 && w.since > 2) || (w.cornered > 0.25 && w.since > 4)) return call(w, bows || !w.reserve ? O.bows : O.all);
    if (w.since > lasts || (w.since > 4 && !fencers) || (w.since > 4.5 && w.still > 3) || (w.order === O.shut && w.since > 2.5 && fallen > 0)) return call(w, (near && w.since > 7) || (w.still > 3 && w.log[w.log.length - 1]?.order !== O.clear && !w.log.slice(-2).some((l) => l.order === O.clear)) ? O.clear : bows || !w.reserve ? O.bows : O.all);
  } else if (w.order === O.clear) { if (w.since > 3.6) return call(w, bows || !w.reserve ? O.bows : O.all); }
  else if (w.order === O.bows) { if (w.volleys >= 4 || w.since > 12) return call(w, w.still > 3 || near ? O.clear : O.all); }
  else if (w.order === O.guard && y.held > 0 && w.since > 1 && bows) return call(w, O.bows); // (you lie there: that comes first)
  else if (w.order === O.guard && (w.since > 8 || (w.since > 3 && dist(cap, y) > 11))) return call(w, w.reserve ? O.all : bows ? O.bows : O.all); // (he is out of your reach again)
}

/** Is this way out without a rope, and nobody there in time to pull one? */
const open = (T: Team): boolean => T.burnt > 0 || (T.ready === 0 && T.late);
/** s to spare before he who sees to a rope leaves it to fight; how far ahead of you the others cut you off. */
const LEAVES = 1, AHEAD = 5;
/** s a fencer needs to a rope: to whichever post is nearer. */
const reach = (q: P, k: number): number => Math.min(...lurks(k + 1).map((l) => route(q, l, true).far)) / RUN.fencer;
/**
 * Who sees to which rope. The ropes lie ready at the ways out and any fencer can pull one: each rope has one of them who sees to it, whoever is best
 * placed, and the others are at you. He who sees to a rope fights too while he could still be back at it before you.
 */
function shares(w: World): void {
  const men = w.gang.filter((q) => live(q) && q.role === 'fencer'), yours = ROPES.map((k) => yourWay(w, k + 1)), was = men.map((q) => q.team);
  let pick: number[] = [];
  const far = men.map((q) => ROPES.map((k) => reach(q, k) + Math.max(0, q.down)));
  if (w.luck) { const all = men.map((_, m) => m); pick = ROPES.map(() => all.splice(Math.floor(w.rand() * all.length), 1)[0]); }
  else {
    let best = -Infinity;
    const tries = (at: number[]): void => {
      if (at.length < ROPES.length) { for (let m = -1; m < men.length; m++) if (m < 0 || !at.includes(m)) tries([...at, m]); return; }
      // For each rope how many s before you somebody is there; one that nobody sees to is the better left the further you have to it.
      const early = at.map((m, k) => (m < 0 ? yours[k] - 12 : Math.min(1.5, yours[k] - far[m][k])));
      const v = Math.min(...early) + 0.2 * early.reduce((a, b) => a + b, 0) - at.reduce((a, m, k) => a + (m < 0 || was[m] === k ? 0 : 0.5), 0);
      if (v > best) { best = v; pick = at; }
    };
    tries([]);
  }
  for (const q of men) q.team = -1;
  ROPES.forEach((k) => {
    const q = men[pick[k]], T = w.teams[k]; if (!q) { T.late = true; return; }
    q.team = k; T.late = far[pick[k]][k] > yours[k];
    q.rope = w.luck || yours[k] < (q.rope ? reach(w.you, k) + LEAVES + 1 : far[pick[k]][k] + LEAVES);
  });
  const k = ROPES.slice().sort((a, b) => yours[a] - yours[b])[0], second = men.map((q, m) => ({ q, far: far[m][k] - (was[m] === k && q.rope ? 1 : 0) })).filter((o) => o.q.team < 0).sort((a, b) => a.far - b.far)[0], stays = second && was[men.indexOf(second.q)] === k && second.q.rope;
  for (const q of men) if (q.team < 0) q.rope = false;
  if (!w.luck && second && yours[k] < (stays ? 5 : 3.5)) { second.q.team = k; second.q.rope = true; } // (the one you are making for: a second takes the other post)
}
/** Caught: thrown back from the rope, which is tight again by the time you are up. */
function trips(w: World, T: Team): void { const e = EXITS[T.exit], y = w.you; y.held = 1.7; y.trips++; y.x += -e.ux * 2.4; y.y += -e.uy * 2.4; T.rest = 1.3; if (live(w.gang[w.cap]) && w.order !== ORDER.run) w.cry = w.t; T.taut = 0; w.volley = Math.max(w.volley, 0); for (const q of w.gang) if (q.role === 'fencer') q.rest = Math.min(q.rest, 0.1); }
/** The ropes: slack on the ground while you are far, pulled tight across the gap when you are about to go through it. */
function ropes(w: World): void {
  const y = w.you; w.teams[0].called -= DT;
  if (w.order !== ORDER.quiet && w.teams[0].called <= 0) { w.teams[0].called = w.luck ? 8 : 0.3; shares(w); }
  for (const k of ROPES) {
    const T = w.teams[k], e = EXITS[T.exit]; T.rest -= DT;
    const held = w.gang.some((q) => live(q) && q.role === 'fencer' && q.rope && q.team === k && q.down <= 0 && Math.min(...lurks(T.exit).map((l) => dist(q, l))) < 1.5); // (it is made fast to a post on either side: one of them can pull it tight)
    if (T.burnt < FIRE.rope - FIRE.through) T.ready = held ? T.ready + DT : 0; // (a rope on fire stays up until it is burnt through)
    T.burnt -= DT; if (T.burnt > 0 && T.burnt < FIRE.rope - FIRE.through) T.ready = 0; // (it holds until it is burnt through)
    const gap = (y.x - e.x) * -e.ux + (y.y - e.y) * -e.uy, off = Math.abs((y.x - e.x) * e.uy) + Math.abs((y.y - e.y) * e.ux), past = { x: e.x + e.ux * 2.6, y: e.y + e.uy * 2.6 };
    // (tight while you are near enough to be through the gap in one Blink, or a step from it)
    const due = gap > -0.3 && ((gap < 3.6 && off < GAP + 1.5) || dist(past, y) < BLINK + 3);
    T.taut = T.ready > 0.5 && T.rest <= 0 && due ? Math.min(1, T.taut + DT / 0.35) : 0; T.near = T.taut > 0 && gap < 6 && off < GAP + 3;
    if (T.taut >= 1 && gap < 0.5 && gap > -1 && off < GAP && y.held <= 0) trips(w, T);
  }
}

/** The orders with the bows out of hiding. */
const inOpen = (w: World): boolean => w.order === ORDER.bows || w.order === ORDER.guard || w.order === ORDER.all;
/** The first order: those behind the stack rise at your back and shoot once, and then make for the inn. */
const springs = (w: World, T: Team): boolean => w.order === ORDER.shut && w.log.length === 1 && T.post > 3 && (w.volleys < 2 || dist(T.at, w.you) < 9) && w.since < 9;
/** Where a band of bows waits for its order: the post from where it will see you, near but not too near, and from another side than the others. */
function posts(w: World): void {
  const y = w.you, hides = !inOpen(w); let other: P | null = null; const gap = w.holds ? ROPES.map((k) => w.teams[k]).filter(open).map((T) => EXITS[T.exit]).sort((a, b) => dist(a, y) - dist(b, y))[0] : undefined, lost = gap && { x: gap.x - gap.ux * 2, y: gap.y - gap.uy * 2 }; // (a gap is open: the bows see to that)
  { const [a, b] = BANDS.map((k) => w.gang.filter((q) => live(q) && q.team === k)), lone = (o: Body[]): boolean => o.filter((q) => q.role === 'crossbow').length < 2; if (a.length && b.length && lone(a) && lone(b)) for (const q of b) q.team = BANDS[0]; } // (what is left of two bands makes one)
  for (const k of BANDS) {
    const T = w.teams[k], men = w.gang.filter((q) => live(q) && q.team === k), go = lost ?? { x: y.x + y.vx * 1.6, y: y.y + y.vy * 1.6 }; T.called -= DT;
    if (!men.length) continue;
    const o = w.teams[BANDS[0] + BANDS[1] - k], mates = w.gang.filter((q) => live(q) && q.team === BANDS[0] + BANDS[1] - k);
    if (lost && !hides && men[0] && (!mates.length || dist(men[0], lost) <= dist(mates[0], lost))) { T.at = lost; other = lost; continue; } // (into the gap with them)
    if (!hides && mates.length) { const d = dist(T.at, o.at), [ux, uy] = unit(T.at.x - o.at.x, T.at.y - o.at.y), to = { x: T.at.x + ux * 4 * DT, y: T.at.y + uy * 4 * DT }; if (d < 7 && !indoors(to) && clear(to, T.at)) T.at = to; } // (not two bands for one blast)
    if (!hides && w.since < 1 && men.every((q) => !indoors(q)) && clear(T.at, y) && dist(T.at, y) > 4 && dist(T.at, y) < 13) { other = T.at; continue; } // (they have you in sight: they stay)
    if (hides && !springs(w, T)) T.at = POSTS[T.post].out; else if (!men.some((q) => q.does === 1) && men.some((q) => dist(q, T.at) < 3) && !(w.order === ORDER.quiet) && (!clear(T.at, y, 0.3) || dist(T.at, y) > 11)) { const [ux, uy] = unit(route(T.at, y, true).to.x - T.at.x, route(T.at, y, true).to.y - T.at.y); T.at = { x: T.at.x + ux * 4 * DT, y: T.at.y + uy * 4 * DT }; } // (no sight of you from there: they walk up behind the door)
    if (!hides || springs(w, T)) { const d = dist(T.at, y), [ux, uy] = unit(T.at.x - y.x, T.at.y - y.y); if (d < 5.5 && free(T.at, { x: T.at.x + ux, y: T.at.y + uy }, false)) T.at = { x: T.at.x + ux * 5 * DT, y: T.at.y + uy * 5 * DT }; } // (you come at them: they give ground behind the door)
    if (springs(w, T)) { other = T.at; continue; }
    if (hides && T.post > 3 && men.some((q) => dist(q, y) < 10)) { other = POSTS[T.post].out; continue; } // (they stay down behind the stack until you are away from it)
    if (w.order !== ORDER.quiet && T.called <= 0 && (hides || (T.ready === 0 && w.since < 1))) {
      T.called = w.luck ? 4 : 0.8; let best = -Infinity, pick = T.post;
      POSTS.forEach((p, j) => {
        if (j > 3) return; // (a stack is where they wait for you to come; after that it is the inn)
        if (w.teams.some((o, m) => m !== k && o.kind === 'bows' && o.post === j && w.gang.some((q) => live(q) && q.team === m))) return;
        const d = dist(p.out, go), a = other ? ((p.out.x - y.x) * (other.x - y.x) + (p.out.y - y.y) * (other.y - y.y)) / (d * dist(other, y) + 1e-6) : 0;
        const v = w.luck ? w.rand() : (clear(p.out, y) ? 2 : 0) - Math.max(0, 6 - d) * 0.6 - Math.max(0, d - 11) * 0.35 - Math.max(0, a) * 1.5 - route(men[0], p.hide, true).far * 0.05 + (j === T.post ? 1.5 : 0);
        if (v > best) { best = v; pick = j; }
      });
      if (T.post !== pick) T.at = POSTS[pick].out; T.post = pick;
    }
    other = POSTS[T.post].out;
  }
}

/** Where the captain stands: all along the inn's walls, so that he goes with you as you go round, never far from a door. */
const STANDS: P[] = [];
for (let x = -IX - 1.3; x <= IX + 1.4; x += (IX * 2 + 2.6) / 6) for (const y of [-1, 1]) STANDS.push({ x, y: y * (IY + 1.3) });
for (const x of [-1, 1]) for (const y of [-2.2, 0, 2.2]) STANDS.push({ x: x * (IX + 1.3), y });
function acts(w: World, q: Body): void {
  const y = w.you, O = ORDER, T = w.teams[q.team];
  if (q.down > 0) { q.down -= DT; q.vx = q.vy = 0; return; }
  q.rest -= DT;
  if (w.order === O.run) { const e = EXITS[[1, 2, 3].sort((a, b) => route(q, EXITS[a], true).far - route(q, EXITS[b], true).far)[0]]; const off = { x: e.x + e.ux * 3.2, y: e.y + e.uy * 3.2 }; if (goes(q, off) || dist(q, off) < 2) q.gone = true; return; }
  if (w.order === O.quiet) { q.vx = q.vy = 0; return; }
  if (w.since < 0.25 + (q.id * 0.37 % 0.5)) { q.vx *= 0.8; q.vy *= 0.8; return; } // (each a moment after the word)
  const toYou = unit(y.x - q.x, y.y - q.y), d = dist(q, y);
  if (q.role === 'captain') {
    const v = (p: P): number => { const e = dist(p, y); return (clear(p, y) ? (w.order === O.guard ? -6 : 8) : 0) - (indoors(p) ? 6 : 0) + Math.min(e, 13) * 0.5 - Math.max(0, 9.5 - e) * 1.2 - Math.max(0, e - 15) * 0.4 - route(q, p, true).far * 0.15 - Math.min(8, ...w.gang.filter((o) => live(o) && o.role === 'door' && o.team >= 0).map((o) => dist(o, p))) * 0.6; }; // (and not far from a shield)
    if (d < 5 && y.held <= 0 && q.rest <= 0 && !indoors(q) && clear(q, y)) { q.rest = 9; w.bolts.push({ x: q.x, y: q.y, vx: toYou[0] * 22, vy: toYou[1] * 22, left: 6, yours: false }); for (let k = 0; k < 5; k++) { y.x += toYou[0] * 0.5; y.y += toYou[1] * 0.5; solid(y, 0.55, false, w); } }
    if (w.word) { // out from behind his shield, arm up, for all to hear
      const by = w.gang.find((o) => live(o) && o.role === 'door' && o.team < 0), [ux, uy] = toYou, side = by && (by.x - q.x) * -uy + (by.y - q.y) * ux > 0 ? -1 : 1, at = { x: q.x - uy * side, y: q.y + ux * side }, other = { x: q.x + uy * side, y: q.y - ux * side };
      if (w.word.t < 0.45) goes(q, free(q, at, false) ? at : other, 7); else q.vx = q.vy = 0; return;
    }
    if (w.lull > 0) { goes(q, innerDoor(q), 7.5); return; } // (cut short: in through the nearest door)
    if (q.does === 1) { q.vx = q.vy = 0; q.aims += DT; if (q.aims > 0.9) { q.does = 0; q.rest = 4.5; const lead = d / 24 * 0.7, [sx, sy] = unit(y.x + y.vx * lead - q.x, y.y + y.vy * lead - q.y); w.bolts.push({ x: q.x, y: q.y, vx: sx * 24, vy: sy * 24, left: 22, yours: false }); } return; } // (a pistol shot from afar, aimed for a second)
    if (d > 7 && d < 18 && q.rest <= 0 && !indoors(q) && clear(q, y) && dist(q, q.aim) < 1 && w.order !== O.guard) { q.does = 1; q.aims = 0; }
    q.t -= DT;
    if (q.t <= 0 || d < 8) { let at = STANDS[0]; for (const p of STANDS) if (v(p) > v(at)) at = p; if (v(at) > v(q.aim) + 0.6) q.aim = at; q.t = 0.8; }
    goes(q, q.aim); return;
  }
  if (q.role === 'fencer') {
    const nth = (n: number): number => w.gang.filter((o) => live(o) && o.role === 'fencer' && !o.rope).indexOf(q) - n; // (which of those who are at you)
    if (q.does === 2) { q.t += DT; q.vx = q.aim.x * 15; q.vy = q.aim.y * 15; if (d < 1 && q.out) { q.out = false; strike(w, 12); } if (q.t > 0.24) { q.does = 0; q.rest = 1.5; } return; }
    if (q.does === 1) { q.t += DT; q.vx = q.vy = 0; if (q.t > 0.45) { q.does = 2; q.t = 0; q.out = true; } else if (q.t < 0.3) q.aim = { x: toYou[0], y: toYou[1] }; return; }
    // (out of a bolt's way)
    const shot = w.bolts.find((s) => s.yours && dist(s, q) < 5 && (q.x - s.x) * s.vx + (q.y - s.y) * s.vy > 0 && Math.abs((q.x - s.x) * s.vy - (q.y - s.y) * s.vx) / Math.hypot(s.vx, s.vy) < 0.8);
    if (shot && q.waits) { q.waits = false; q.does = 2; q.t = 0.05; q.out = false; const [sx, sy] = unit(shot.vx, shot.vy); q.aim = { x: -sy * 0.8, y: sx * 0.8 }; return; }
    if (w.since > 6 && !q.waits) q.waits = true;
    if (q.rope && T) { // he sees to a rope: behind the bank by the nearer post, and in the gap when it has burnt through
      const e = EXITS[T.exit], gone = T.burnt > 0 && T.burnt < FIRE.rope - FIRE.lasts;
      if (d < 2.2 && q.rest <= 0 && clear(q, y) && (gone || y.held > 0)) { q.does = 1; q.t = 0; return; }
      if (gone && dist(e, y) < 12 && !w.fires.some((f) => f.t >= 0 && dist(f, e) < FIRE.r + 1)) { goes(q, e); return; }
      const [a, b] = lurks(T.exit), o = w.gang.find((m) => m !== q && live(m) && m.rope && m.team === q.team);
      if (y.held > 0 && T.burnt <= 0 && d < 9 && o && o.down <= 0 && dist(o, y) + o.id * 1e-3 > d + q.id * 1e-3) { goes(q, y); return; } // (you lie there: the nearer one comes in over the rope, the other keeps hold of it)
      goes(q, (o ? dist(q, a) + dist(o, b) < dist(q, b) + dist(o, a) : dist(q, a) < dist(q, b)) ? a : b); return;
    }
    const lost = w.teams.find((o) => o.kind === 'rope' && open(o) && dist(EXITS[o.exit], y) < 15); // (a rope burns: they stand in that gap)
    if (lost && w.order !== O.clear && d > 2.5 && nth(0) < 2) { const e = EXITS[lost.exit], mate = nth(0) % 2 - 0.5; goes(q, { x: e.x - e.ux * 0.6 + e.uy * mate * 1.4, y: e.y - e.uy * 0.6 + e.ux * mate * 1.4 }, 7.5); return; }
    if (w.lull > 0) { const [ux, uy] = unit(q.x - y.x, q.y - y.y), at = { x: y.x + ux * 5, y: y.y + uy * 5 }; if (d < 4.5 && clear(q, at) && !indoors(at)) goes(q, at, 4); else q.vx = q.vy = 0; return; } // (no word: they step back and look round for him)
    if (w.order === O.clear) { goes(q, innerDoor(q), 7); return; }
    if (w.order === O.bows && y.held <= 0) { // out of the line of fire, on the side away from the bows
const from = BANDS.map((k) => POSTS[w.teams[k].post].out).reduce((p, o) => ({ x: p.x + (o.x - y.x) / (dist(o, y) + 1), y: p.y + (o.y - y.y) / (dist(o, y) + 1) }), { x: 0, y: 0 }), [ux, uy] = unit(-from.x, -from.y), mate = nth(0) % 2 - 0.5;
      const at = { x: y.x + ux * 5 - uy * mate * 7, y: y.y + uy * 5 + ux * mate * 7 }; if (clear(at, y) && free(y, at, false)) { goes(q, at); return; }
    }
    if (w.order === O.guard) { const c = w.gang[w.cap], [ux, uy] = unit(y.x - c.x, y.y - c.y), mate = nth(0) - 0.5; if (!indoors(c) && d > 3 && nth(0) < 2) { goes(q, { x: c.x + ux * 3 - uy * mate * 2.4, y: c.y + uy * 3 + ux * mate * 2.4 }); return; } }
    if (d < 3.4 && q.rest <= 0 && clear(q, y)) { q.does = 1; q.t = 0; return; }
    // Drive: from the side away from the nearest rope, one at each shoulder.
    const e = ROPES.filter((k) => w.gang.some((p) => live(p) && p.team === k)).map((k) => EXITS[w.teams[k].exit]).sort((a, b) => route(y, a, false).far - route(y, b, false).far)[0], way = e ? route(y, e, false).to : { x: y.x + y.vx, y: y.y + y.vy }, [ux, uy] = unit(way.x - y.x, way.y - y.y), side = nth(0) % 2 ? 1 : -1;
    if (nth(0) > 1) { // the others are ahead of you, each on the way to another way out, and close in from there
      const on = route(y, [...EXITS.slice(1)].sort((a, b) => route(y, a, false).far - route(y, b, false).far)[nth(2) % 3], false).to, [ox, oy] = unit(on.x - y.x, on.y - y.y), off = d < 6 && Math.abs((q.x - y.x) * oy - (q.y - y.y) * ox) < 1.5 ? 1.5 : AHEAD, p = { x: y.x + ox * off, y: y.y + oy * off };
      goes(q, !indoors(p) && clear(p, y) ? p : y); return;
    }
    const at = { x: y.x - ux * 1.6 - uy * 2 * side, y: y.y - uy * 1.6 + ux * 2 * side }; goes(q, clear(at, y) ? at : y); return;
  }
  // The captain's own: before him wherever he goes.
  if (q.team < 0) { const c = w.gang[w.cap]; if (w.word && w.word.t < WORD) { q.vx = q.vy = 0; q.out = true; return; } const [cx, cy] = unit(y.x - c.x, y.y - c.y); q.out = !indoors(q) && dist(q, c) < 3; goes(q, live(c) && !indoors(c) ? { x: c.x + cx * 1.5, y: c.y + cy * 1.5 } : live(c) ? { x: c.x, y: c.y } : POSTS[1].hide, 7.5); return; }
  // The bows and the one who carries their door.
  const P0 = POSTS[T.post], men = w.gang.filter((o) => live(o) && o.team === q.team), bows = men.filter((o) => o.role === 'crossbow'), m = bows.indexOf(q);
  const cap = w.gang[w.cap], near = BANDS.map((k) => ({ k, far: Math.min(...w.gang.filter((o) => live(o) && o.team === k).map((o) => route(o, cap, true).far)) })).sort((a, b) => a.far - b.far)[0]?.k, guard = w.order === O.guard && indoors(cap) === false; let out = T.at; // (both bands to him, one at each side)
  if (guard && !indoors(cap)) { const [ux, uy] = unit(y.x - cap.x, y.y - cap.y); const s = near === q.team ? 1 : -1; out = { x: cap.x + ux * 1.5 - uy * 2.6 * s, y: cap.y + uy * 1.5 + ux * 2.6 * s }; }
  if (!inOpen(w) && !springs(w, T)) { q.does = 0; q.out = false; if (goes(q, { x: P0.hide.x + (q.role === 'door' ? 0 : m ? 1 : -1), y: P0.hide.y })) q.waits = true; return; }
  const [ux, uy] = unit(y.x - out.x, y.y - out.y);
  if (q.role === 'door') { q.out = goes(q, { x: out.x + ux * 0.9, y: out.y + uy * 0.9 }) || dist(q, out) < 1.6; return; }
  const wide = q.does === 1 || !men.some((o) => o.role === 'door') ? 2.3 : 1, s = m ? 1 : -1;
  q.out = goes(q, { x: out.x - uy * wide * s - ux * 0.4, y: out.y + ux * wide * s - uy * 0.4 }) || dist(q, out) < 3;
  if (q.does === 1) { q.t += DT; if (q.t < 0.65) { const lead = (0.15 + d / 17 * 0.8) * [1, 0.1, 0.7, -0.4][q.id % 4]; q.aim = { x: y.x + y.vx * lead, y: y.y + y.vy * lead }; } }
}

/** All the bows shoot on one word: when most are out and see you, they step from behind the door, aim for a second, and let go together. */
function volleys(w: World): void {
  if (!inOpen(w) && !BANDS.some((k) => springs(w, w.teams[k]))) { w.volley = 0; for (const q of w.gang) if (q.role === 'crossbow') q.does = 0; return; }
  if (w.lull > 0) { w.volley = 0; for (const q of w.gang) if (q.role === 'crossbow') q.does = 0; return; }
  const bows = w.gang.filter((q) => live(q) && q.role === 'crossbow' && q.down <= 0), set = bows.filter((q) => q.out && clear(q, w.you));
  w.volley += DT;
  if (w.volley < 0) return;
  if (!bows.some((q) => q.does === 1)) { if (set.length && (set.length >= bows.length * 0.7 || w.volley > (w.you.held > 0 ? 0.15 : 1.1))) { for (const q of set) { q.does = 1; q.t = 0; } w.volley = 0; } return; }
  if (w.volley > 0.85) { for (const q of bows) { if (q.does !== 1) continue; q.does = 0; const [ux, uy] = unit(q.aim.x - q.x, q.aim.y - q.y); w.bolts.push({ x: q.x + ux * 0.5, y: q.y + uy * 0.5, vx: ux * 17, vy: uy * 17, left: 24, yours: false }); } w.volleys++; w.volley = -0.8; }
}

/** The doors they carry, as lines: each between its band and you while it is out. */
export const shields = (w: World): { a: P; b: P; by: Body }[] => w.gang.filter((q) => live(q) && q.role === 'door' && q.out && q.down <= 0 && clear(q, w.you)).map((q) => { const [ux, uy] = unit(w.you.x - q.x, w.you.y - q.y), x = q.x + ux * 0.6, y = q.y + uy * 0.6; return { a: { x: x - uy * DOORHALF, y: y + ux * DOORHALF }, b: { x: x + uy * DOORHALF, y: y - ux * DOORHALF }, by: q }; });
export function crosses(p: P, q: P, a: P, b: P): boolean { const s = (k: P, l: P, m: P): number => (l.x - k.x) * (m.y - k.y) - (l.y - k.y) * (m.x - k.x); return s(p, q, a) * s(p, q, b) < 0 && s(a, b, p) * s(a, b, q) < 0; }

/** Fire is thrown, so it goes over the bank: it burns where it lands, everybody there, a rope across it and kegs. */
function flames(w: World): void {
  for (const f of w.fires) {
    const lands = f.t < 0 && f.t + DT >= 0; f.t += DT; if (f.t < 0) continue;
    for (const q of w.gang) if (live(q) && !indoors(q) && !indoors(f) && dist(q, f) < FIRE.r) { if (lands) hurt(w, q, FIRE.harm); else q.hp -= FIRE.burns * DT; }
    if (dist(w.you, f) < FIRE.r) strike(w, 8 * DT);
    for (const k of w.kegs) if (!k.gone && !k.lit && dist(k, f) < FIRE.r) k.lit = 1.6;
    for (const k of ROPES) { const T = w.teams[k], e = EXITS[T.exit]; if (T.burnt <= 0 && Math.abs((f.x - e.x) * e.ux + (f.y - e.y) * e.uy) < FIRE.r && Math.abs((f.x - e.x) * e.uy) + Math.abs((f.y - e.y) * e.ux) < GAP + FIRE.r * 0.7) { T.burnt = FIRE.rope; } }
  }
  w.fires = w.fires.filter((f) => f.t < FIRE.lasts);
}
export interface Input { mx: number; my: number; shoot?: P | null; burst?: boolean; blink?: P | null; fire?: P | null }
export function step(w: World, inp: Input): void {
  const y = w.you; if (y.out >= 0 || y.hp <= 0) return;
  w.t += DT; y.held -= DT; y.burst -= DT; y.fire -= DT; y.blink -= DT; y.shoot -= DT; y.mind = Math.min(100, y.mind + 5 * DT); y.hp = Math.min(100, y.hp + 0.5 * DT);
  if (w.order !== ORDER.quiet) w.coach = Math.min(1, w.coach + DT / 0.9);
  const l = Math.hypot(inp.mx, inp.my), v = y.held > 0 ? 0 : WALK / Math.max(1, l); y.vx = inp.mx * v; y.vy = inp.my * v;
  // Blink goes past the inn and the stacks, not over the bank or the coach, and a tight rope catches it.
  if (inp.blink && y.mind >= 40 && y.blink <= 0 && y.held <= 0) { y.mind -= 40; y.blink = 0.5; const [ux, uy] = unit(inp.blink.x - y.x, inp.blink.y - y.y); let far = Math.min(BLINK, dist(inp.blink, y)); const from = { x: y.x, y: y.y }; for (; far > 0; far -= 0.5) { const p = { x: y.x + ux * far, y: y.y + uy * far }; if (![INN, ...SOLID].some((b) => inBox(b, p.x, p.y, 0.5)) && ![...BANK, ...(w.coach > 0 ? [COACH] : [])].some((b) => cuts(b, y, p, 0.3))) break; }
    if (far < 1) { y.mind += 40; far = 0; } // (nowhere to go: nothing spent)
    y.x += ux * far; y.y += uy * far;
    for (const k of ROPES) { const T = w.teams[k], e = EXITS[T.exit]; if (T.taut >= 1 && crosses(from, y, { x: e.x - e.uy * GAP, y: e.y - e.ux * GAP }, { x: e.x + e.uy * GAP, y: e.y + e.ux * GAP })) { y.x = e.x; y.y = e.y; trips(w, T); } }
    // (nor does it go past somebody who stands in a gap: you come out in front of them)
    for (const e of EXITS) { const [a, b] = [{ x: e.x - e.uy * GAP, y: e.y - e.ux * GAP }, { x: e.x + e.uy * GAP, y: e.y + e.ux * GAP }]; if (!crosses(from, y, a, b)) continue; const [vx, vy] = unit(y.x - from.x, y.y - from.y), by = w.gang.find((q) => live(q) && q.down <= 0 && dist(q, e) < GAP + 0.5 && Math.abs((q.x - from.x) * vy - (q.y - from.y) * vx) < 0.9 && (q.x - from.x) * vx + (q.y - from.y) * vy > 0); if (by) { const l = Math.max(0, dist(from, by) - 1.2); y.x = from.x + vx * l; y.y = from.y + vy * l; } }
  }
  if (inp.fire && y.fire <= 0 && y.held <= 0) { y.fire = FIRE.every; const [ux, uy] = unit(inp.fire.x - y.x, inp.fire.y - y.y), far = Math.min(FIRE.reach, dist(inp.fire, y)); w.fires.push({ x: y.x + ux * far, y: y.y + uy * far, t: -FIRE.flies }); }
  flames(w);
  y.x += y.vx * DT; y.y += y.vy * DT; solid(y, 0.55, false, w); if (w.order === ORDER.quiet && y.x < -OX) y.y = Math.max(-GAP, Math.min(GAP, y.y)); // (up to the yard there is only the road)
  if (inp.shoot && y.shoot <= 0 && y.held <= 0) { y.shoot = 0.75; const [ux, uy] = unit(inp.shoot.x - y.x, inp.shoot.y - y.y); w.bolts.push({ x: y.x, y: y.y, vx: ux * 24, vy: uy * 24, left: 18, yours: true }); }
  if (inp.burst && y.burst <= 0 && y.held <= 0) { y.burst = 5; w.booms.push({ x: y.x, y: y.y, r: BURST, t: -1 }); for (const q of w.gang) if (live(q) && dist(q, y) < BURST + 0.5 && clear(q, y)) hurt(w, q, 60); }
  if (y.held <= 0) for (const q of w.gang) if (live(q) && q.down <= 0 && !indoors(q)) { const d = dist(q, y); if (d < 0.95 && d > 1e-6) { const [ux, uy] = unit(y.x - q.x, y.y - q.y); y.x += ux * (0.95 - d); y.y += uy * (0.95 - d); } } // (one doesn't walk through them)
  solid(y, 0.55, false, w); commands(w); ropes(w); posts(w);
  if (w.order === ORDER.all && w.since > 0.9 && w.reserve > 0) { for (let k = 0; k < w.reserve; k++) { const q = w.gang[w.gang.length - 1]; w.gang.push({ ...q, id: w.gang.length, role: 'fencer', hp: HP.fencer, max: HP.fencer, x: -2 + k * 4, y: 0, down: 0, team: -1, does: 0, rest: 1, gone: false, aim: { x: 0, y: 0 } }); } w.reserve = 0; }
  for (const q of w.gang) if (live(q)) { acts(w, q); if (q.does !== 2) for (const f of w.fires) { const d = dist(q, f); if (d < FIRE.r + 0.7 && f.t > -0.1) { const [ux, uy] = unit(q.x - f.x, q.y - f.y), s = Math.sign(q.vx * -uy + q.vy * ux) || 1; q.vx = ux * (d < FIRE.r ? 5 : 1) - uy * s * 5; q.vy = uy * (d < FIRE.r ? 5 : 1) + ux * s * 5; } } // (round a fire)
    q.x += q.vx * DT; q.y += q.vy * DT; }
  for (const a of w.gang) if (live(a) && !indoors(a)) { const at = (q: P): boolean => DOORS.some((o) => dist(o, q) < 2); for (const b of w.gang) if (b.id > a.id && live(b) && !indoors(b) && !at(a) && !at(b)) { const d = dist(a, b); if (d < 0.8 && d > 1e-6) { const [ux, uy] = unit(a.x - b.x, a.y - b.y), m = (0.8 - d) / 2; a.x += ux * m; a.y += uy * m; b.x -= ux * m; b.y -= uy * m; } } if (!DOORS.some((d) => dist(d, a) < 1.5)) solid(a, a.role === 'captain' ? 0.75 : 0.55, true, w); }
  volleys(w);
  if (w.order === ORDER.clear && w.since > 0.1) for (const k of w.kegs.filter((o) => !o.gone).sort((a, b) => dist(a, y) - dist(b, y)).slice(0, 2)) if (!k.lit && w.since < 0.3 && dist(k, y) < 6) k.lit = 0.01;
  if (w.order === ORDER.clear && w.since > 0.3 && w.since < 1.5 && !w.kegs.some((k) => !k.gone && (k.lit || dist(k, y) < 5))) { // none near you: one is rolled out of the door at you
    const d = [...DOORS].sort((a, b) => dist(a, y) - dist(b, y)).find((o) => clear({ x: o.x + o.ux, y: o.y + o.uy }, y) && !w.gang.some((q) => live(q) && !indoors(q) && dist(q, o) < (w.since < 1 ? 4 : 2))); if (d) w.kegs.push({ x: d.x + d.ux, y: d.y + d.uy, lit: 0.01, gone: false, to: { x: y.x + y.vx * 0.6, y: y.y + y.vy * 0.6 } });
  }
  for (const k of w.kegs) if (k.to && !k.gone) { const d = dist(k, k.to), [ux, uy] = unit(k.to.x - k.x, k.to.y - k.y), v = Math.min(9 * DT, d); if (d < 0.1 || [INN, ...SOLID].some((b) => inBox(b, k.x + ux * (v + 0.3), k.y + uy * (v + 0.3), 0.2) && !inBox(b, k.x, k.y, 0.2))) k.to = undefined; else { k.x += ux * v; k.y += uy * v; } }
  for (const k of w.kegs) if (k.lit && !k.gone) { k.lit += DT; if (k.lit > 2.4) boom(w, k); }
  const doors = shields(w);
  w.bolts = w.bolts.filter((s) => {
    const p = { x: s.x, y: s.y }; s.x += s.vx * DT; s.y += s.vy * DT; s.left -= Math.hypot(s.vx, s.vy) * DT;
    if (s.left <= 0 || !clear(p, s)) return false;
    if (!s.yours) { if (dist(s, y) < 0.75) { strike(w, 10); return false; } return true; }
    for (const d of doors) if (crosses(p, s, d.a, d.b)) { d.by.hp -= 15; return false; }
    for (const k of w.kegs) if (!k.gone && dist(k, s) < 0.8) { boom(w, k); return false; }
    for (const q of w.gang) if (live(q) && !indoors(q) && dist(q, s) < 0.85 && !(q.does === 2 && !q.out)) { hurt(w, q, 30); return false; }
    return true;
  });
  w.booms = w.booms.filter((o) => (o.t += DT) < (o.r === BURST ? -0.4 : 0.5));
  for (let k = 0; k < 4; k++) { const e = EXITS[k]; if ((y.x - e.x) * e.ux + (y.y - e.y) * e.uy > 2.5 && w.order !== ORDER.quiet) y.out = k; }
}

/** Somebody with a head on their shoulders: makes for the way out that looks open, shoots who stands in it, and bursts when they close in. `soft`: never strikes. */
export function player(w: World, mem: { exit: number; t: number }, soft = false, blinks = false, burns = false): Input {
  const y = w.you; mem.t -= DT;
  if (w.order === ORDER.quiet) { mem.exit = 1 + Math.floor(w.rand() * 3); mem.t = 2; return { mx: 1, my: 0 }; }
  const foes = w.gang.filter((q) => live(q) && !indoors(q) && clear(q, y)).sort((a, b) => dist(a, y) - dist(b, y)), roped = (k: number): boolean => w.teams.some((T) => T.kind === 'rope' && T.exit === k && T.taut > 0);
  if (mem.t <= 0) { mem.t = 0.4; let best = Infinity, pick = mem.exit; for (const k of [1, 2, 3]) { const s = yourWay(w, k) + (roped(k) && !burns ? 3 : 0) + (k === mem.exit ? -1 : 0) + w.rand() * 1.5; if (s < best) { best = s; pick = k; } } mem.exit = pick; }
  const e = EXITS[mem.exit], r = route(y, { x: e.x + e.ux * 3.2, y: e.y + e.uy * 3.2 }, false); let [mx, my] = unit(r.to.x - y.x, r.to.y - y.y);
  const block = roped(mem.exit) && dist(e, y) < FIRE.reach; if (block && !soft && dist(e, y) < 7) { const a = w.t * 0.9; mx = Math.cos(a) * 0.9; my = Math.sin(a) * 0.9; }
  for (const k of w.kegs) if (k.lit && !k.gone && dist(k, y) < KEGR + 1.5) { const [ux, uy] = unit(y.x - k.x, y.y - k.y); mx = ux + mx * 0.3; my = uy + my * 0.3; }
  for (const f of foes) if (f.role === 'fencer' && dist(f, y) < 2.6) { const [ux, uy] = unit(y.x - f.x, y.y - f.y); mx += ux * 0.5; my += uy * 0.5; }
  // (over the rope: through the gap in one Blink, from as far as it carries)
  const past = { x: e.x + e.ux * 3.2, y: e.y + e.uy * 3.2 }, blink = blinks && y.mind >= 40 && dist(past, y) < BLINK && clear(past, y, 0.35) ? past : null;
  const fire = burns && block && !w.fires.length && dist(e, y) < FIRE.reach ? { x: e.x, y: e.y } : null;
  if (soft) return { mx, my, blink: burns && block ? null : blink, fire };
  const at = foes.find((f) => dist(f, y) < 13);
  return { mx, my, shoot: at ? { x: at.x + at.vx * 0.2, y: at.y + at.vy * 0.2 } : null, burst: foes.filter((f) => dist(f, y) < BURST).length >= 2, blink: burns && block ? null : blink, fire };
}

/** Somebody who stays and fights: goes for whoever is in the open, keeps off at arm's length of a spell, walks round the inn to find them, and out of an aimed shot. */
export function fighter(w: World, hunts = false): Input {
  const y = w.you; if (w.order === ORDER.quiet) return { mx: 1, my: 0 };
  const foes = w.gang.filter((q) => live(q) && !indoors(q) && clear(q, y)).sort((a, b) => dist(a, y) - dist(b, y)), cap = w.gang[w.cap], bare = hunts && foes.includes(cap) && dist(cap, y) < 17 && !shields(w).some((o) => crosses(y, cap, o.a, o.b)), at = hunts ? (bare ? cap : foes.find((f) => f !== cap)) : foes[0]; // (`hunts`: shoots the captain whenever nothing is between, and keeps where he can be seen)
  let mx: number, my: number;
  if (at) { const [ux, uy] = unit(at.x - y.x, at.y - y.y), d = dist(at, y), in_ = d > 9 ? 0.9 : d < 5 ? -0.9 : 0, s = Math.sin(w.t * 0.9 + w.pace * 20) > 0 ? 1 : -1; mx = ux * in_ - uy * s * 0.8; my = uy * in_ + ux * s * 0.8; }
  else if (hunts && live(cap) && !indoors(cap)) { const q = route(y, cap, false); [mx, my] = unit(q.to.x - y.x, q.to.y - y.y); }
  else { const a = Math.atan2(y.y / 9, y.x / 18) + 0.5, r = route(y, { x: Math.cos(a) * 18, y: Math.sin(a) * 9 }, false); [mx, my] = unit(r.to.x - y.x, r.to.y - y.y); }
  for (const k of w.kegs) if (k.lit && !k.gone && dist(k, y) < KEGR + 1.5) { const [ux, uy] = unit(y.x - k.x, y.y - k.y); mx = ux; my = uy; }
  const near = at && w.kegs.some((k) => !k.gone && dist(k, y) < KEGR + 0.5 && dist(k, y) + dist(k, at) < dist(y, at) + 1);
  if (hunts && at !== cap && foes.includes(cap) && dist(cap, y) > 12) { const [ux, uy] = unit(cap.x - y.x, cap.y - y.y); mx += ux * 0.4; my += uy * 0.4; }
  return { mx, my, shoot: at && !near && !(hunts && w.word && at !== cap && y.shoot < 0.2 && foes.includes(cap)) ? { x: at.x + at.vx * 0.3, y: at.y + at.vy * 0.3 } : null, burst: foes.filter((f) => dist(f, y) < BURST).length >= 2 || (foes[0] !== undefined && dist(foes[0], y) < 2) };
}
