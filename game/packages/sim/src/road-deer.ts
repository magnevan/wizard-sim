/**
 * The deer beside the roads of the lamps' land (lamps.ts), a few together at some places between the stops. By day they stand and watch
 * whoever goes by, and don't run. After dark they are smoke like the herd at the old stones (stag.ts), and charge whoever comes near,
 * one after another: a run marked by their stance, on a straight line, that you step out of. Nothing hurts them. After a few runs they
 * are off into the dark until everybody has gone. Once the story is over they run from people, as deer do.
 *
 * Where they stand is found from the land's own road markers as a game begins, and kept in the pool with everything else of them.
 * why: design/2026-12-29-the-lamps
 */
import { ARCH } from './archetypes';
import { BODY, T } from './config';
import { isDark } from './day';
import { marker, taleEnded } from './folk';
import { angleDiff, len } from './geom';
import { clearWay } from './nav';
import { NIGHT_PHASE, campAhead, nightFire, nightPhase } from './night-camp';
import { spawnEnemy } from './spawn';
import { runsOver } from './stag';
import { STOPS } from './trip-stops';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { workAdd } from './work';
import { alive, KIND, MAX_SEATS, TEAM, type World } from './world';
import { clipRay } from './walls';

export const DEER = {
  /** The most places, how many stand at each, u between two places and from any stop, and u off the middle of the road that they stand. */
  places: 6, each: 3, apart: 90, clear: 46, off: 7.5,
  /** u from their place that somebody has to be for anything of it to move, and for them to look up. */
  near: 44, looks: 15,
  /** After dark: u from one of them at which the first goes; s from one to the next; how many runs there are at a time, for each wizard; u from their place past which they leave off. */
  minds: 11, every: 2.1, runs: 4, more: 2, leaves: 24,
  /** s it stands head high before a run, the share of that it still turns, and u/s that it steps back meanwhile; u/s that it runs, and u past who it means; what it does, and u/s aside. */
  starts: 1.15, tracks: 0.7, backs: 2, speed: 15, past: 6.5, hurts: 11, throws: 8,
  /** u from a wizard at which they flee once they are deer again; u/s that they run off at, and u from everybody at which they are gone. */
  shy: 9, flees: 10.5, gone: 38,
  /** u from a camp's fire that they come no nearer to. */
  fire: 26,
} as const;
export const DEER_COUNT = DEER.places * DEER.each;
/** What one of them is at. `away`: nothing is to be seen of it. */
export const ROAD_DEER = { stands: 0, starts: 1, charges: 2, flees: 3, away: 4 } as const;

/** Per place: how many runs are left of this time, ticks to the next, whose turn it is; then per deer what it does, ticks of that, the seat it means + 1, and the seats it has hit. */
const G = { runs: 0, next: 1, turn: 2, size: 3 } as const, D = { does: 0, t: 1, at: 2, hit: 3, size: 4 } as const;
/** Per deer: where it belongs, where it is, the way it looks (turns), and where its run ends. */
const P = { homeX: 0, homeY: 1, x: 2, y: 3, face: 4, toX: 5, toY: 6, size: 7 } as const;
export interface RoadDeer { state: Int32Array; at: Float64Array }
const G0 = 2, D0 = G0 + DEER.places * G.size;
/** state: how many places there are, and the body their blows come from + 1; then the places, then the deer. */
export const newRoadDeer = (): RoadDeer => ({ state: new Int32Array(D0 + DEER_COUNT * D.size), at: new Float64Array(DEER_COUNT * P.size) });

const of = (w: World, n: number, s: number): number => w.deer!.state[D0 + n * D.size + s];
const at = (w: World, n: number, s: number): number => w.deer!.at[n * P.size + s];
const setD = (w: World, n: number, s: number, v: number): void => { w.deer!.state[D0 + n * D.size + s] = v; };
const setP = (w: World, n: number, s: number, v: number): void => { w.deer!.at[n * P.size + s] = v; };
const does = (w: World, n: number, what: number): void => { setD(w, n, D.does, what); setD(w, n, D.t, 0); setD(w, n, D.hit, 0); };
const goHome = (w: World, n: number): void => { setP(w, n, P.x, at(w, n, P.homeX)); setP(w, n, P.y, at(w, n, P.homeY)); does(w, n, ROAD_DEER.stands); };

/** Finds their places, along the roads and well away from whatever else waits there. */
export function settleDeer(w: World): void {
  const stops = [...STOPS.map((s) => s.at), 'signe', ...Array.from({ length: 12 }, (_, n) => `bo-way-${n}`)].map((id) => marker(w, id)).filter((m) => !!m), st = w.deer!.state, all: { x: number; y: number; ux: number; uy: number; side: number }[] = [], got: typeof all = [];
  for (let r = 0; marker(w, `road-${r}-0`); r++) for (let n = 1, m = marker(w, `road-${r}-1`), last = marker(w, `road-${r}-0`)!; m; last = m, m = marker(w, `road-${r}-${++n}`)) {
    if (stops.some((q) => len(q!.x - m!.x, q!.y - m!.y) < DEER.clear)) continue;
    const d = len(m.x - last.x, m.y - last.y) || 1, ux = (m.x - last.x) / d, uy = (m.y - last.y) / d;
    // (up the picture first: there the panels hide nothing of them)
    const side = [1, -1].sort((p, q) => p * ux - q * ux).find((e) => [0, 1, 2].every((k) => { const [x, y] = spot(m!, ux, uy, e, k); return clearWay(w, m!.x, m!.y, x, y); }));
    if (side !== undefined) all.push({ x: m.x, y: m.y, ux, uy, side });
  }
  // the first near where the party comes from, and then each time the one furthest from those there are
  const from = marker(w, 'signe') ?? { x: 0, y: 0 };
  while (got.length < DEER.places) {
    let best: (typeof all)[number] | undefined, most = got.length ? DEER.apart : -Infinity;
    for (const m of all) { const e = got.length ? got.reduce((d, q) => Math.min(d, len(q.x - m.x, q.y - m.y)), Infinity) : -len(m.x - from.x, m.y - from.y); if (e > most) { most = e; best = m; } }
    if (!best) break;
    for (let k = 0; k < DEER.each; k++) {
      const i = got.length * DEER.each + k, [x, y] = spot(best, best.ux, best.uy, best.side, k);
      setP(w, i, P.homeX, x); setP(w, i, P.homeY, y); setP(w, i, P.face, (atan2Turns(best.uy, best.ux) + (k & 1 ? 0.5 : 0) + 1) % 1); goHome(w, i);
    }
    got.push(best);
  }
  st[0] = got.length;
}
const spot = (m: { x: number; y: number }, ux: number, uy: number, side: number, k: number): [number, number] => { const along = (k - 1) * 3.7, off = side * (DEER.off + (k === 1 ? 2 : 0)); return [m.x + ux * along - uy * off, m.y + uy * along + ux * off]; };

const standing = (w: World, s: number): boolean => !!w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && alive(w, s) && !w.bodies.downed[s];
/** The nearest wizard to a point: seat, or -1, and u to them; `up`: only those on their feet. */
function closest(w: World, x: number, y: number, up = false): [number, number] {
  let s = -1, d = Infinity;
  for (let q = 0; q < MAX_SEATS; q++) if (up ? standing(w, q) : w.seats.active[q]) { const e = len(w.bodies.x[q] - x, w.bodies.y[q] - y); if (e < d) { d = e; s = q; } }
  return [s, d];
}
function turns(w: World, n: number, x: number, y: number, by = 0.02): void {
  const turn = angleDiff(atan2Turns(y - at(w, n, P.y), x - at(w, n, P.x)), at(w, n, P.face));
  setP(w, n, P.face, (at(w, n, P.face) + Math.max(-by, Math.min(by, turn)) + 1) % 1);
}

/** The middle of each of their places. */
export const deerPlaces = (w: World): { x: number; y: number }[] => Array.from({ length: w.deer?.state[0] ?? 0 }, (_, g) => ({ x: at(w, g * DEER.each + 1, P.homeX), y: at(w, g * DEER.each + 1, P.homeY) }));

/** Has something of them to be drawn, and where: for the deer near somebody. `smoke`: they are what comes out after dark. */
export interface RoadDeerNow { n: number; x: number; y: number; face: number; does: number; t: number; watched: boolean; smoke: boolean }
export function roadDeerNow(w: World): RoadDeerNow[] {
  const out: RoadDeerNow[] = [], smoke = isDark(w) && !taleEnded(w);
  for (let n = 0; w.deer && n < w.deer.state[0] * DEER.each; n++) if (of(w, n, D.does) !== ROAD_DEER.away) {
    const x = at(w, n, P.x), y = at(w, n, P.y), d = closest(w, x, y)[1];
    if (d < DEER.near + 10) out.push({ n, x, y, face: at(w, n, P.face), does: of(w, n, D.does), t: of(w, n, D.t), watched: d < DEER.looks, smoke });
  }
  return out;
}

/** Whoever their blows come from: a body that takes no part (as stag.ts has one), there only while they charge. */
function source(w: World, on: boolean): number {
  const st = w.deer!.state, b = w.bodies; let i = st[1] - 1;
  const there = i >= 0 && b.kind[i] === KIND.ally && b.arch[i] === ARCH.herd;
  if (!on) { if (there) b.kind[i] = KIND.none; st[1] = 0; return -1; }
  if (!there) { i = spawnEnemy(w, ARCH.herd, 0, 0); if (i >= 0) b.kind[i] = KIND.ally; st[1] = i + 1; }
  return i;
}

export function tickRoadDeer(w: World): void {
  const st = w.deer!.state, b = w.bodies, dark = isDark(w), ended = taleEnded(w);
  let blows = false;
  for (let g = 0; g < st[0]; g++) {
    const first = g * DEER.each, x = at(w, first + 1, P.homeX), y = at(w, first + 1, P.homeY), [, d] = closest(w, x, y), s = G0 + g * G.size;
    if (d > DEER.near && Array.from({ length: DEER.each }, (_, k) => k).every((k) => { const q = of(w, first + k, D.does); return q === ROAD_DEER.stands || q === ROAD_DEER.away; })) { // with nobody about they are back where they belong
      for (let n = first; n < first + DEER.each; n++) if (of(w, n, D.does) === ROAD_DEER.away || closest(w, at(w, n, P.x), at(w, n, P.y))[1] > DEER.gone) goHome(w, n);
      st[s + G.runs] = 0; st[s + G.next] = 0;
      continue;
    }
    workAdd('road-deer', DEER.each);
    const fire = nightFire(w) ?? (nightPhase(w) === NIGHT_PHASE.made ? campAhead(w) : undefined), [, up] = closest(w, x, y, true), wild = dark && !ended && !(fire && len(fire.x - x, fire.y - y) < DEER.fire);
    if (wild && !st[s + G.next] && !st[s + G.runs] && up < DEER.minds) { let p = 0; for (let q = 0; q < MAX_SEATS; q++) if (standing(w, q)) p++; st[s + G.runs] = DEER.runs + DEER.more * (p - 1); st[s + G.next] = 1; }
    if (st[s + G.next] > 0) { // they are at it
      if (!wild || up > DEER.leaves) st[s + G.runs] = 0;
      if (st[s + G.runs] > 0 && --st[s + G.next] === 0) {
        st[s + G.next] = T(DEER.every);
        const n = first + (st[s + G.turn] % DEER.each), [seat] = closest(w, at(w, n, P.x), at(w, n, P.y), true);
        st[s + G.turn]++;
        if (seat >= 0 && of(w, n, D.does) === ROAD_DEER.stands) { st[s + G.runs]--; does(w, n, ROAD_DEER.starts); setD(w, n, D.at, seat); }
      }
      if (!st[s + G.runs]) for (let n = first; n < first + DEER.each; n++) if (of(w, n, D.does) === ROAD_DEER.stands) does(w, n, ROAD_DEER.flees);
    }
    for (let n = first; n < first + DEER.each; n++) {
      const what = of(w, n, D.does), t = of(w, n, D.t) + 1, nx = at(w, n, P.x), ny = at(w, n, P.y), [seat, e] = what === ROAD_DEER.away ? [-1, 0] : closest(w, nx, ny);
      setD(w, n, D.t, t);
      if (what === ROAD_DEER.stands) {
        if (ended && e < DEER.shy) does(w, n, ROAD_DEER.flees); else if (seat >= 0 && e < DEER.looks) turns(w, n, b.x[seat], b.y[seat], 0.008);
      } else if (what === ROAD_DEER.starts) {
        const q = of(w, n, D.at);
        if (!standing(w, q)) { does(w, n, ROAD_DEER.stands); continue; }
        if (t < T(DEER.starts * DEER.tracks)) { const dx = b.x[q] - nx, dy = b.y[q] - ny, l = len(dx, dy) || 1; turns(w, n, b.x[q], b.y[q], 0.03); setP(w, n, P.toX, b.x[q] + (dx / l) * DEER.past); setP(w, n, P.toY, b.y[q] + (dy / l) * DEER.past); const back = DEER.backs / 60, ox = nx - (dx / l) * back, oy = ny - (dy / l) * back; if (clearWay(w, nx, ny, ox, oy)) { setP(w, n, P.x, ox); setP(w, n, P.y, oy); } }
        if (t >= T(DEER.starts)) { does(w, n, ROAD_DEER.charges); setP(w, n, P.face, atan2Turns(at(w, n, P.toY) - ny, at(w, n, P.toX) - nx)); }
      } else if (what === ROAD_DEER.charges) {
        const dx = at(w, n, P.toX) - nx, dy = at(w, n, P.toY) - ny, l = len(dx, dy), step = (DEER.speed * BODY.pace) / 60, ux = dx / (l || 1), uy = dy / (l || 1);
        // (only smoke: what is hard ends its run)
        if (l <= step || clipRay(w, nx, ny, ux, uy, 2 + step, TEAM.enemies, true)[1] >= 0) { does(w, n, ROAD_DEER.stands); continue; }
        blows = true;
        setP(w, n, P.x, nx + ux * step); setP(w, n, P.y, ny + uy * step);
        setD(w, n, D.hit, runsOver(w, source(w, true), nx, ny, ux, uy, step, of(w, n, D.hit), DEER.hurts, DEER.throws));
      } else if (what === ROAD_DEER.flees) {
        if (seat < 0 || e > DEER.gone) { does(w, n, ROAD_DEER.away); continue; }
        if (t === 1) setP(w, n, P.toX, atan2Turns(ny - b.y[seat], nx - b.x[seat]) + ((n % 3) - 1) * 0.04); // (the way it runs, in turns)
        const a = at(w, n, P.toX); turns(w, n, nx + cosTurns(a), ny + sinTurns(a), 0.03);
        setP(w, n, P.x, nx + cosTurns(at(w, n, P.face)) * DEER.flees * BODY.pace / 60); setP(w, n, P.y, ny + sinTurns(at(w, n, P.face)) * DEER.flees * BODY.pace / 60);
      }
    }
  }
  if (!blows && st[1]) source(w, false);
}
