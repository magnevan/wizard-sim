/**
 * The floor's surfaces (water, ice, fire): the grid cell under a point, laying a surface, and their per-tick update.
 */
import { CELL, COMBAT, STATUS, SURFACE, T } from './config';
import { EL, N_EL, formCurve } from './elements';
import { inDrop, len } from './geom';
import { addChill, douse, drench, ignite, tryFreeze } from './hit';
import { ARCHETYPES } from './archetypes';
import { isTear } from './enemy-magic';
import { warm } from './guards';
import { touchBay } from './ice';
import { tickWade, touchWater } from './wade';
import { walledOff } from './indoors';
import { boilPuddle } from './zones';
import { possessed } from './possess';
import { workAdd } from './work';
import { liveAdd } from './surf-state';
import { inOwnWall } from './trades';
import { EV, KIND, MAX_SEATS, SURF, alive, type World } from './world';

/** The surface cell under (x, y) in this world's grid, or -1 off the floor. */
export const cellAt = (w: World, x: number, y: number): number => {
  const d = w.dims, cx = Math.floor((x + d.w / 2) / CELL), cy = Math.floor((y + d.h / 2) / CELL);
  return cx < 0 || cy < 0 || cx >= d.gw || cy >= d.gh ? -1 : cy * d.gw + cx;
};

export const surfLife = (k: number): number => T(k === SURF.water ? SURFACE.water : k === SURF.ice ? SURFACE.ice : SURFACE.fire);

/**
 * An element reaching the floor. Water floods, cold freezes water (or frosts the ground), fire burns or melts.
 * `mult` stretches the floor's life (a Place patch with more of its lead element lasts longer). */
export function touchFloor(w: World, cell: number, el: number, mult = 1, heat = 1): void {
  if (cell < 0) return;
  if (w.terrain.water[cell]) { if (w.terrain.depth.length) touchWater(w, cell, el, mult); return; } // the river takes the rest
  if (w.ice && touchBay(w, cell, el)) return;
  const s = w.surf, k = s.kind[cell];
  let next: number = k;
  if (el === EL.water) next = k === SURF.fire ? SURF.none : k === SURF.ice ? SURF.ice : SURF.water;
  else if (el === EL.cold) next = k === SURF.fire ? SURF.none : SURF.ice;
  else if (el === EL.fire) next = k === SURF.ice ? SURF.water : k === SURF.water ? SURF.none : SURF.fire;
  else return;
  if (next && !k) liveAdd(w, cell);
  s.kind[cell] = next;
  s.life[cell] = next ? Math.round(surfLife(next) * mult) : 0;
  s.heat[cell] = next === SURF.fire ? Math.max(1, Math.min(255, heat)) : 0;
}

/** A disc of floor touched by an element; Fire on standing water boils it into a steam cloud (zones.ts boilPuddle) credited to `src`. */
export function floorDisc(w: World, x: number, y: number, r: number, el: number, mult = 1, heat = 1, src = -1): void {
  let boiled = 0, bx = 0, by = 0;   // the wet cells that boil, and their middle
  for (let gy = -r; gy <= r; gy += CELL) for (let gx = -r; gx <= r; gx += CELL) {
    if (gx * gx + gy * gy > r * r) continue;
    if (walledOff(w, x, y, x + gx, y + gy)) continue;
    const c = cellAt(w, x + gx, y + gy);
    if (el === EL.fire && c >= 0 && w.surf.kind[c] === SURF.water) { boiled++; bx += c % w.dims.gw; by += Math.floor(c / w.dims.gw); }
    touchFloor(w, c, el, mult, heat);
  }
  if (boiled) boilPuddle(w, src, x, y, Math.min(r, SURFACE.steamRadius), { x: (bx / boiled + 0.5) * CELL - w.dims.w / 2, y: (by / boiled + 0.5) * CELL - w.dims.h / 2, r: Math.sqrt((boiled * CELL * CELL) / Math.PI) });
}

/** Put out what burns on the floor within r of (x, y) (its cells leave the live list with the next tickSurfaces). */
export function snuffFloor(w: World, x: number, y: number, r: number): void {
  for (let gy = -r; gy <= r; gy += CELL) for (let gx = -r; gx <= r; gx += CELL) {
    const c = gx * gx + gy * gy > r * r ? -1 : cellAt(w, x + gx, y + gy);
    if (c >= 0 && w.surf.kind[c] === SURF.fire) { w.surf.kind[c] = SURF.none; w.surf.life[c] = 0; w.surf.heat[c] = 0; }
  }
}

/** Keep what burns on the floor within r of (x, y) burning as if new lit. What has been put out there stays out. */
export function feedFire(w: World, x: number, y: number, r: number): void {
  for (let gy = -r; gy <= r; gy += CELL) for (let gx = -r; gx <= r; gx += CELL) {
    const c = gx * gx + gy * gy > r * r ? -1 : cellAt(w, x + gx, y + gy);
    if (c >= 0 && w.surf.kind[c] === SURF.fire) touchFloor(w, c, EL.fire);
  }
}

/** u across the blocks that a quenching is told in (one note each), and the most of them a tick. */
const PUFF = 1.2, PUFFS = 16;

/**
 * Water or Cold passing over the square `r` u either side of (mx, my) puts out the floor that burns where `wets` says it reaches.
 * It lays nothing: no puddle. why: design/2026-12-24-water-spray-puts-out-fire
 */
function quench(w: World, src: number, mx: number, my: number, r: number, wets: (px: number, py: number) => boolean): void {
  if (!w.live.n) return;
  const told: number[] = [], at: [number, number][] = [], across = Math.ceil((2 * r) / CELL);
  workAdd('quench cells', across * across);
  for (let gy = -r; gy <= r; gy += CELL) for (let gx = -r; gx <= r; gx += CELL) {
    const px = mx + gx, py = my + gy, c = cellAt(w, px, py);
    if (c < 0 || w.surf.kind[c] !== SURF.fire || !wets(px, py)) continue;
    w.surf.kind[c] = SURF.none; w.surf.life[c] = w.surf.heat[c] = 0;
    const block = Math.floor(px / PUFF) * 4096 + Math.floor(py / PUFF);
    if (told.includes(block)) continue;
    told.push(block); at.push([px, py]);
  }
  // (more than the most: spread over all of them, not the first ones)
  const n = Math.min(PUFFS, at.length);
  for (let k = 0; k < n; k++) { const [x, y] = at[Math.floor((k * at.length) / n)]; w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.quench, who: src, x, y }); }
}

/** Do the runes in counts c put out fire: Water, Cold or Ice, and no Fire with the cold? (Water with Fire is steam, or not, by the spell's own `scald`.) */
export const putsOut = (c: ArrayLike<number>, at: number): boolean => c[at * N_EL + EL.water - 1] > 0 || (c[at * N_EL + EL.cold - 1] + c[at * N_EL + EL.ice - 1] > 0 && !c[at * N_EL + EL.fire - 1]);

/** A Water or Cold spray's drop (geom.ts inDrop), from (x, y) along (dx, dy) and no further than `reach`, puts out the floor that burns under it. */
export function quenchDrop(w: World, src: number, x: number, y: number, dx: number, dy: number, range: number, rb: number, reach: number): void {
  quench(w, src, x + (dx * range) / 2, y + (dy * range) / 2, range / 2 + rb, (px, py) => (px - x) * dx + (py - y) * dy <= reach && inDrop(x, y, dx, dy, range, rb, px, py, CELL));
}

/** A Water or Cold ring or burst from (x, y), no further than `r`, does the same where `wets` says it reaches (everywhere, for a whole ring). */
export function quenchRing(w: World, src: number, x: number, y: number, r: number, wets: (px: number, py: number) => boolean = () => true): void {
  quench(w, src, x, y, r, (px, py) => len(px - x, py - y) <= r && wets(px, py));
}

export const surfAt = (w: World, x: number, y: number): number => { const c = cellAt(w, x, y); return c < 0 ? 0 : w.surf.kind[c]; };

export function tickSurfaces(w: World): void {
  const s = w.surf, b = w.bodies, l = w.live;
  workAdd('surface cells', l.n);
  workAdd('surface bodies', b.kind.length);
  // Age only the live cells, and drop the ones that ran dry (or were put out) from the list.
  let keep = 0;
  for (let i = 0; i < l.n; i++) {
    const c = l.cells[i];
    if (s.kind[c] && --s.life[c] <= 0) { s.kind[c] = SURF.none; s.life[c] = 0; }
    if (s.kind[c]) l.cells[keep++] = c;
    else { s.life[c] = 0; s.heat[c] = 0; if (s.wear.length) s.wear[c] = 0; l.listed[c] = 0; }
  }
  l.n = keep;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || possessed(w, i) || isTear(w, i)) continue;
    if (w.terrain.depth.length) tickWade(w, i);
    const k = surfAt(w, b.x[i], b.y[i]);
    if (k === SURF.water) { drench(w, i); douse(w, i); } // standing in water soaks you through
    // ice bites at the feet: it chills, and a wet body standing on it freezes
    if (k === SURF.ice && !(i < MAX_SEATS && warm(w, i))) { b.burn[i] = 0; addChill(w, i, SURFACE.iceChill / 60); if (b.wet[i]) tryFreeze(w, i); }
    // a fire floor: a touch lights you, and standing in it keeps feeding the burn, both by the Fire that made it
    if (k === SURF.fire && !(b.kind[i] === KIND.enemy && (ARCHETYPES[b.arch[i]].burnImmune || ARCHETYPES[b.arch[i]].wadesFire)) && !inOwnWall(w, i)) {
      const heat = formCurve(EL.fire, Math.max(1, w.surf.heat[cellAt(w, b.x[i], b.y[i])]), COMBAT.formScaling);
      ignite(w, i, heat * (b.burn[i] ? STATUS.burnFloorRate / 60 : STATUS.burnFloorTouch), b.burn[i] ? b.burnSrc[i] : -1);
    }
  }
}

/** Ice under foot: it chills you (tickSurfaces); the Rime kite skates on it. */
export const onIce = (w: World, i: number): boolean => surfAt(w, w.bodies.x[i], w.bodies.y[i]) === SURF.ice;
