/**
 * What happens in a fight besides its enemies, played from its data (challenges/set-piece.ts): things that lie about and are taken, what goes off at a time, at a place or when
 * somebody falls, boons that last a while, and rooms with doors. challenge.ts runs it; view3d/set-piece.ts draws it.
 *
 * All of its state is in w.piece, in typed arrays, so a fight with it replays and rolls back as any other. why: design/2027-01-01-set-pieces-as-data
 */
import { RIVAL_TIER } from './rival-tiers';
import { standsBy } from './archetypes';
import { ARCH } from './archetypes';
import { FOE_ARCH } from './challenge-sizes';
import { BOONS, PLACES, type Act, type Boon, type Challenge, type Door, type Effect, type Foes, type Hall, type Spot, type Thing } from './challenges';
import { WALL } from './compile';
import { T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { indoorsClip } from './indoors';
import { burstFlash } from './jobs';
import { DOOR, POST_DOORS, beginPost, setDoor, type PostDoor } from './post';
import { segLen, wallAt } from './walls';
import { firstFoe, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TERRAIN, alive, runeMax, type World } from './world';

/** How many acts, things on the ground, doors, and what is about to happen there can be at once. */
export const PIECE = { acts: 40, kinds: 30, things: 64, doors: 12, soon: 24,
  /** u from a thing that takes it; s a ring warns before a burst or before somebody comes up; s they take to climb out; s a line is up. */
  near: 1.2, warn: 1.5, climbs: 0.6, says: 5,
  /** Times `harm` of a boon may not pass, and the longest anything may last, s. */
  most: 5, longest: 600,
} as const;
/** The row of the enemies' boons, after the seats'. */
const FOES = MAX_SEATS, ROWS = MAX_SEATS + 1, KINDS = BOONS.length;
const N = { on: 0, pending: 1, won: 2, said: 3, saidT: 4 } as const;

type Line = readonly [x1: number, y1: number, x2: number, y2: number];

/**
 * `n`: N. Per act: how often it has happened, its clock (ticks somebody has stood there, or until it happens after another), how many have fallen for it, and where and by whom its cause was.
 * Per thing on the ground: which kind plus one, ticks it has lain there (below 0: ticks until it is back), where. Per door: whether it is shut, its wall slot, and that it is to shut as soon as nobody is in the way.
 * `mine`: the wall slots that are a room's wall (1), a door (2) or a thing in the way (3). `soon`: act and effect of what is about to happen, ticks left, and where. Boons by row and kind: how much, ticks left and how long in all.
 */
export interface Piece {
  n: Int32Array;
  did: Int32Array; clock: Int32Array; fell: Int32Array; who: Int8Array; ax: Float64Array; ay: Float64Array;
  what: Uint8Array; st: Int32Array; x: Float64Array; y: Float64Array;
  shut: Uint8Array; slot: Int32Array; wants: Uint8Array; mine: Uint8Array;
  sa: Int16Array; se: Int16Array; sl: Int32Array; sx: Float64Array; sy: Float64Array;
  by: Float64Array; left: Int32Array; whole: Int32Array;
  was: Uint8Array; px: Float64Array; py: Float64Array;
}
export const newPiece = (): Piece => ({
  n: new Int32Array(5),
  did: new Int32Array(PIECE.acts), clock: new Int32Array(PIECE.acts), fell: new Int32Array(PIECE.acts), who: new Int8Array(PIECE.acts).fill(-1), ax: new Float64Array(PIECE.acts), ay: new Float64Array(PIECE.acts),
  what: new Uint8Array(PIECE.things), st: new Int32Array(PIECE.things), x: new Float64Array(PIECE.things), y: new Float64Array(PIECE.things),
  shut: new Uint8Array(PIECE.doors), slot: new Int32Array(PIECE.doors).fill(-1), wants: new Uint8Array(PIECE.doors), mine: new Uint8Array(MAX_WALLS),
  sa: new Int16Array(PIECE.soon), se: new Int16Array(PIECE.soon), sl: new Int32Array(PIECE.soon), sx: new Float64Array(PIECE.soon), sy: new Float64Array(PIECE.soon),
  by: new Float64Array(ROWS * KINDS), left: new Int32Array(ROWS * KINDS), whole: new Int32Array(ROWS * KINDS),
  was: new Uint8Array(MAX_BODIES), px: new Float64Array(MAX_BODIES), py: new Float64Array(MAX_BODIES),
});
export const hasPiece = (f: Challenge): boolean => !!(f.rooms || f.things || f.acts);
/** Does a fight's own act win it? Then beating everybody doesn't. */
export const wonByAct = (f: Challenge): boolean => !!f.acts?.some((a) => a.does.some((e) => e.do === 'win'));

// ---- rooms ---------------------------------------------------------------------------------------------------------------

const HALF = 0.5, WIDE = 3;
const inside = (r: Hall, x: number, y: number): boolean => x > r.from[0] && x < r.to[0] && y > r.from[1] && y < r.to[1];
/** Is a point in a room, with its walls left out? */
export const inRooms = (rooms: readonly Hall[], x: number, y: number): boolean => rooms.some((r) => inside(r, x, y));
const up = (a: number, b: number): number => a - b;
const unlike = (v: number, k: number, all: readonly number[]): boolean => !k || v !== all[k - 1];

/** The walls of some rooms, with the doors left open in them, and the line across each door (none where it is in no wall). */
export function layRooms(rooms: readonly Hall[], doors: readonly Door[]): { walls: Line[]; doors: (Line | undefined)[] } {
  const walls: Line[] = [], across: (Line | undefined)[] = doors.map(() => undefined);
  for (const flat of [true, false]) {
    const u = flat ? 0 : 1, v = 1 - u; // (along the wall, and across it)
    for (const c of rooms.flatMap((r) => [r.from[v], r.to[v]]).sort(up).filter(unlike)) {
      const on = rooms.filter((r) => r.from[v] === c || r.to[v] === c), cuts = rooms.flatMap((r) => [r.from[u], r.to[u]]).sort(up).filter(unlike), runs: [number, number][] = [];
      for (let k = 0; k + 1 < cuts.length; k++) {
        const a = cuts[k], b = cuts[k + 1], m = (a + b) / 2;
        if (!on.some((r) => m > r.from[u] && m < r.to[u]) || inRooms(rooms, flat ? m : c, flat ? c : m)) continue;
        if (runs.length && runs[runs.length - 1][1] === a) runs[runs.length - 1][1] = b; else runs.push([a, b]);
      }
      for (const [a, b] of runs) {
        let at = a;
        const line = (p: number, q: number): Line => (flat ? [p, c, q, c] : [c, p, c, q]);
        const here = doors.flatMap((d, k) => (!across[k] && Math.abs(d.at[v] - c) < HALF && d.at[u] - (d.wide ?? WIDE) / 2 >= a - 1e-6 && d.at[u] + (d.wide ?? WIDE) / 2 <= b + 1e-6 ? [k] : [])).sort((j, k) => doors[j].at[u] - doors[k].at[u]);
        for (const k of here) {
          const wide = doors[k].wide ?? WIDE, p = doors[k].at[u] - wide / 2, q = p + wide;
          across[k] = line(p, q);
          if (p - at > 0.05) walls.push(line(at, p));
          at = Math.max(at, q);
        }
        if (b - at > 0.05) walls.push(line(at, b));
      }
    }
  }
  return { walls, doors: across };
}
/** The four sides of a thing that stands in the way. */
export const sides = ([x, y]: Spot, wide: number): Line[] => { const r = wide / 2; return [[x - r, y - r, x + r, y - r], [x + r, y - r, x + r, y + r], [x + r, y + r, x - r, y + r], [x - r, y + r, x - r, y - r]]; };
/** What of a fight's set piece stands in the way from the beginning, in lines: rooms, and things that are solid. Shut doors not. */
export const pieceWalls = (f: Challenge): Line[] => [...(f.rooms ? layRooms(f.rooms, f.doors ?? []).walls : []), ...(f.things ?? []).flatMap((t) => (t.solid ? (t.at ?? []).flatMap((p) => sides(p, t.solid!)) : []))];

/** Is wall slot k a room's own wall or a shut door of it, whole however short it is (indoors.ts)? */
export const roomWall = (w: World, k: number): boolean => !!w.piece && (w.piece.mine[k] === 1 || w.piece.mine[k] === 2 || barred(w, k));
/** Is wall slot k drawn with the set piece? */
export const pieceWall = (w: World, k: number): boolean => !!w.piece && w.walls.owner[k] === TERRAIN && (w.piece.mine[k] > 0 || barred(w, k));
const barred = (w: World, k: number): boolean => !!w.post && w.post.is.some((is, d) => is === DOOR.shut && w.post!.slot[d] === k);

function raise(w: World, [x1, y1, x2, y2]: Line, kind: number): number {
  const wl = w.walls;
  let k = MAX_WALLS - 1;
  while (k >= 0 && (wl.type[k] || wl.charge[k] > 0)) k--;
  if (k < 0) return -1;
  wl.type[k] = WALL.rock; wl.owner[k] = TERRAIN; wl.born[k] = w.clock[0]; wl.hp[k] = wl.maxHp[k] = 1; wl.charge[k] = 0;
  wl.x1[k] = x1; wl.y1[k] = y1; wl.x2[k] = x2; wl.y2[k] = y2; wl.els.fill(0, k * N_EL, (k + 1) * N_EL);
  w.piece!.mine[k] = kind;
  return k;
}
/** Doors a wizard can bar come first at the post (post.ts): which of them door k is, or -1. */
const barOf = (f: Challenge, k: number): number => (f.doors![k].bar ? f.doors!.slice(0, k).filter((d) => d.bar).length : -1);

/** Sets it out, once the fight's own rocks stand. */
export function beginPiece(w: World, f: Challenge, px: number, py: number): void {
  const p = w.piece!, move = ([a, b, c, d]: Line): Line => [px + a, py + b, px + c, py + d];
  if (f.rooms) {
    const laid = layRooms(f.rooms, f.doors ?? []);
    for (const l of laid.walls) raise(w, move(l), 1);
    const bars: PostDoor[] = (f.doors ?? []).flatMap((d, k): PostDoor[] => (d.bar && laid.doors[k] ? [[...laid.doors[k]!, d.bar[0], d.bar[1]]] : []));
    if (bars.length) beginPost(w, bars.slice(0, POST_DOORS), [0, 0], PIECE.longest * 100, px, py);
    f.doors?.forEach((d, k) => { if (d.shut) p.wants[k] = 1; });
    tickDoors(w, f, px, py);
  }
  f.things?.forEach((t, k) => { for (const [x, y] of t.at ?? []) { lay(w, f, k, px + x, py + y); if (t.solid) for (const l of sides([x, y], t.solid)) raise(w, move(l), 3); } });
}

/** Doors that are to shut do so once nobody stands in them. */
function tickDoors(w: World, f: Challenge, px: number, py: number): void {
  const p = w.piece!, b = w.bodies;
  let laid: (Line | undefined)[] | undefined;
  for (let k = 0; k < (f.doors?.length ?? 0); k++) {
    if (!p.wants[k]) continue;
    const bar = barOf(f, k);
    if (bar >= 0) { if (w.post!.is[bar] !== DOOR.open || setDoor(w, bar, true)) p.wants[k] = 0; continue; }
    const l = (laid ??= layRooms(f.rooms!, f.doors!).doors)[k];
    if (!l || p.shut[k]) { p.wants[k] = 0; continue; }
    const [x1, y1, x2, y2] = [px + l[0], py + l[1], px + l[2], py + l[3]];
    let free = true;
    for (let i = 0; i < MAX_BODIES; i++) if (b.kind[i] !== KIND.none && alive(w, i) && segLen(b.x[i], b.y[i], x1, y1, x2, y2) < b.r[i] + 0.35) free = false;
    if (!free) continue;
    const s = raise(w, [x1, y1, x2, y2], 2);
    if (s < 0) continue;
    p.slot[k] = s; p.shut[k] = 1; p.wants[k] = 0;
  }
}
function turn(w: World, f: Challenge, id: string, shut: boolean): void {
  const p = w.piece!, k = f.doors!.findIndex((d) => d.id === id), bar = barOf(f, k);
  p.wants[k] = shut ? 1 : 0;
  if (shut) return;
  if (bar >= 0) setDoor(w, bar, false);
  else if (p.shut[k]) { p.shut[k] = 0; w.walls.type[p.slot[k]] = WALL.none; p.mine[p.slot[k]] = 0; }
}
/** For whoever draws it: is door k of the fight shut, and how much of it is left (0: broken)? */
export function pieceDoor(w: World, f: Challenge, k: number): { shut: boolean; whole: number; bar: number } {
  const d = barOf(f, k), q = w.post;
  return d >= 0 && q ? { shut: q.is[d] === DOOR.shut, whole: q.is[d] === DOOR.broken ? 0 : q.hp[d], bar: d } : { shut: !!w.piece!.shut[k], whole: 1, bar: -1 };
}

// ---- things --------------------------------------------------------------------------------------------------------------

function lay(w: World, f: Challenge, kind: number, x: number, y: number): void {
  const p = w.piece!;
  let k = p.what.indexOf(0);
  // (with no room left the oldest of its own kind gives way, else the oldest of a kind that lies there many times over: the only bell or crown may be what wins it)
  const oldest = (fits: (kind: number) => boolean): number => { let j = -1; for (let q = 0; q < PIECE.things; q++) if (!f.things![p.what[q] - 1].at && fits(p.what[q] - 1) && (j < 0 || p.st[q] > p.st[j])) j = q; return j; };
  if (k < 0) k = oldest((q) => q === kind);
  if (k < 0) k = oldest((q) => p.what.filter((v) => v === q + 1).length > 1);
  if (k < 0) return;
  p.what[k] = kind + 1; p.st[k] = 0; p.x[k] = x; p.y[k] = y;
}
const standing = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
/** The first wizard by spot k of the things whom it is for, or -1. */
function beside(w: World, k: number, near: number, fits: (s: number) => boolean = () => true): number {
  const p = w.piece!, b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s) && len(b.x[s] - p.x[k], b.y[s] - p.y[k]) <= near && fits(s)) return s;
  return -1;
}
/** Would taking it only waste it: does it heal the taker alone, who has all their health, and is nothing waiting for it? */
const wasted = (w: World, f: Challenge, acts: readonly Act[], s: number): boolean => w.bodies.hp[s] >= w.bodies.maxHp[s] - 0.5 && acts.some((a) => a.does.some((e) => e.do === 'heal')) && acts.every((a) => !f.acts!.some((q) => a.id && 'after' in q.when && q.when.after === a.id) && a.does.every((e) => e.do === 'say' || (e.do === 'heal' && (e.to ?? 'taker') === 'taker')));

// ---- what is done --------------------------------------------------------------------------------------------------------

/** Brings these, at the fight's own places, up out of the ground. */
type Send = (who: readonly Foes[]) => void;

/** How often an act can happen. */
export const timesOf = (a: Act): number => a.times ?? (('at' in a.when && a.when.every === undefined) || 'left' in a.when || 'hurt' in a.when ? 1 : Infinity);
const spent = (w: World, a: Act, k: number): boolean => w.piece!.did[k] >= timesOf(a);

/** The rows `to` stands for: the seats, and the enemies'. */
function rows(w: World, to: 'taker' | 'wizards' | 'foes' | 'all', by: number): number[] {
  const all = Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => standing(w, s));
  return to === 'foes' ? [FOES] : to === 'all' ? [...all, FOES] : to === 'taker' && by >= 0 ? all.filter((s) => s === by) : all;
}
const foe = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
function heal(w: World, i: number, health: number, told: boolean): void {
  const b = w.bodies, h = Math.min(health, b.maxHp[i] - b.hp[i]);
  if (h <= 0) return;
  b.hp[i] += h;
  if (i < MAX_SEATS) w.tally?.heal(w, i, i, h, null);
  if (told) w.events.push({ tick: w.clock[0], kind: 'heal', who: i, src: -1, x: b.x[i], y: b.y[i], amount: h, look: EL.life });
}

/** Act k happens at (x, y), by seat `by` (-1: nobody). */
function happen(w: World, f: Challenge, k: number, by: number, x: number, y: number, px: number, py: number): void {
  const p = w.piece!, a = f.acts![k], b = w.bodies;
  if (spent(w, a, k)) return;
  p.did[k]++;
  a.does.forEach((e, n) => {
    const at = 'at' in e && e.at ? [px + e.at[0], py + e.at[1]] : [x, y];
    switch (e.do) {
      case 'heal': for (const r of rows(w, e.to ?? 'taker', by)) if (r < FOES) heal(w, r, e.health, true); else for (let i = firstFoe(w); i < MAX_BODIES; i++) if (foe(w, i)) heal(w, i, e.health, true); break;
      case 'refill': for (const r of rows(w, e.to ?? 'taker', by)) if (r < FOES) for (let id = 1; id <= N_EL; id++) if (!e.runes || e.runes.some((q) => EL[q] === id)) { const q = r * N_EL + id - 1; w.seats.runes[q] = Math.max(w.seats.runes[q], runeMax(w, r, id)); } break;
      case 'boon': for (const r of rows(w, e.to ?? 'taker', by)) { const q = r * KINDS + BOONS.indexOf(e.kind); p.by[q] = e.by; p.left[q] = p.whole[q] = T(e.secs); } break;
      case 'put': lay(w, f, f.things!.findIndex((t) => t.id === e.thing), at[0], at[1]); break;
      case 'clear': { const kind = f.things!.findIndex((t) => t.id === e.thing) + 1; for (let q = 0; q < PIECE.things; q++) if (p.what[q] === kind) p.what[q] = 0; break; }
      case 'open': case 'shut': turn(w, f, e.door, e.do === 'shut'); break;
      case 'say': p.n[N.said] = k * 100 + n + 1; p.n[N.saidT] = T(PIECE.says); break;
      case 'win': p.n[N.won] = 1; break;
      case 'bring': case 'blast': {
        const q = p.sa.indexOf(0);
        if (q < 0) break;
        p.sa[q] = k + 1; p.se[q] = n; p.sl[q] = Math.max(1, T(e.warn ?? PIECE.warn)); p.sx[q] = at[0]; p.sy[q] = at[1];
        if (e.do === 'bring') p.n[N.pending] += e.who.length;
      }
    }
  });
  f.acts!.forEach((q, j) => { if (a.id && 'after' in q.when && q.when.after === a.id && !p.clock[j]) { p.clock[j] = Math.max(1, T(q.when.secs)); p.who[j] = by; p.ax[j] = x; p.ay[j] = y; } });
  if (by >= 0 && ('take' in a.when || 'stand' in a.when)) w.events.push({ tick: w.clock[0], kind: 'burst', who: by, x: b.x[by], y: b.y[by], amount: 0.8, look: EL.life });
}

/** Where those an effect brings come up, in the fight's own places. `here`: on this side of every wall, and where something stands, at (x, y) itself. */
function comers(w: World, e: Extract<Effect, { do: 'bring' }>, x: number, y: number, px: number, py: number): Foes[] {
  return e.here ? e.who.map(([who, dx, dy, el]): Foes => {
    const k = indoorsClip(w, px + x, py + y, px + x + dx, py + y + dy), at: Spot = [x + dx * k, y + dy * k];
    return wallAt(w, px + at[0], py + at[1], 0.6, -1, true) >= 0 ? [who, x, y, el] : [who, at[0], at[1], el];
  }) : [...e.who];
}
/** Does act k, or one that follows it, bring anybody? */
const brings = (acts: readonly Act[], k: number, deep = 0): boolean => acts[k].does.some((e) => e.do === 'bring') || (deep < acts.length && !!acts[k].id && acts.some((q, j) => 'after' in q.when && q.when.after === acts[k].id && brings(acts, j, deep + 1)));

/**
 * Once a tick, before who is left is counted. `on`: ticks since the fight began, 0 before that. `came`: have all its groups? `still`: how many stand. True: an act has won it.
 */
export function tickPiece(w: World, f: Challenge, on: boolean, px: number, py: number, came: boolean, still: () => number, send: Send): boolean {
  const p = w.piece!, b = w.bodies, acts = f.acts ?? [];
  const go = (k: number, by: number, x: number, y: number): void => happen(w, f, k, by, x, y, px, py);
  // who has fallen
  for (let i = firstFoe(w); i < MAX_BODIES; i++) {
    const here = b.kind[i] === KIND.enemy && b.hp[i] > 0, arch = p.was[i];
    if (arch && !here) acts.forEach((a, k) => {
      if (!('falls' in a.when) || (a.when.falls === 'any' ? standsBy(arch) : FOE_ARCH[a.when.falls] !== arch || (arch === ARCH.rival && RIVAL_TIER[a.when.falls] !== w.rivals?.tier[i]))) return;
      if (++p.fell[k] % (a.when.nth ?? 1) === 0) go(k, -1, p.px[i], p.py[i]);
    });
    p.was[i] = here ? b.arch[i] : 0; p.px[i] = b.x[i]; p.py[i] = b.y[i];
  }
  // what lies there
  for (let k = 0; k < PIECE.things; k++) {
    if (!p.what[k]) continue;
    const t: Thing = f.things![p.what[k] - 1];
    p.st[k]++;
    if (p.st[k] <= 0) { if (!p.st[k]) p.st[k] = 1; continue; }
    if (t.lies !== undefined && p.st[k] > T(t.lies)) { p.what[k] = 0; continue; }
    const mine = acts.map((a, j) => ('take' in a.when && a.when.take === t.id && !spent(w, a, j) ? j : -1)).filter((j) => j >= 0);
    if (!mine.length) continue;
    const s = beside(w, k, t.near ?? PIECE.near, (q) => !wasted(w, f, mine.map((j) => acts[j]), q));
    if (s < 0) continue;
    if (t.again === undefined) p.what[k] = 0; else p.st[k] = -T(t.again);
    for (const j of mine) go(j, s, p.x[k], p.y[k]);
  }
  // by standing there, by time, and after another
  if (on) p.n[N.on]++;
  let low = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s) && (low < 0 || b.hp[s] / b.maxHp[s] < b.hp[low] / b.maxHp[low])) low = s;
  const mid = (f.start ?? [0, 0]) as Spot;
  acts.forEach((a, k) => {
    const q = a.when;
    if (spent(w, a, k)) return;
    if ('stand' in q) {
      const kind = f.things!.findIndex((t) => t.id === q.stand), near = f.things![kind].near ?? PIECE.near;
      let at = -1, s = -1;
      for (let j = 0; j < PIECE.things && s < 0; j++) if (p.what[j] === kind + 1 && p.st[j] > 0) { s = beside(w, j, near); at = j; }
      if (s < 0) { if (p.clock[k] < 0) p.clock[k] = 0; return; }
      if (p.clock[k] >= 0 && ++p.clock[k] >= Math.max(1, T(q.secs))) { p.clock[k] = -1; if (f.things![kind].solid) go(k, s, b.x[s], b.y[s]); else go(k, s, p.x[at], p.y[at]); } // (inside a solid one nothing can come up or burst)
    } else if ('after' in q) { if (p.clock[k] > 0 && !--p.clock[k]) go(k, p.who[k], p.ax[k], p.ay[k]); }
    else if ('hurt' in q) { const now = low >= 0 && b.hp[low] < b.maxHp[low] * q.hurt, was = p.clock[k]; p.clock[k] = now ? 1 : 0; if (now && !was) go(k, low, b.x[low], b.y[low]); }
    else if ('at' in q) { const t = p.n[N.on] - Math.max(1, T(q.at)); if (on && t >= 0 && (q.every === undefined ? !t : t % T(q.every) === 0)) go(k, -1, px + mid[0], py + mid[1]); }
  });
  // (one at a time: whoever the first brings counts before the next is asked)
  if (on && came) for (let k = 0; k < acts.length; k++) {
    const q = acts[k].when;
    if (!('left' in q)) continue;
    const now = still() + piecePending(w, f) <= q.left, was = p.clock[k];
    p.clock[k] = now ? 1 : 0;
    if (now && !was && !spent(w, acts[k], k)) { go(k, -1, px + mid[0], py + mid[1]); break; }
  }
  for (let q = 0; q < PIECE.soon; q++) {
    if (!p.sa[q] || --p.sl[q] > 0) continue;
    const e = acts[p.sa[q] - 1].does[p.se[q]];
    p.sa[q] = 0;
    if (e.do === 'bring') { p.n[N.pending] -= e.who.length; send(comers(w, e, p.sx[q] - px, p.sy[q] - py, px, py)); }
    if (e.do === 'blast') burstFlash(w, p.sx[q], p.sy[q], e.wide, e.harm);
  }
  tickBoons(w);
  tickDoors(w, f, px, py);
  if (p.n[N.saidT] > 0) p.n[N.saidT]--;
  if (!p.n[N.won]) return false;
  for (let i = firstFoe(w); i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy) b.hp[i] = 0;
  return true;
}
/** How many are on their way up out of the ground, with one for each act that waits on another and brings more. */
export const piecePending = (w: World, f: Challenge): number => (w.piece ? w.piece.n[N.pending] + (f.acts ?? []).filter((a, k) => 'after' in a.when && w.piece!.clock[k] > 0 && !spent(w, a, k) && brings(f.acts!, k)).length : 0);

// ---- boons ---------------------------------------------------------------------------------------------------------------

const MEND = BOONS.indexOf('mend');
function tickBoons(w: World): void {
  const p = w.piece!, b = w.bodies;
  for (let r = 0; r < ROWS; r++) {
    const d = p.left[r * KINDS + MEND] > 0 ? p.by[r * KINDS + MEND] / T(1) : 0;
    if (d) for (let i = r < FOES ? r : MAX_SEATS; i < (r < FOES ? r + 1 : MAX_BODIES); i++) {
      if (r < FOES ? !standing(w, i) : !foe(w, i)) continue;
      if (d > 0) { heal(w, i, d, false); continue; }
      w.tally?.harm(w, i, -1, -d, 0, null);
      b.hp[i] += d; b.lastEl[i] = 0;
    }
    for (let q = 0; q < KINDS; q++) if (p.left[r * KINDS + q] > 0) p.left[r * KINDS + q]--;
  }
}
/** What boon `kind` is for body i: a factor, 1 without one. */
export function boon(w: World, i: number, kind: Exclude<Boon, 'mend'>): number {
  const p = w.piece;
  if (!p || i < 0 || (i >= MAX_SEATS && w.bodies.kind[i] !== KIND.enemy)) return 1;
  const q = Math.min(i, FOES) * KINDS + BOONS.indexOf(kind);
  return p.left[q] > 0 ? p.by[q] : 1;
}
/** The share of a hit by body src that reaches body t. */
export const pieceShare = (w: World, t: number, src: number): number => boon(w, t, 'taken') * (src >= 0 && t !== src && (src < MAX_SEATS) !== (t < MAX_SEATS) ? boon(w, src, 'harm') : 1);

// ---- for whoever shows it, or plays by script --------------------------------------------------------------------------------

/** The boons of seat s, or of the enemies (MAX_SEATS): what, how much, s left, and the share of its time that is. */
export function boonsOf(w: World, row: number): { kind: Boon; by: number; secs: number; share: number }[] {
  const p = w.piece;
  return p ? BOONS.flatMap((kind, q) => { const k = row * KINDS + q; return p.left[k] > 0 ? [{ kind, by: p.by[k], secs: p.left[k] / T(1), share: p.left[k] / p.whole[k] }] : []; }) : [];
}
/** What is about to happen on the ground: where, how wide, and how far along, 0 to 1. */
export function soonOf(w: World, f: Challenge, px: number, py: number): { kind: 'bring' | 'blast'; x: number; y: number; r: number; k: number }[] {
  const p = w.piece!;
  return Array.from(p.sa).flatMap((a, q): { kind: 'bring' | 'blast'; x: number; y: number; r: number; k: number }[] => {
    if (!a) return [];
    const e = f.acts![a - 1].does[p.se[q]];
    if (e.do !== 'bring' && e.do !== 'blast') return [];
    const k = 1 - p.sl[q] / Math.max(1, T(e.warn ?? PIECE.warn));
    return e.do === 'blast' ? [{ kind: e.do, x: p.sx[q], y: p.sy[q], r: e.wide, k }] : comers(w, e, p.sx[q] - px, p.sy[q] - py, px, py).map(([, x, y]) => ({ kind: e.do, x: px + x, y: py + y, r: 0.9, k }));
  });
}
/** How far somebody has got with standing by things of this kind, 0 to 1, or -1 where that does nothing (any more). */
export function stoodBy(w: World, f: Challenge, kind: number): number {
  const k = (f.acts ?? []).findIndex((a, j) => 'stand' in a.when && a.when.stand === f.things![kind].id && !spent(w, a, j));
  if (k < 0) return -1;
  const q = f.acts![k].when as { secs: number };
  return w.piece!.clock[k] < 0 ? 0 : w.piece!.clock[k] / Math.max(1, T(q.secs));
}
/** The line that is up, and which of its times this is. */
export function pieceSays(w: World, f: Challenge | undefined): { key: string; text: string } | null {
  const p = w.piece, q = p ? p.n[N.said] - 1 : -1;
  if (!p || !f || q < 0 || !p.n[N.saidT]) return null;
  const k = Math.floor(q / 100), e = f.acts![k].does[q % 100];
  return e.do === 'say' ? { key: `piece ${q} ${p.did[k]}`, text: e.text } : null;
}

/** The next spot on the way from one place of the fight to another by its open doors, in the fight's own u; the place itself where no wall of a room is between, or no door leads there. */
function byDoors(w: World, f: Challenge, ax: number, ay: number, bx: number, by: number): Spot {
  const rooms = f.rooms ?? [], doors = f.doors ?? [], laid = layRooms(rooms, doors).doors;
  // (every side of every door is a place; two are next to each other across an open door, or in one room)
  const at: Spot[] = [[ax, ay], [bx, by]];
  laid.forEach((l, k) => { if (!l || pieceDoor(w, f, k).shut) return; const flat = l[1] === l[3], x = (l[0] + l[2]) / 2, y = (l[1] + l[3]) / 2; for (const d of [-1.2, 1.2]) at.push(flat ? [x, y + d] : [x + d, y]); });
  const home = ([x, y]: Spot): number[] => { const q = rooms.flatMap((r, n) => (inside(r, x, y) ? [n] : [])); return q.length ? q : [-1]; }, homes = at.map(home);
  // (rooms that lie over each other are one)
  const one = rooms.map((_, n) => n);
  const root = (n: number): number => { while (n >= 0 && one[n] !== n) n = one[n]; return n; };
  rooms.forEach((a, n) => rooms.forEach((b, m) => { if (m > n && a.from[0] < b.to[0] && b.from[0] < a.to[0] && a.from[1] < b.to[1] && b.from[1] < a.to[1]) one[root(m)] = root(n); }));
  const next = (j: number, k: number): boolean => homes[j].some((p) => homes[k].some((q) => root(p) === root(q))) || (j > 1 && k > 1 && j >> 1 === k >> 1);
  // from the end back to the start, nearest first
  const far = at.map((_, k) => (k === 1 ? 0 : Infinity)), to = at.map(() => 1), done = at.map(() => false);
  for (;;) {
    let k = -1;
    for (let j = 0; j < at.length; j++) if (!done[j] && far[j] < Infinity && (k < 0 || far[j] < far[k])) k = j;
    if (k < 0 || !k) break;
    done[k] = true;
    for (let j = 0; j < at.length; j++) { const d = far[k] + len(at[j][0] - at[k][0], at[j][1] - at[k][1]); if (!done[j] && next(j, k) && d < far[j]) { far[j] = d; to[j] = k; } }
  }
  const k = to[0], q = k > 1 ? k ^ 1 : k;
  // (before the door's middle already: on through it)
  return k > 1 && to[k] === q && (at[k][1] === at[q][1] ? Math.abs(ay - at[k][1]) : Math.abs(ax - at[k][0])) < 0.6 ? at[q] : at[k];
}

/** Where a script that can't read had better go: what wins the fight or opens the way, something good to take within `far` u, or in rooms to whoever is left. */
export function pieceWants(w: World, f: Challenge, s: number, far = 14): { x: number; y: number; near: number } | null {
  const p = w.piece!, b = w.bodies, hurt = b.hp[s] / b.maxHp[s], [px, py] = PLACES[f.place];
  const open = (x: number, y: number): boolean => { if (!f.rooms) return true; const q = byDoors(w, f, b.x[s] - px, b.y[s] - py, x - px, y - py); return q[0] !== x - px || q[1] !== y - py || !roomsApart(f, b.x[s] - px, b.y[s] - py, x - px, y - py); };
  const go = (x: number, y: number, near: number): { x: number; y: number; near: number } => { if (!f.rooms) return { x, y, near }; const q = byDoors(w, f, b.x[s] - px, b.y[s] - py, x - px, y - py); return q[0] === x - px && q[1] === y - py ? { x, y, near } : { x: px + q[0], y: py + q[1], near: 0.4 }; };
  let best = -1, least = Infinity;
  for (let k = 0; k < PIECE.things; k++) {
    if (!p.what[k] || p.st[k] <= 0) continue;
    const t = f.things![p.what[k] - 1], acts = (f.acts ?? []).filter((a, j) => (('take' in a.when && a.when.take === t.id) || ('stand' in a.when && a.when.stand === t.id)) && !spent(w, a, j));
    if (!acts.length) continue;
    const does = acts.flatMap((a) => a.does), d = len(p.x[k] - b.x[s], p.y[k] - b.y[s]), goal = does.some((e) => e.do === 'win' || e.do === 'open') || acts.some((a) => 'stand' in a.when && a.id);
    if ((!goal && (d > far || (does.every((e) => e.do === 'heal') && hurt > 0.7))) || !open(p.x[k], p.y[k])) continue;
    const q = goal ? d + 50 : d; // (something good near by first)
    if (q < least) { least = q; best = k; }
  }
  if (best >= 0) return go(p.x[best], p.y[best], (f.things![p.what[best] - 1].near ?? PIECE.near) * 0.7);
  if (!f.rooms) return null;
  for (let i = firstFoe(w); i < MAX_BODIES; i++) { const d = len(b.x[i] - b.x[s], b.y[i] - b.y[s]); if (foe(w, i) && d < least) { least = d; best = i; } }
  return best < 0 || !roomsApart(f, b.x[s] - px, b.y[s] - py, b.x[best] - px, b.y[best] - py) ? null : go(b.x[best], b.y[best], 7);
}
/** Are two places in no room together? */
const roomsApart = (f: Challenge, ax: number, ay: number, bx: number, by: number): boolean => !f.rooms!.some((r) => inside(r, ax, ay) && inside(r, bx, by));
