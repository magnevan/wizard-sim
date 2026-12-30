/**
 * The stone that opens an old gate (the stop `hold`, trip-stops.ts). While a wizard stands by it light fills a groove from the stone to
 * the gate and round its arch; with nobody there it runs back. Goblins come from another side each time until it is full. Then the gate
 * opens for good, nobody more comes, and the chest in the yard behind it is the party's.
 *
 * The room's own markers: `hold` the stone, `hold-door-0` and `-1` the ends of the closed doors, `hold-chest`. All of it lives in w.trip.hold.
 * why: design/2026-12-27-a-gate-you-have-to-hold
 */
import { WALL } from './compile';
import { T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { packGive } from './pack';
import { markerOf } from './room';
import { alive, EV, MAX_SEATS, MAX_WALLS, TERRAIN, type World } from './world';

export const GATE = {
  /** u from the stone that counts as standing by it, s until the light is all the way round, s nobody may be there before it runs back, and how many times as fast it does. */
  near: 4.5, secs: 30, waits: 1, back: 1.5,
  /** How much of the light is left when the whole party has fallen. */
  keeps: 0.5,
  /** u from the stone that somebody has to be for more to come. */
  calls: 30,
  /** What lies in the chest, and u from it that a wizard opens it. */
  coins: 8, provisions: 1, chest: 2.4,
} as const;
/** w.trip.hold slots: ticks of light in the groove; ticks nobody has stood by the stone; the tick the gate opened and the chest did, plus one each; the wall slot the closed doors are, plus one. */
const G = { lit: 0, off: 1, open: 2, chest: 3, doors: 4 } as const;
export const GATE_SLOTS = 5;

/** The gate as it is now, or undefined where there is none: how full the groove is (0 to 1), whether somebody stands by the stone, and the ticks its doors and its chest opened at, or -1. */
export function gateNow(w: World): { lit: number; held: boolean; opened: number; chest: number } | undefined {
  const g = w.trip?.hold;
  return g && markerOf(w.def, 'hold') ? { lit: g[G.lit] / T(GATE.secs), held: g[G.lit] > 0 && !g[G.off], opened: g[G.open] - 1, chest: g[G.chest] - 1 } : undefined;
}
export const gateOpen = (w: World): boolean => !!w.trip?.hold[G.open];

/** For a save (trip.ts): 1 the gate is open, 2 and the chest behind it. */
export const gateKept = (w: World): number => { const g = w.trip!.hold; return !g[G.open] ? 0 : g[G.chest] ? 2 : 1; };
export function gateHad(w: World, was: number): void { const g = w.trip!.hold; if (was) { g[G.lit] = T(GATE.secs); g[G.open] = 1; g[G.chest] = +(was > 1); } }

/** Does a wizard who can stand do so within `reach` u of marker `id`? */
function by(w: World, id: string, reach: number): boolean {
  const m = markerOf(w.def, id)!, b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && alive(w, s) && !b.downed[s] && len(b.x[s] - m.x, b.y[s] - m.y) < reach) return true;
  return false;
}
/** Is somebody near enough for the goblins to go on coming? */
export const gateCalls = (w: World): boolean => !gateOpen(w) && by(w, 'hold', GATE.calls);

/** The closed doors: a wall that nothing breaks. */
function shut(w: World): void {
  const g = w.trip!.hold, wl = w.walls, k = g[G.doors] - 1, p = markerOf(w.def, 'hold-door-0'), q = markerOf(w.def, 'hold-door-1');
  if (!p || !q || (k >= 0 && wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN)) return;
  for (let n = MAX_WALLS - 1; n >= 0; n--) {
    if (wl.type[n] || wl.charge[n] > 0) continue;
    wl.type[n] = WALL.rock; wl.owner[n] = TERRAIN; wl.born[n] = w.clock[0]; wl.x1[n] = p.x; wl.y1[n] = p.y; wl.x2[n] = q.x; wl.y2[n] = q.y; wl.hp[n] = wl.maxHp[n] = 1; wl.els.fill(0, n * N_EL, (n + 1) * N_EL);
    g[G.doors] = n + 1;
    return;
  }
}

/** Every tick on a road that has the gate. `on`: its fight has begun. */
export function tickGate(w: World, on: boolean): void {
  const g = w.trip!.hold;
  if (g[G.open]) {
    if (g[G.chest] || !by(w, 'hold-chest', GATE.chest)) return;
    g[G.chest] = w.clock[0] + 1;
    packGive(w, 'coin', GATE.coins); packGive(w, 'provisions', GATE.provisions);
    return;
  }
  shut(w);
  if (!on) return;
  if (by(w, 'hold', GATE.near)) { g[G.off] = 0; g[G.lit]++; } else if (++g[G.off] > T(GATE.waits)) g[G.lit] = Math.max(0, g[G.lit] - GATE.back * 2 * (g[G.off] % 2));
  if (g[G.lit] < T(GATE.secs)) return;
  const wl = w.walls, k = g[G.doors] - 1, m = markerOf(w.def, 'hold')!;
  g[G.lit] = T(GATE.secs); g[G.open] = w.clock[0] + 1; g[G.doors] = 0;
  if (k >= 0) { w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.5, look: EL.earth, ev: EV.wallExpired }); wl.type[k] = WALL.none; }
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: m.x, y: m.y, amount: 1, look: EL.arcane });
}
/** The fight starts over: some of the light is left for the next try. An open gate stays open. */
export function darkGate(w: World): void { const g = w.trip!.hold; if (g[G.open]) return; g[G.lit] = Math.floor(g[G.lit] * GATE.keeps); g[G.off] = T(GATE.waits); }
/** The whole stop is laid anew (a game master's move): shut and dark. */
export function newGate(w: World): void { w.trip!.hold.fill(0, 0, G.doors); }
