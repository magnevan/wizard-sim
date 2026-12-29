/**
 * Rivers and lakes one can walk into, on the generated lands (Mode.wades): their banks are no wall, the water soaks and
 * slows whoever is in it the more the farther from its shore, and Cold lays ice on it that anyone walks on dry. A fall
 * between two levels of water can be climbed, at a crawl through the churn at its foot (many rivers have no other way out below
 * one), and near the map's edge the water carries nobody further out.
 *
 * How deep a cell is and where it churns follow from the room alone (terrain.ts), so they aren't state. The ice is
 * the floor's own live cells (SURF.floe), which are. why: design/2026-12-28-wade-and-freeze
 */
import { CELL, T, WADE } from './config';
import { EL, N_EL } from './elements';
import { douse, drench } from './hit';
import { raftAt, thawRaft } from './rafts';
import { liveAdd } from './surf-state';
import { cellAt } from './surfaces';
import { SURF, alive, type World } from './world';
import { workAdd } from './work';

/** How deep the open water at (x, y) is, 0..1: 0 on land, on ice, and in a room whose water nobody wades. */
export function wadeAt(w: World, x: number, y: number): number {
  const t = w.terrain;
  if (!t.depth.length) return 0;
  const c = cellAt(w, x, y);
  return c < 0 || !t.depth[c] || w.surf.kind[c] === SURF.floe || raftAt(w, x, y) >= 0 ? 0 : t.depth[c] / 255;
}
/** How deep body `i` stands in water, 0..1. */
export const wading = (w: World, i: number): number => wadeAt(w, w.bodies.x[i], w.bodies.y[i]);
/** The share of its pace body `i` keeps in the water it stands in. */
export function wadePace(w: World, i: number): number {
  const deep = wading(w, i);
  return deep ? (1 - WADE.slow * deep) * (w.terrain.churn[cellAt(w, w.bodies.x[i], w.bodies.y[i])] ? WADE.churn : 1) : 1;
}

/** Is the straight line from a to b dry, or over ice, all the way? */
export function dryLine(w: World, ax: number, ay: number, bx: number, by: number): boolean {
  if (!w.terrain.depth.length) return true;
  const dx = bx - ax, dy = by - ay, steps = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.4));
  for (let s = 0; s <= steps; s++) if (wadeAt(w, ax + (dx * s) / steps, ay + (dy * s) / steps)) return false;
  return true;
}

/** Near the map's edge the water, frozen or not, lets body `i`, which has just moved from (ox, oy), out less and less, and in the end not at all. */
export function holdInWater(w: World, i: number, ox: number, oy: number): void {
  const b = w.bodies, t = w.terrain;
  if (!t.depth.length || !t.depth[cellAt(w, b.x[i], b.y[i])]) return;
  const held = (now: number, was: number, half: number): number => {
    const left = half - Math.abs(now);
    return left >= WADE.rim || Math.abs(now) <= Math.abs(was) ? now : was + (now - was) * Math.max(0, (left - WADE.least) / (WADE.rim - WADE.least));
  };
  b.x[i] = held(b.x[i], ox, w.dims.w / 2); b.y[i] = held(b.y[i], oy, w.dims.h / 2);
}

/** What an element does to water one can wade: Cold freezes it over, Fire opens the ice again. `mult`: how much longer than a one-rune cast's the ice lasts. */
export function touchWater(w: World, c: number, el: number, mult: number): void {
  const s = w.surf;
  if (el === EL.fire && s.kind[c]) { s.kind[c] = SURF.none; s.life[c] = 0; s.heat[c] = 0; if (s.wear.length) s.wear[c] = 0; }   // (a snapshot keeps nothing of an empty cell)
  if (el === EL.earth && s.kind[c] === SURF.floe && w.mode.brittle?.(w, c)) { s.kind[c] = SURF.none; s.life[c] = 0; s.heat[c] = 0; if (s.wear.length) s.wear[c] = 0; }
  if (el === EL.fire && w.rafts) thawRaft(w, ((c % w.dims.gw) + 0.5) * CELL - w.dims.w / 2, (Math.floor(c / w.dims.gw) + 0.5) * CELL - w.dims.h / 2);
  if (el !== EL.cold) return;
  if (!s.kind[c]) liveAdd(w, c);
  s.kind[c] = SURF.floe;
  s.life[c] = Math.max(s.life[c], Math.round(T(WADE.ice) * mult));
  s.heat[c] = Math.max(s.heat[c], Math.min(255, Math.round(16 * mult))); if (s.wear.length) s.wear[c] = 0;
}

/** How long a cast's ice lasts against a one-rune cast's. */
export const iceFor = (cold: number): number => 1 + WADE.perRune * Math.max(0, cold - 1);

/** A cast that lays no floor of its own (a ring, a spray, a burst) reaches the water round (x, y) that `inside` holds. */
export function castOnWater(w: World, counts: Uint8Array, at: number, x: number, y: number, r: number, inside: (px: number, py: number) => boolean): void {
  const n = (e: number): number => counts[at * N_EL + e - 1], cold = n(EL.cold) + n(EL.ice), el = n(EL.fire) ? (cold || n(EL.water) || n(EL.life) ? 0 : EL.fire) : cold ? EL.cold : n(EL.earth) && cellAt(w, x, y) >= 0 && w.mode.brittle?.(w, cellAt(w, x, y)) ? EL.earth : 0;
  if (!el) return;
  const { gw } = w.dims, across = Math.ceil((2 * r) / CELL);
  workAdd('water cast cells', across * across);
  for (let gy = -r; gy <= r; gy += CELL) for (let gx = -r; gx <= r; gx += CELL) {
    const c = cellAt(w, x + gx, y + gy);
    if (c < 0 || !w.terrain.water[c]) continue;
    if (inside(((c % gw) + 0.5) * CELL - w.dims.w / 2, (Math.floor(c / gw) + 0.5) * CELL - w.dims.h / 2)) touchWater(w, c, el, iceFor(cold));
  }
}

/** Water soaks whoever stands in it and puts them out; whoever is frozen there freezes it round them, and so stays up. */
export function tickWade(w: World, i: number): void {
  const b = w.bodies;
  if (!alive(w, i) || !wading(w, i)) return;
  if (b.frozen[i]) {
    const r = b.r[i] + WADE.block;
    for (let gy = -r; gy <= r; gy += CELL) for (let gx = -r; gx <= r; gx += CELL) {
      const c = gx * gx + gy * gy <= r * r ? cellAt(w, b.x[i] + gx, b.y[i] + gy) : -1;
      if (c >= 0 && w.terrain.water[c]) touchWater(w, c, EL.cold, 1);
    }
    return;
  }
  drench(w, i); douse(w, i);
}
