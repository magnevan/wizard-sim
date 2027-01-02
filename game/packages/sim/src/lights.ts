/**
 * Floating lights: Sigil alone on Force conjures one. It drifts from your hand to the cursor and hangs there, holds no Binding, hurts and
 * hinders nobody, and stays until you have conjured LIGHTS.each more. Any spell that passes through it, a friend's or an enemy's too, gives it
 * its colour and shoves it; it swings back to its place as if on a string. What only lights the ground is the view's (view3d/fx/floating-light.ts).
 * why: design/2027-01-02-sigil-alone-throws-a-light
 */
import { DT, MAX_MISSILES, MAX_SEATS, type World } from './world';
import { N_EL } from './elements';
import { len } from './geom';
import { workAdd } from './work';

/**
 * `each`: how many a wizard keeps. `r`: how near (u) a spell has to pass. `pull` and `drag`: the string (1/s² and 1/s), which also brings a new one
 * out to its place. `knock`: the speed (u/s) a burst or a missile gives it; `blow`: what a held spray or beam adds each second (u/s²).
 * `string`: how far out (u) nothing pushes it any more.
 * `fresh`: s without a hit after which the next one counts as new (the view flares), and how long each of two held spells has it.
 */
export const LIGHTS = { each: 3, r: 0.55, pull: 16, drag: 6, knock: 5, blow: 14, string: 2, fresh: 0.4 } as const;
/** MAX_SEATS x LIGHTS.each, written out: world.ts, which has MAX_SEATS, loads this file first. */
export const MAX_LIGHTS = 12;

/** Seat s's are slots s * LIGHTS.each and on. */
export interface Lights {
  on: Uint8Array;
  /** Where it is, where it hangs, and how fast it moves. */
  x: Float64Array; y: Float64Array; homeX: Float64Array; homeY: Float64Array; vx: Float64Array; vy: Float64Array;
  /** Tick it was conjured. */
  born: Int32Array;
  /** The runes of the spell that last touched it (N_EL a light; all 0: none has, and it is Sigil's own colour). */
  els: Uint8Array;
  /** The last tick a spell touched it, and the tick it last counted as a new hit (-1 none). */
  touched: Int32Array; struck: Int32Array;
}

export const newLights = (): Lights => {
  const f = (): Float64Array => new Float64Array(MAX_LIGHTS), i = (): Int32Array => new Int32Array(MAX_LIGHTS);
  return { on: new Uint8Array(MAX_LIGHTS), x: f(), y: f(), homeX: f(), homeY: f(), vx: f(), vy: f(), born: i(), els: new Uint8Array(MAX_LIGHTS * N_EL), touched: i().fill(-1), struck: i().fill(-1) };
};

/** Seat `src` conjures a light that goes to (x, y); with LIGHTS.each up already, its oldest goes out. */
export function conjureLight(w: World, src: number, x: number, y: number): void {
  if (src < 0 || src >= MAX_SEATS) return;
  const l = w.lights, first = src * LIGHTS.each;
  let k = first;
  for (let q = first; q < first + LIGHTS.each; q++) {
    if (!l.on[q]) { k = q; break; }
    if (l.born[q] < l.born[k]) k = q;
  }
  l.on[k] = 1; l.born[k] = w.clock[0];
  l.x[k] = w.bodies.x[src]; l.y[k] = w.bodies.y[src]; l.homeX[k] = x; l.homeY[k] = y; l.vx[k] = l.vy[k] = 0;
  l.els.fill(0, k * N_EL, (k + 1) * N_EL); l.touched[k] = l.struck[k] = -1;
}

/** Seat `s`'s lights are out. */
export function lightsOut(w: World, s: number): void { w.lights.on.fill(0, s * LIGHTS.each, (s + 1) * LIGHTS.each); }

/** Is a light up that a spell could touch? */
export function anyLight(w: World): boolean {
  const on = w.lights.on;
  for (let k = 0; k < MAX_LIGHTS; k++) if (on[k]) return true;
  return false;
}

/** The spell with runes `els` (at `at`) touches light k, and shoves it along (dx, dy), a unit vector: `held` a tick of a spray or a beam, else all at once. */
function touch(w: World, k: number, els: Uint8Array, at: number, dx: number, dy: number, held: boolean): void {
  const l = w.lights, tick = w.clock[0], by = held ? LIGHTS.blow * DT : LIGHTS.knock;
  let any = false, same = true;
  for (let e = 0; e < N_EL; e++) { const n = els[at * N_EL + e]; if (n) any = true; if (n !== l.els[k * N_EL + e]) same = false; }
  if (!any) return;
  // Two spells held on it at once take turns, or it would change with every tick.
  const long = LIGHTS.fresh / DT, turn = l.struck[k] < 0 || tick - l.struck[k] > long;
  if (same ? l.touched[k] < 0 || tick - l.touched[k] > long : turn || !held) l.struck[k] = tick;
  if (turn || !held) for (let e = 0; e < N_EL; e++) l.els[k * N_EL + e] = els[at * N_EL + e];
  l.touched[k] = tick;
  // The further out it is, the less it gives, and a blow sets its speed along the way it goes, so a missile a few ticks in passing is one blow.
  const slack = Math.max(0, 1 - len(l.x[k] - l.homeX[k], l.y[k] - l.homeY[k]) / LIGHTS.string), along = l.vx[k] * dx + l.vy[k] * dy;
  const add = held ? by * slack : Math.max(0, by * slack - Math.max(0, along));
  l.vx[k] += dx * add; l.vy[k] += dy * add;
}

/** Every light that `reaches` says the spell covers (the last argument is how big a light is) takes its colour, shoved away from (x, y). */
export function touchLights(w: World, els: Uint8Array, at: number, x: number, y: number, reaches: (px: number, py: number, r: number) => boolean, held = false): void {
  const l = w.lights;
  for (let k = 0; k < MAX_LIGHTS; k++) {
    if (!l.on[k] || !reaches(l.x[k], l.y[k], LIGHTS.r)) continue;
    const dx = l.x[k] - x, dy = l.y[k] - y, d = len(dx, dy);
    touch(w, k, els, at, d > 1e-6 ? dx / d : 0, d > 1e-6 ? dy / d : 0, held);
  }
}

/** The nearest light that `reaches` covers, for a bolt with nobody to strike; -1 when there is none. */
export function nearestLight(w: World, x: number, y: number, reaches: (px: number, py: number, r: number) => boolean): number {
  const l = w.lights;
  let best = -1, bd = Infinity;
  for (let k = 0; k < MAX_LIGHTS; k++) {
    if (!l.on[k] || !reaches(l.x[k], l.y[k], LIGHTS.r)) continue;
    const d = len(l.x[k] - x, l.y[k] - y);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/** One tick: the string, and the missiles that fly through. */
export function tickLights(w: World): void {
  if (!anyLight(w)) return;
  const l = w.lights, m = w.missiles;
  workAdd('floating lights', MAX_LIGHTS);
  for (let j = 0; j < MAX_MISSILES; j++) {
    if (!m.alive[j] || m.wait[j] > 0) continue;
    const sp = len(m.vx[j], m.vy[j]);
    if (!(sp > 0)) continue;
    const ux = m.vx[j] / sp, uy = m.vy[j] / sp;
    for (let k = 0; k < MAX_LIGHTS; k++) {
      if (!l.on[k]) continue;
      // anywhere along this tick's flight, which for the fastest shards is further than a light is wide
      const rx = l.x[k] - m.x[j], ry = l.y[k] - m.y[j], along = rx * ux + ry * uy, side = Math.abs(rx * uy - ry * ux), r = LIGHTS.r + m.r[j];
      if (side <= r && along <= r && along > -sp * DT) touch(w, k, m.els, j, ux, uy, false);
    }
  }
  for (let k = 0; k < MAX_LIGHTS; k++) {
    if (!l.on[k]) continue;
    l.vx[k] += ((l.homeX[k] - l.x[k]) * LIGHTS.pull - l.vx[k] * LIGHTS.drag) * DT;
    l.vy[k] += ((l.homeY[k] - l.y[k]) * LIGHTS.pull - l.vy[k] * LIGHTS.drag) * DT;
    l.x[k] += l.vx[k] * DT; l.y[k] += l.vy[k] * DT;
  }
}
