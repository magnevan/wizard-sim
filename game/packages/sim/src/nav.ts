/**
 * Enemy steering around rock walls, ported from the skeleton: a 0.5 u grid marks cells blocked by
 * rock (inflated by an enemy's size), and a Dijkstra distance field toward each wizard is rebuilt
 * every 0.3 s. An enemy with a clear line walks straight; otherwise it walks downhill on the
 * field. A fresh wall is only noticed at the next rebuild, and detours are slower, so walls
 * still buy time.
 *
 * Each wizard's field covers only a window of the grid round them (config NAV, the whole grid in rooms smaller than
 * it), so a big room costs no more than a small one: enemies spawn near the wizards. An enemy outside the window, or
 * in a pocket whose only way out leaves it, walks straight at the wizard and never batters the room's rock; where
 * that rock is in the way, it finds its own way round it in a small patch of grid about itself (wayRound).
 * why: code/2026-12-10-nav-window, code/2026-12-25-way-round-without-a-field
 *
 * The windows and fields live in world state (nav), so a restored snapshot steers the same way.
 * Integer costs (10 straight, 14 diagonal) and a fixed neighbour order keep it deterministic.
 */
import { WALL, solidWall } from './compile';
import { CELL, STRUCT, T, WADE } from './config';
import { len } from './geom';
import { dryLine, wadeAt } from './wade';
import { terrainAlong, terrainNear, type Terrain } from './terrain';
import { doorAt } from './post';
import { fieldTeam, isEnemyGlass, isField, segLen, segT } from './walls';
import { workAdd } from './work';
import { KIND, MAX_SEATS, MAX_WALLS, SURF, type Dims, type World } from './world';

/** Is wall k a force field that stops enemies: a wizard's or the place's, not one of their own? */
const foeField = (w: World, k: number): boolean => isField(w, k) && !isEnemyGlass(w, k);
/** What stops an enemy's feet: rock and ice, and the players' barriers (force fields). Only enemies steer by this grid. */
export const enemyWall = (w: World, k: number): boolean => solidWall(w.walls.type[k]) || foeField(w, k);

const INF = 0x3fffffff;
/** A field value for a cell the flood didn't reach but whose pocket runs off the window's edge: the way may lie outside. */
const OUT = INF - 1;
const INFLATE = 0.45;
// The eight neighbours (dx, dy), in a fixed order; flat arrays, so the hot loops allocate nothing.
const NBX = [1, -1, 0, 0, 1, -1, 1, -1] as const, NBY = [0, 0, 1, -1, 1, 1, -1, -1] as const;

// The grid is the world's (w.dims): the survive arena's is bigger than the other rooms'. Positions clamp to it.
const gridX = (w: World, x: number) => Math.max(0, Math.min(w.dims.gw - 1, Math.floor((x + w.dims.w / 2) / CELL)));
const gridY = (w: World, y: number) => Math.max(0, Math.min(w.dims.gh - 1, Math.floor((y + w.dims.h / 2) / CELL)));
const centreX = (w: World, c: number) => -w.dims.w / 2 + ((c % w.dims.gw) + 0.5) * CELL;
const centreY = (w: World, c: number) => -w.dims.h / 2 + (Math.floor(c / w.dims.gw) + 0.5) * CELL;

/** Grid marks: 1 rock (no way through), 2 a players' barrier (a way through, at a price: breaking it); 3 water to wade in and 4 the churn under a fall (at a price too). */
const ROCK = 1, BARRIER = 2, WET = 3, CHURN = 4;
const wadeCost = (): number => Math.round(20 * CELL * WADE.detour);
/** A barrier cell costs this much more to cross, in field units (20 a unit walked): about STRUCT.barrierDetour u of walking. */
const barrierCost = (): number => Math.round(20 * STRUCT.barrierDetour);

/**
 * Marks the cells a rock segment blocks (or, with mark = BARRIER, the cells a barrier slows) into `nb`, a window of
 * the grid (corner ox, oy; ww x wh cells; starting at nb[off]); rock is never overwritten. The marks are the same as
 * the whole grid's, cut to the window.
 */
function markRock(w: World, nb: Uint8Array, off: number, ox: number, oy: number, ww: number, wh: number, x1: number, y1: number, x2: number, y2: number, mark = ROCK): void {
  const pad = STRUCT.wallThickness + INFLATE;
  const minX = Math.min(x1, x2) - pad, maxX = Math.max(x1, x2) + pad;
  const minY = Math.min(y1, y2) - pad, maxY = Math.max(y1, y2) + pad;
  if (gridX(w, maxX + CELL) < ox || gridX(w, minX) >= ox + ww || gridY(w, maxY + CELL) < oy || gridY(w, minY) >= oy + wh) return;
  for (let y = minY; y <= maxY + CELL; y += CELL) for (let x = minX; x <= maxX + CELL; x += CELL) {
    const cx = gridX(w, x), cy = gridY(w, y), lx = cx - ox, ly = cy - oy;
    if (lx < 0 || ly < 0 || lx >= ww || ly >= wh) continue;
    const c = cy * w.dims.gw + cx, l = off + ly * ww + lx;
    if (segLen(centreX(w, c), centreY(w, c), x1, y1, x2, y2) < pad && nb[l] !== ROCK) nb[l] = mark;
  }
}

// The room's own rock never changes, so its marks over the whole grid are kept (outside world state: they follow from
// the terrain, the grid and the wall thickness alone) and each rebuild copies its seat's part; only the spell walls and
// barriers are marked each rebuild. The last few rooms' marks are kept, oldest out first, so several worlds stepping
// in turn in one process (a match's peers in a test, a tool comparing runs) each find their own.
// why: code/2026-12-12-nav-first-field
const ROCKS_KEPT = 4;
const rocks: { terrain: Terrain; dims: Dims; thick: number; grid: Uint8Array }[] = [];
function terrainRock(w: World): Uint8Array {
  const thick = STRUCT.wallThickness, d = w.dims, tr = w.terrain;
  for (let k = rocks.length - 1; k >= 0; k--) if (rocks[k].terrain === tr && rocks[k].dims === d && rocks[k].thick === thick) return rocks[k].grid;
  const grid = new Uint8Array(d.gw * d.gh);
  for (let c = 0; c < tr.depth.length; c++) if (tr.depth[c]) grid[c] = tr.churn[c] ? CHURN : WET;
  for (let k = 0; k < tr.n; k++) if (!tr.bank[k]) markRock(w, grid, 0, 0, 0, d.gw, d.gh, tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k]);
  if (rocks.length >= ROCKS_KEPT) rocks.shift();
  rocks.push({ terrain: tr, dims: d, thick, grid });
  return grid;
}

/** Centres seat `s`'s window on its wizard, its corner snapped to nav.win[2] cells and kept inside the grid. */
function placeWindow(w: World, s: number): void {
  const n = w.nav, ww = n.win[0], wh = n.win[1], snap = n.win[2], d = w.dims;
  const at = (c: number, size: number, grid: number) => Math.max(0, Math.min(grid - size, Math.floor((c - (size >> 1)) / snap) * snap));
  n.origin[s * 2] = at(gridX(w, w.bodies.x[s]), ww, d.gw);
  n.origin[s * 2 + 1] = at(gridY(w, w.bodies.y[s]), wh, d.gh);
}

function rebuildBlocked(w: World, s: number): void {
  const n = w.nav, ww = n.win[0], wh = n.win[1], ox = n.origin[s * 2], oy = n.origin[s * 2 + 1], gw = w.dims.gw;
  const nb = n.blocked, off = s * ww * wh, wl = w.walls, rock = terrainRock(w);
  for (let ly = 0; ly < wh; ly++) nb.set(rock.subarray((oy + ly) * gw + ox, (oy + ly) * gw + ox + ww), off + ly * ww);
  // (ice over water is floor to them)
  if (w.terrain.depth.length) for (let q = 0; q < w.live.n; q++) {
    const c = w.live.cells[q], lx = (c % gw) - ox, ly = Math.floor(c / gw) - oy;
    if (w.surf.kind[c] === SURF.floe && lx >= 0 && ly >= 0 && lx < ww && ly < wh && nb[off + ly * ww + lx] >= WET) nb[off + ly * ww + lx] = 0;
  }
  for (let k = 0; k < MAX_WALLS; k++) if (solidWall(wl.type[k]) && doorAt(w, k) < 0) markRock(w, nb, off, ox, oy, ww, wh, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
  // Barriers stop enemies too, but they can be broken: the field goes through them at a price, so a pack takes
  // a long way round only when it is shorter than breaking through, and a maze of barriers can't stall it for long.
  // A barred door (post.ts) is the same to them.
  for (let k = 0; k < MAX_WALLS; k++) if (foeField(w, k) || doorAt(w, k) >= 0) markRock(w, nb, off, ox, oy, ww, wh, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k], BARRIER);
}

// Dial's bucket queue: edge costs are small integers, so a ring of buckets one per distance (more buckets than the
// dearest edge) pops cells in distance order in O(1). Shortest distances are unique, so the field doesn't depend on
// the order cells are settled in. Entries are linked lists in flat arrays (a cell is queued at most once per
// improvement, at most 8 times), so the hot loop allocates nothing. why: code/2026-12-10-nav-field-bucket-queue
let entC = new Int32Array(0), entNext = new Int32Array(0);
let head = new Int32Array(64);
/** What a cell costs to enter besides the step, by its grid mark. */
const dear = new Int32Array(CHURN + 1);
function dijkstra(f: Int32Array, nb: Uint8Array, base: number, GW: number, GH: number, goal: number): void {
  const CELLS = GW * GH, extra = barrierCost(), wade = wadeCost(), churn = Math.round(wade * 1.5 / WADE.churn);
  dear[BARRIER] = extra; dear[WET] = wade; dear[CHURN] = churn;
  let ring = 32;
  while (ring <= 14 + Math.max(extra, churn)) ring *= 2;
  if (head.length < ring) head = new Int32Array(ring);
  if (entC.length < CELLS * 8) { entC = new Int32Array(CELLS * 8); entNext = new Int32Array(CELLS * 8); }
  const mask = ring - 1, heads = head, cells = entC, nexts = entNext, cost = dear;
  heads.fill(-1, 0, ring);
  f.fill(INF, base, base + CELLS);
  f[base + goal] = 0;
  cells[0] = goal; nexts[0] = -1; heads[0] = 0;
  let used = 1, pending = 1;
  for (let d0 = 0; pending > 0; d0++) {
    const k = d0 & mask;
    while (heads[k] >= 0) {
      const e = heads[k];
      heads[k] = nexts[e]; pending--;
      const c = cells[e], at = base + c;
      if (f[at] !== d0) continue; // improved since it was queued
      const cx = c % GW;
      // the four straight neighbours' marks, what lies off the window counting as rock: a diagonal needs both of its sides open (no corner cutting)
      const E = cx < GW - 1 ? nb[at + 1] : ROCK, W = cx > 0 ? nb[at - 1] : ROCK, S = c < CELLS - GW ? nb[at + GW] : ROCK, N = c >= GW ? nb[at - GW] : ROCK;
      for (let q = 0; q < 8; q++) {
        let o = 0, m = ROCK, step = 10;
        switch (q) {
          case 0: o = 1; m = E; break;
          case 1: o = -1; m = W; break;
          case 2: o = GW; m = S; break;
          case 3: o = -GW; m = N; break;
          case 4: if (E !== ROCK && S !== ROCK) { o = GW + 1; m = nb[at + o]; step = 14; } break;
          case 5: if (W !== ROCK && S !== ROCK) { o = GW - 1; m = nb[at + o]; step = 14; } break;
          case 6: if (E !== ROCK && N !== ROCK) { o = 1 - GW; m = nb[at + o]; step = 14; } break;
          default: if (W !== ROCK && N !== ROCK) { o = -1 - GW; m = nb[at + o]; step = 14; }
        }
        if (m === ROCK) continue;
        const nd = d0 + step + cost[m];
        if (nd >= f[at + o]) continue;
        f[at + o] = nd;
        const b = nd & mask;
        cells[used] = c + o; nexts[used] = heads[b]; heads[b] = used++; pending++;
      }
    }
  }
}

// Scratch for markOut (not state: it follows from the room's rock and the field's frame, and is used up at once).
let byRock = new Uint8Array(0);
/**
 * Marks OUT the open cells the flood didn't reach where the room's own rock, not the players' walls, cuts them off
 * from the wizard inside the window, and that connect to a window edge with more grid beyond it: there the way to
 * the wizard, if any, runs outside the window, so they aren't walled off. A cell the room's rock alone leaves joined
 * to the wizard inside the window but the flood missed is shut out by spell walls (a ring round the wizard): it stays
 * INF, cut off, and its enemies batter the wall. Moves are 4-way, which is what the flood's diagonals come to with no
 * corner cutting. why: code/2026-12-10-nav-window
 */
function markOut(w: World, seat: number, goal: number): void {
  const n = w.nav, GW = n.win[0], GH = n.win[1], CELLS = GW * GH, base = seat * GW * GH, f = n.field, nb = n.blocked;
  const ox = n.origin[seat * 2], oy = n.origin[seat * 2 + 1], gw = w.dims.gw, rock = terrainRock(w);
  const open = (c: number) => rock[(oy + Math.floor(c / GW)) * gw + ox + (c % GW)] !== ROCK;
  if (ox === 0 && oy === 0 && GW === gw && GH === w.dims.gh) return; // the field's frame is the whole grid: nothing lies outside
  // (mostly the flood reached every open cell along those edges: then there is nowhere to start from, and nothing to mark)
  const missed = (c: number): boolean => f[base + c] === INF && nb[base + c] !== ROCK;
  let any = false;
  for (let y = 0; y < GH && !any; y++) any = (ox > 0 && missed(y * GW)) || (ox + GW < gw && missed(y * GW + GW - 1));
  for (let x = 0; x < GW && !any; x++) any = (oy > 0 && missed(x)) || (oy + GH < w.dims.gh && missed((GH - 1) * GW + x));
  if (!any) return;
  // the cells the room's rock alone leaves joined to the wizard's
  if (byRock.length < CELLS) byRock = new Uint8Array(CELLS);
  byRock.fill(0, 0, CELLS);
  let top = 0;
  const join = (c: number) => { if (!byRock[c] && open(c)) { byRock[c] = 1; entC[top++] = c; } };
  byRock[goal] = 1; entC[top++] = goal; // the wizard's cell, even if it stands against rock
  while (top > 0) {
    const c = entC[--top], cx = c % GW, cy = (c - cx) / GW;
    if (cx > 0) join(c - 1);
    if (cx < GW - 1) join(c + 1);
    if (cy > 0) join(c - GW);
    if (cy < GH - 1) join(c + GW);
  }
  const seed = (c: number) => { if (f[base + c] === INF && nb[base + c] !== ROCK && !byRock[c]) { f[base + c] = OUT; entC[top++] = c; } };
  if (ox > 0) for (let y = 0; y < GH; y++) seed(y * GW);
  if (ox + GW < w.dims.gw) for (let y = 0; y < GH; y++) seed(y * GW + GW - 1);
  if (oy > 0) for (let x = 0; x < GW; x++) seed(x);
  if (oy + GH < w.dims.gh) for (let x = 0; x < GW; x++) seed((GH - 1) * GW + x);
  while (top > 0) {
    const c = entC[--top], cx = c % GW, cy = (c - cx) / GW;
    if (cx > 0) seed(c - 1);
    if (cx < GW - 1) seed(c + 1);
    if (cy > 0) seed(c - GW);
    if (cy < GH - 1) seed(c + GW);
  }
}

/**
 * Has seat `s`'s field never been built? A built field is 0 at its wizard's cell alone (every step away costs 10 or
 * more) and a fresh world's is 0 all over, so two cells at 0 tell them apart with no flag in state.
 */
const unbuilt = (w: World, s: number): boolean => {
  const base = s * w.nav.win[0] * w.nav.win[1];
  return w.nav.field[base] === 0 && w.nav.field[base + 1] === 0;
};

/**
 * Rebuilds each wizard's field every 0.3 s: its window moves to where the wizard is, its grid is rebuilt, then the
 * field. The seats take turns a few ticks apart (seat 0 when the timer wraps, seat 1 a quarter of the period
 * later...), so one tick pays for one field, not four. why: code/2026-12-10-nav-field-bucket-queue
 *
 * A wizard with no field yet (the first tick of a world, the tick a seat joins) gets one at once, out of turn:
 * enemies steer after this in the step, and an all-0 field would have them stand on their own cell.
 * why: code/2026-12-12-nav-first-field
 */
export function tickNav(w: World): void {
  const period = T(0.3), gap = Math.floor(period / MAX_SEATS), t = w.nav.timer[0];
  w.nav.timer[0] = t > 0 ? t - 1 : period - 1;
  const b = w.bodies, ww = w.nav.win[0];
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard) continue;
    if (t !== (period - s * gap) % period && !unbuilt(w, s)) continue;
    placeWindow(w, s);
    rebuildBlocked(w, s);
    const goal = (gridY(w, b.y[s]) - w.nav.origin[s * 2 + 1]) * ww + gridX(w, b.x[s]) - w.nav.origin[s * 2];
    dijkstra(w.nav.field, w.nav.blocked, s * w.nav.win[0] * w.nav.win[1], w.nav.win[0], w.nav.win[1], goal);
    markOut(w, s, goal);
  }
}

/** Is the straight line from a to b free of the room's own rock, for a body `lim` from a wall's line at its nearest? */
function clearRock(w: World, ax: number, ay: number, bx: number, by: number, lim: number): boolean {
  const tr = w.terrain, d = len(bx - ax, by - ay);
  if (d < 1e-6) return true;
  const steps = Math.ceil(d / 0.4);
  // Every sample lies in the line's box, so a wall whose box, grown by lim, misses it can't come within
  // lim of any of them: skip it (a hair of slack covers rounding, so the answer is exactly the same).
  const m = lim + 1e-6, lx = Math.min(ax, bx) - m, hx = Math.max(ax, bx) + m, ly = Math.min(ay, by) - m, hy = Math.max(ay, by) + m;
  for (let q = 0, n = terrainAlong(tr, ax, ay, bx, by, m); q < n; q++) {
    const k = tr.out[q];
    if (Math.max(tr.x1[k], tr.x2[k]) < lx || Math.min(tr.x1[k], tr.x2[k]) > hx || Math.max(tr.y1[k], tr.y2[k]) < ly || Math.min(tr.y1[k], tr.y2[k]) > hy) continue;
    for (let s = 1; s < steps; s++) {
      const px = ax + ((bx - ax) * s) / steps, py = ay + ((by - ay) * s) / steps;
      if (segLen(px, py, tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k]) < lim) return false;
    }
  }
  return true;
}

/** Is the straight line from a to b free of rock, and dry, for a body walking it? */
export const clearWay = (w: World, ax: number, ay: number, bx: number, by: number): boolean => clearOfWalls(w, ax, ay, bx, by) && dryLine(w, ax, ay, bx, by);

/** The same through water too, where it can be waded. */
function clearOfWalls(w: World, ax: number, ay: number, bx: number, by: number): boolean {
  const wl = w.walls, d = len(bx - ax, by - ay), lim = STRUCT.wallThickness + 0.3;
  if (d < 1e-6) return true;
  if (!clearRock(w, ax, ay, bx, by, lim)) return false;
  const steps = Math.ceil(d / 0.4), m = lim + 1e-6, lx = Math.min(ax, bx) - m, hx = Math.max(ax, bx) + m, ly = Math.min(ay, by) - m, hy = Math.max(ay, by) + m;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (wl.type[k] === WALL.none || !enemyWall(w, k)) continue;
    if (Math.max(wl.x1[k], wl.x2[k]) < lx || Math.min(wl.x1[k], wl.x2[k]) > hx || Math.max(wl.y1[k], wl.y2[k]) < ly || Math.min(wl.y1[k], wl.y2[k]) > hy) continue;
    for (let s = 1; s < steps; s++) {
      const px = ax + ((bx - ax) * s) / steps, py = ay + ((by - ay) * s) / steps;
      if (segLen(px, py, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]) < lim) return false;
    }
  }
  return true;
}

// Steps to a spot from everywhere in a room, round its own rock: kept like the rock marks above (they follow from the
// terrain, the wall thickness and the spot alone), for the few spots a bot is sent to.
const WAYS_KEPT = 12;
const ways: { terrain: Terrain; dims: Dims; thick: number; goal: number; steps: Int32Array }[] = [];
function stepsTo(w: World, goal: number): Int32Array {
  const d = w.dims, thick = STRUCT.wallThickness, seen = ways.find((q) => q.terrain === w.terrain && q.dims === d && q.thick === thick && q.goal === goal);
  if (seen) return seen.steps;
  const rock = terrainRock(w), steps = new Int32Array(d.gw * d.gh).fill(INF), todo = new Int32Array(d.gw * d.gh);
  let end = 1;
  steps[goal] = 0; todo[0] = goal;
  // (all that is reached dry first: they go into water only where there is no other way)
  const shore: number[] = [];
  for (let at = 0; at < end || shore.length; at++) {
    if (at === end) { for (const c of shore.splice(0)) if (steps[c] === INF) { steps[c] = end; todo[end++] = c; } if (at === end) break; }
    const c = todo[at], cx = c % d.gw, cy = (c - cx) / d.gw;
    for (let q = 0; q < 4; q++) {
      const nx = cx + NBX[q], ny = cy + NBY[q], n = ny * d.gw + nx;
      if (nx < 0 || ny < 0 || nx >= d.gw || ny >= d.gh || rock[n] === ROCK || steps[n] < INF) continue;
      if (rock[n] >= WET && rock[c] < WET) { shore.push(n); continue; }
      steps[n] = steps[c] + 1; todo[end++] = n;
    }
  }
  workAdd('ways', end);
  if (ways.length >= WAYS_KEPT) ways.shift();
  ways.push({ terrain: w.terrain, dims: d, thick, goal, steps });
  return steps;
}

/** Where body `i` walks next to reach (x, y) round the room's rock: the spot itself once nothing stands between. For bots. */
export function wayTo(w: World, i: number, x: number, y: number): [number, number] {
  const b = w.bodies, gw = w.dims.gw;
  if (clearWay(w, b.x[i], b.y[i], x, y)) return [x, y];
  const steps = stepsTo(w, gridY(w, y) * gw + gridX(w, x));
  let c = gridY(w, b.y[i]) * gw + gridX(w, b.x[i]);
  for (let n = 0; n < 3; n++) { // a few cells ahead, so it doesn't waver between two
    const cx = c % gw, cy = (c - cx) / gw;
    let best = c;
    for (let q = 0; q < 8; q++) {
      const nx = cx + NBX[q], ny = cy + NBY[q], k = ny * gw + nx;
      if (nx >= 0 && ny >= 0 && nx < gw && ny < w.dims.gh && steps[k] < steps[best]) best = k;
    }
    c = best;
  }
  return [centreX(w, c), centreY(w, c)];
}

/** u from a spot that a way to it is looked for in, the nearest first: what lies further off costs nothing. why: code/2026-12-29-a-way-is-looked-for-nearby-first */
const NEAR_WAYS = [45, 80, 130, 190, 260] as const;
/** u of room round the two of them for the way to go round things. */
const NEAR_ROOM = 30;
const nearWays: { terrain: Terrain; dims: Dims; thick: number; goal: number; r: number; x0: number; y0: number; n: number; steps: Int32Array }[] = [];
/** Steps to `goal` from every cell of the square of `r` u about it, round the room's own rock and into water only where there is no dry way; like stepsTo it follows from the terrain, the wall thickness and the spot alone. */
function stepsIn(w: World, goal: number, r: number): (typeof nearWays)[number] {
  const d = w.dims, thick = STRUCT.wallThickness, seen = nearWays.find((q) => q.terrain === w.terrain && q.dims === d && q.thick === thick && q.goal === goal && q.r === r);
  if (seen) return seen;
  const cells = Math.ceil(r / CELL), gx = goal % d.gw, gy = (goal - gx) / d.gw, n = cells * 2 + 1, x0 = gx - cells, y0 = gy - cells, rock = terrainRock(w), steps = new Int32Array(n * n).fill(INF), todo = new Int32Array(n * n);
  let end = 1;
  const first = cells * n + cells, shore: number[] = [], of = (c: number): number => { const x = c % n; return ((c - x) / n + y0) * d.gw + x + x0; };
  steps[first] = 0; todo[0] = first;
  for (let at = 0; at < end || shore.length; at++) {
    if (at === end) { for (const c of shore.splice(0)) if (steps[c] === INF) { steps[c] = end; todo[end++] = c; } if (at === end) break; }
    const c = todo[at], cx = c % n, cy = (c - cx) / n, here = rock[of(c)];
    for (let q = 0; q < 4; q++) {
      const nx = cx + NBX[q], ny = cy + NBY[q], k = ny * n + nx;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n || nx + x0 < 0 || ny + y0 < 0 || nx + x0 >= d.gw || ny + y0 >= d.gh || steps[k] < INF) continue;
      const is = rock[of(k)];
      if (is === ROCK) continue;
      if (is >= WET && here < WET) { shore.push(k); continue; }
      steps[k] = steps[c] + 1; todo[end++] = k;
    }
  }
  workAdd('ways', end);
  const made = { terrain: w.terrain, dims: d, thick, goal, r, x0, y0, n, steps };
  if (nearWays.length >= WAYS_KEPT) nearWays.shift();
  nearWays.push(made);
  return made;
}
/** The smallest of those squares about (x, y) with a way from (ax, ay) in it, and the cell of it that is; undefined with none. */
function nearSteps(w: World, ax: number, ay: number, x: number, y: number, most = Infinity): [(typeof nearWays)[number], number] | undefined {
  const goal = gridY(w, y) * w.dims.gw + gridX(w, x), far = Math.max(Math.abs(ax - x), Math.abs(ay - y)) + NEAR_ROOM;
  for (const r of NEAR_WAYS) {
    if (far > r) continue;
    if (r > most) break;
    const s = stepsIn(w, goal, r), c = (gridY(w, ay) - s.y0) * s.n + gridX(w, ax) - s.x0;
    // (somebody close to a wall stands on a cell marked as the wall's)
    if (s.steps[c] < INF || NBX.some((dx, q) => s.steps[c + NBY[q] * s.n + dx] < INF)) return [s, c];
  }
  return undefined;
}
/** Is there a way on foot from a to b round the room's own rock that keeps near them (some tens of u)? */
export const footNear = (w: World, ax: number, ay: number, bx: number, by: number): boolean => !!nearSteps(w, ax, ay, bx, by);
/** wayTo for a spot some tens of u off, which looks no further than it must: over the whole room only with no way nearby. */
export function wayNear(w: World, i: number, x: number, y: number): [number, number] {
  const b = w.bodies;
  if (clearWay(w, b.x[i], b.y[i], x, y)) return [x, y];
  const found = nearSteps(w, b.x[i], b.y[i], x, y);
  if (!found) return wayTo(w, i, x, y);
  return stepOn(w, ...found);
}
/** A few cells on from cell `from` of a square of steps. */
function stepOn(w: World, s: (typeof nearWays)[number], from: number): [number, number] {
  let c = from;
  for (let k = 0; k < 3; k++) {
    let best = c;
    for (let q = 0; q < 8; q++) { const nx = (c % s.n) + NBX[q], ny = Math.floor(c / s.n) + NBY[q], at = ny * s.n + nx; if (nx >= 0 && ny >= 0 && nx < s.n && ny < s.n && s.steps[at] < s.steps[best]) best = at; }
    c = best;
  }
  return [centreX(w, (Math.floor(c / s.n) + s.y0) * w.dims.gw + (c % s.n) + s.x0), centreY(w, (Math.floor(c / s.n) + s.y0) * w.dims.gw + (c % s.n) + s.x0)];
}
/** wayTo for a spot close by, for somebody who walks on in every tick: it looks no further than the smallest square, and is undefined with no way in it. */
export function wayBy(w: World, i: number, x: number, y: number): [number, number] | undefined {
  const b = w.bodies, found = nearSteps(w, b.x[i], b.y[i], x, y, NEAR_WAYS[0]);
  return found && stepOn(w, ...found);
}

/** Is there a way on foot from a to b, however long, round the room's rock, the walls that stop a wizard now, and the lines `shut` [x1, y1, x2, y2]? It may look over the whole room: not for every tick. */
export function onFoot(w: World, ax: number, ay: number, bx: number, by: number, shut: readonly (readonly [number, number, number, number])[] = []): boolean {
  const d = w.dims, nb = terrainRock(w).slice(), wl = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) if (solidWall(wl.type[k]) || isEnemyGlass(w, k)) markRock(w, nb, 0, 0, 0, d.gw, d.gh, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
  for (const [x1, y1, x2, y2] of shut) markRock(w, nb, 0, 0, 0, d.gw, d.gh, x1, y1, x2, y2);
  const from = gridY(w, ay) * d.gw + gridX(w, ax), gx = gridX(w, bx), gy = gridY(w, by), todo = new Int32Array(d.gw * d.gh);
  let end = 1;
  todo[0] = from; nb[from] = ROCK; // (a cell seen is marked like rock)
  for (let at = 0; at < end; at++) {
    const c = todo[at], cx = c % d.gw, cy = (c - cx) / d.gw;
    if (Math.abs(cx - gx) <= 1 && Math.abs(cy - gy) <= 1) return true; // (somebody close to a wall stands on a cell marked as the wall's)
    for (let q = 0; q < 4; q++) {
      const nx = cx + NBX[q], ny = cy + NBY[q], n = ny * d.gw + nx;
      if (nx < 0 || ny < 0 || nx >= d.gw || ny >= d.gh || nb[n] === ROCK) continue;
      nb[n] = ROCK; todo[end++] = n;
    }
  }
  return false;
}

/** Enemy `i`'s cell in seat `seat`'s window, or -1 when it stands outside the window. */
function winCell(w: World, i: number, seat: number): number {
  const n = w.nav, lx = gridX(w, w.bodies.x[i]) - n.origin[seat * 2], ly = gridY(w, w.bodies.y[i]) - n.origin[seat * 2 + 1];
  return lx < 0 || ly < 0 || lx >= n.win[0] || ly >= n.win[1] ? -1 : ly * n.win[0] + lx;
}

/** Enemy `i`'s way to a seat's wizard (route): on the field, walled off inside the window, or not in the window. */
export const ROUTE = { way: 0, cut: 1, away: 2 } as const;
// away has no field to follow: the enemy walks straight at the wizard and never batters (enemies.ts reads cutOff only)
export function route(w: World, i: number, seat: number): number {
  if (seat < 0 || seat >= MAX_SEATS) return ROUTE.away;
  const c = winCell(w, i, seat);
  if (c < 0) return ROUTE.away;
  // Its own cell can be blocked just from standing against a wall: walled off only if no neighbour has a way either.
  const GW = w.nav.win[0], GH = w.nav.win[1], f = w.nav.field, base = seat * GW * GH, cx = c % GW, cy = (c - cx) / GW;
  const gx = w.nav.origin[seat * 2] + cx, gy = w.nav.origin[seat * 2 + 1] + cy;
  let away = false;
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const nx = cx + ox, ny = cy + oy;
    if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) { // past the edge: away if the grid goes on there
      if (gx + ox >= 0 && gy + oy >= 0 && gx + ox < w.dims.gw && gy + oy < w.dims.gh) away = true;
      continue;
    }
    const v = f[base + ny * GW + nx];
    if (v < OUT) return ROUTE.way;
    if (v === OUT) away = true;
  }
  return away ? ROUTE.away : ROUTE.cut;
}

/** Is (x, y) open, dry ground with a way on foot to that seat's wizard, as far off as the field reaches? */
export function canStand(w: World, x: number, y: number, seat: number): boolean {
  if (Math.abs(x) >= w.dims.w / 2 || Math.abs(y) >= w.dims.h / 2 || wadeAt(w, x, y)) return false;
  const n = w.nav, lx = gridX(w, x) - n.origin[seat * 2], ly = gridY(w, y) - n.origin[seat * 2 + 1], [GW, GH] = n.win;
  return lx >= 0 && ly >= 0 && lx < GW && ly < GH && n.field[seat * GW * GH + ly * GW + lx] < OUT;
}

/** The way on foot from (x, y) to near that seat's wizard, half a u at a time, down the field that enemies walk by. */
export function wayFrom(w: World, seat: number, x: number, y: number): { x: number; y: number }[] {
  const n = w.nav, [GW, GH] = n.win, ox = n.origin[seat * 2], oy = n.origin[seat * 2 + 1], base = seat * GW * GH, out = [{ x, y }];
  let cx = gridX(w, x) - ox, cy = gridY(w, y) - oy;
  for (let q = 0; q < GW + GH; q++) {
    let bx = cx, by = cy;
    for (let k = 0; k < 8; k++) {
      const nx = cx + NBX[k], ny = cy + NBY[k];
      if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && n.field[base + ny * GW + nx] < n.field[base + by * GW + bx]) { bx = nx; by = ny; }
    }
    if (bx === cx && by === cy) break;
    cx = bx; cy = by;
    const c = (cy + oy) * w.dims.gw + cx + ox;
    out.push({ x: centreX(w, c), y: centreY(w, c) });
  }
  return out;
}

/** No way round to that seat's wizard: walls close it off inside the window (enemies then break through, enemies.ts). */
export const cutOff = (w: World, i: number, seat: number): boolean => route(w, i, seat) === ROUTE.cut;

/** Is there a way on foot from enemy `i` to that seat's wizard, as far off as the field reaches? */
export const hasWay = (w: World, i: number, seat: number): boolean => route(w, i, seat) === ROUTE.way;

/**
 * Is enemy `i`'s way to that seat's wizard through a barrier it's standing at? Its cell, or a cell next to it that
 * leads closer, is a barrier cell: the field chose breaking through over going round (enemies.ts then batters it).
 */
export function atBarrier(w: World, i: number, seat: number): boolean {
  if (seat < 0 || seat >= MAX_SEATS) return false;
  const c = winCell(w, i, seat);
  if (c < 0) return false;
  const GW = w.nav.win[0], GH = w.nav.win[1], f = w.nav.field, base = seat * GW * GH, nb = w.nav.blocked;
  if (nb[base + c] === BARRIER) return true;
  const cx = c % GW, cy = (c - cx) / GW;
  // (a big one is stopped by a door farther off than the next cell)
  const far = w.post ? Math.max(1, Math.ceil(w.bodies.r[i] / CELL)) : 1;
  for (let q = 0; q < 8 * far; q++) {
    const n = 1 + (q >> 3), nx = cx + NBX[q & 7] * n, ny = cy + NBY[q & 7] * n;
    if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
    const nc = ny * GW + nx;
    if (nb[base + nc] === BARRIER && f[base + nc] < f[base + c] && f[base + nc] < OUT) return true;
  }
  return false;
}

/** How near rock counts as touching it, u: collision (walls.ts) leaves a body exactly at its edge. */
const TOUCH = 0.05;
/**
 * The unit direction (ux, uy) for body `i`, turned along any rock it touches and would press into: a wide body's line
 * past a corner can cut through it, and it would lean on the wall. Into a wall head on, it stays as it is.
 * (Players' barriers don't count: those it breaks.) why: code/2026-12-23-look-round-the-wall
 */
function slide(w: World, i: number, ux: number, uy: number): [number, number] {
  const b = w.bodies, tr = w.terrain, wl = w.walls, x = b.x[i], y = b.y[i], reach = b.r[i] + STRUCT.wallThickness + TOUCH;
  let vx = ux, vy = uy;
  const off = (x1: number, y1: number, x2: number, y2: number): void => {
    const t = segT(x, y, x1, y1, x2, y2), nx = x - (x1 + (x2 - x1) * t), ny = y - (y1 + (y2 - y1) * t), n = len(nx, ny);
    if (n < 1e-6 || n > reach) return;
    const into = (vx * nx + vy * ny) / n;
    if (into < 0) { vx -= (into * nx) / n; vy -= (into * ny) / n; }
  };
  for (let q = 0, n = terrainNear(tr, x, y, reach); q < n; q++) { const k = tr.out[q]; off(tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k]); }
  for (let k = 0; k < MAX_WALLS; k++) if (solidWall(wl.type[k])) off(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
  const v = len(vx, vy);
  return v < 0.2 ? [ux, uy] : [vx / v, vy / v];
}

/** How far ahead an enemy with no field looks for the room's rock before it walks straight on, u. */
const LOOK = 4;
/** Cells each way from itself that it searches for a way round (a patch 24 u across). */
const ROUND = 24;
/** Cells nearer the target that the way out of a patch must end, to be taken. */
const GAIN = 12;
// Scratch for wayRound (not state: it follows from the room's rock and two positions, and is used up at once).
const PATCH = 2 * ROUND + 1;
const patchField = new Int32Array(PATCH * PATCH), patchRock = new Uint8Array(PATCH * PATCH), patchPath = new Int32Array(PATCH * PATCH);
// The ways out found lately, kept outside state like the rock marks: each follows from the rock grid and the two
// cells alone, so a goblin that stays in its cell floods its patch once, and a restored world finds the same ways.
const WAYS_OUT_KEPT = 509;
const waysOut: { rock: Uint8Array; key: number; path: Int32Array }[] = [];

/** Does a cast wall or a glass that stops body `i` reach into the box x0..x1, y0..y1? */
function walledIn(w: World, i: number, x0: number, y0: number, x1: number, y1: number): boolean {
  const wl = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!solidWall(wl.type[k]) && !(isField(w, k) && w.bodies.team[i] !== fieldTeam(w, k))) continue;
    if (Math.max(wl.x1[k], wl.x2[k]) >= x0 && Math.min(wl.x1[k], wl.x2[k]) <= x1 && Math.max(wl.y1[k], wl.y2[k]) >= y0 && Math.min(wl.y1[k], wl.y2[k]) <= y1) return true;
  }
  return false;
}

/**
 * The way round the room's rock for enemy `i`, which has no field to (tx, ty): the spot to head for, or undefined to
 * walk straight (nothing stands within LOOK, or the patch has no way out). It floods the patch of grid about itself
 * and picks the cell where leaving it (or reaching the target in it) makes the shortest walk, counting the rest as a
 * straight line. A trap wider than the patch still holds it. Beside a cast wall or a glass it walks straight, as the
 * patch knows only the room's rock and would take it round one that is there to hold it. why: code/2026-12-25-way-round-without-a-field
 */
function wayRound(w: World, i: number, tx: number, ty: number): [number, number] | undefined {
  const b = w.bodies, x = b.x[i], y = b.y[i], d = len(tx - x, ty - y), ahead = Math.min(1, LOOK / d);
  const lim = STRUCT.wallThickness + b.r[i];
  if (clearRock(w, x, y, x + (tx - x) * ahead, y + (ty - y) * ahead, lim)) return undefined;
  if (walledIn(w, i, x - ROUND * CELL, y - ROUND * CELL, x + ROUND * CELL, y + ROUND * CELL)) return undefined;
  const path = wayOut(w, gridX(w, x), gridY(w, y), gridX(w, tx), gridY(w, ty));
  if (!path.length) return undefined;
  // the farthest cell of the way in clear view of the enemy
  let k = 0;
  while (k < path.length - 1 && !clearRock(w, x, y, centreX(w, path[k]), centreY(w, path[k]), lim)) k++;
  return [centreX(w, path[k]), centreY(w, path[k])];
}

/**
 * The cells of the way out of the patch about cell (cx, cy) towards cell (tx, ty), farthest first; empty when there is
 * none worth taking.
 */
function wayOut(w: World, cx: number, cy: number, tx: number, ty: number): Int32Array {
  const gw = w.dims.gw, gh = w.dims.gh, rock = terrainRock(w), key = (cy * gw + cx) * gw * gh + ty * gw + tx;
  const slot = key % WAYS_OUT_KEPT, seen = waysOut[slot];
  if (seen && seen.rock === rock && seen.key === key) return seen.path;
  const path = floodPatch(w, rock, cx, cy, tx, ty);
  waysOut[slot] = { rock, key, path };
  return path;
}

function floodPatch(w: World, rock: Uint8Array, cx: number, cy: number, tx: number, ty: number): Int32Array {
  const gw = w.dims.gw, gh = w.dims.gh, pw = Math.min(PATCH, gw), ph = Math.min(PATCH, gh), none = new Int32Array(0);
  const ox = Math.max(0, Math.min(gw - pw, cx - ROUND)), oy = Math.max(0, Math.min(gh - ph, cy - ROUND));
  for (let ly = 0; ly < ph; ly++) patchRock.set(rock.subarray((oy + ly) * gw + ox, (oy + ly) * gw + ox + pw), ly * pw);
  const start = (cy - oy) * pw + cx - ox;
  dijkstra(patchField, patchRock, 0, pw, ph, start);
  workAdd('nav.round', pw * ph);
  const gx = tx - ox, gy = ty - oy;
  let best = -1, cost = INF;
  for (let c = 0; c < pw * ph; c++) {
    if (patchField[c] >= INF) continue;
    const lx = c % pw, ly = (c - lx) / pw;
    const exit = (lx === 0 && ox > 0) || (ly === 0 && oy > 0) || (lx === pw - 1 && ox + pw < gw) || (ly === ph - 1 && oy + ph < gh);
    if (!exit && !(lx === gx && ly === gy)) continue;
    const all = patchField[c] + 10 * len(gx - lx, gy - ly);
    if (all < cost) { cost = all; best = c; }
  }
  if (best < 0 || best === start) return none;
  // A way out that ends no nearer is no way round: taking it, he turns back at the next cell and twitches on the spot
  const blx = best % pw, bly = (best - blx) / pw;
  if (len(gx - blx, gy - bly) > len(gx - (cx - ox), gy - (cy - oy)) - GAIN && !(blx === gx && bly === gy)) return none;
  // back down the flood to the start
  let n = 0;
  for (let c = best; c !== start;) {
    const lx = c % pw, ly = (c - lx) / pw;
    patchPath[n++] = (oy + ly) * gw + ox + lx;
    let next = c;
    for (let q = 0; q < 8; q++) {
      const nx = lx + NBX[q], ny = ly + NBY[q];
      if (nx < 0 || ny < 0 || nx >= pw || ny >= ph) continue;
      const k = ny * pw + nx;
      if (patchField[k] < patchField[next]) next = k;
    }
    if (next === c) break;
    c = next;
  }
  return patchPath.slice(0, n);
}

/** The unit direction from body `i` to a spot on its way round, turned along the rock it touches. */
function towards(w: World, i: number, x: number, y: number): [number, number, boolean] | undefined {
  const ex = x - w.bodies.x[i], ey = y - w.bodies.y[i], el = len(ex, ey);
  if (el < 1e-6) return undefined;
  const [ux, uy] = slide(w, i, ex / el, ey / el);
  return [ux, uy, true];
}

/**
 * Unit direction for enemy `i` to walk toward (tx, ty), chasing wizard `seat` (its field), and
 * whether it is detouring (detours are walked at 80%).
 */
export function steer(w: World, i: number, tx: number, ty: number, seat: number): [number, number, boolean] {
  const b = w.bodies, x = b.x[i], y = b.y[i];
  const dx = tx - x, dy = ty - y, d = len(dx, dy);
  if (d < 1e-6) return [0, 0, false];
  const straight: [number, number, boolean] = [dx / d, dy / d, false];
  if (seat < 0 || clearWay(w, x, y, tx, ty)) return straight;
  const way = route(w, i, seat);
  if (way === ROUTE.cut) return straight;
  if (way === ROUTE.away) {
    const spot = b.kind[i] === KIND.enemy ? wayRound(w, i, tx, ty) : undefined;
    return (spot && towards(w, i, spot[0], spot[1])) || straight;
  }
  const GW = w.nav.win[0], GH = w.nav.win[1], f = w.nav.field, base = seat * GW * GH;
  const ox = w.nav.origin[seat * 2], oy = w.nav.origin[seat * 2 + 1], gw = w.dims.gw;
  const toGrid = (c: number) => (oy + Math.floor(c / GW)) * gw + ox + (c % GW);
  let c = winCell(w, i, seat), aim = -1;
  // Walk the field downhill up to 8 cells, and head for the farthest one still in clear view
  // (heading for one behind a corner would walk into the wall's end).
  for (let s = 0; s < 8; s++) {
    const cx = c % GW, cy = (c - cx) / GW;
    let best = c;
    for (let q = 0; q < 8; q++) {
      const nx = cx + NBX[q], ny = cy + NBY[q];
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const nc = ny * GW + nx;
      if (f[base + nc] < f[base + best]) best = nc;
    }
    if (best === c) break;
    c = best;
    if (aim < 0 || clearOfWalls(w, x, y, centreX(w, toGrid(c)), centreY(w, toGrid(c)))) aim = c;
  }
  if (aim < 0) aim = c;
  return towards(w, i, centreX(w, toGrid(aim)), centreY(w, toGrid(aim))) ?? straight;
}

/** Unit direction for body `i` to walk toward (tx, ty) round the room's rock with nobody's field to go by, and whether it is detouring (wayRound). */
export function steerRound(w: World, i: number, tx: number, ty: number): [number, number, boolean] {
  const dx = tx - w.bodies.x[i], dy = ty - w.bodies.y[i], d = len(dx, dy);
  if (d < 1e-6) return [0, 0, false];
  const spot = wayRound(w, i, tx, ty);
  return (spot && towards(w, i, spot[0], spot[1])) || [dx / d, dy / d, false];
}
