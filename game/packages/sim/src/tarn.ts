/**
 * The frozen tarn where the war's goblins drill (land-tales.ts `war`): water that one can wade, under a sheet of ice as long as somebody is
 * about. Fire opens the ice, and so does a rock; whoever stood there is in the water, slowed and soaked. Cold closes it again. A sheet
 * nobody is near is taken up, and lies whole again when they come back.
 */
import { CELL, T } from './config';
import { EL } from './elements';
import { len } from './geom';
import { markerOf } from './room';
import { setTarnFrozen, tarnFrozen } from './sledge';
import { cellAt } from './surfaces';
import { touchWater } from './wade';
import { MAX_SEATS, SURF, type World } from './world';
import { workAdd } from './work';

/** u from its middle that it reaches at most, and that somebody has to be for it to be frozen; s that the ice is given, over and over. */
export const TARN = { r: 11, near: 60, lasts: 40, every: 5 } as const;

let found: { def: World['def']; at: { x: number; y: number } | null; cells: number[] } | null = null;
/** Its cells, from the map alone. */
function site(w: World): NonNullable<typeof found> {
  if (found?.def !== w.def) {
    const m = markerOf(w.def, 'tarn') ?? null, cells: number[] = [];
    if (m) for (let y = -TARN.r; y <= TARN.r; y += CELL) for (let x = -TARN.r; x <= TARN.r; x += CELL) { const c = cellAt(w, m.x + x, m.y + y); if (c >= 0 && w.terrain.depth[c] && x * x + y * y <= TARN.r * TARN.r) cells.push(c); }
    found = { def: w.def, at: m, cells };
  }
  return found;
}
/** Does a rock break the ice on this cell? */
export function inTarn(w: World, c: number): boolean {
  const { at } = site(w), { gw } = w.dims;
  return !!at && len(((c % gw) + 0.5) * CELL - w.dims.w / 2 - at.x, (Math.floor(c / gw) + 0.5) * CELL - w.dims.h / 2 - at.y) <= TARN.r + CELL;
}
export function tickTarn(w: World): void {
  const { at, cells } = site(w), b = w.bodies, s = w.surf;
  if (!at) return;
  let near = false;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && len(b.x[i] - at.x, b.y[i] - at.y) < TARN.near) near = true;
  const was = tarnFrozen(w);
  if (!near && !was) return;
  if (near === was && w.clock[0] % T(TARN.every)) return;
  workAdd('tarn cells', cells.length);
  for (const c of cells) {
    if (!near) { if (s.kind[c] === SURF.floe) touchWater(w, c, EL.fire, 1); } else if (!was) touchWater(w, c, EL.cold, 1);
    if (near && s.kind[c] === SURF.floe) s.life[c] = T(TARN.lasts);
  }
  setTarnFrozen(w, near);
}
