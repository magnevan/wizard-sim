/** The way out of a mine that comes down (sim mine.ts), for a script that can't read its plan: how far it is from anywhere in it, past what blocks it, and where to step or shoot next. */
import { PLACES, mineBlock, pieceWalls, type World } from '../../packages/sim/src';
import { inRooms } from '../../packages/sim/src/set-piece';

/** u a cell is wide, and what each health of a block counts for, in u of walking. */
const CELL = 0.5, COSTS = 0.15;
interface Field { x0: number; y0: number; w: number; h: number; far: Float64Array; to: Int32Array; into: Int8Array }
const fields = new Map<string, Field>();

function fieldOf(w: World): Field {
  const f = w.mine!.fight, way = f.mine!, shut = way.blocks.map((_, k) => mineBlock(w, k).whole > 0), key = `${f.id} ${shut.map(Number).join('')}`, had = fields.get(key);
  if (had) return had;
  const x0 = Math.min(...f.rooms!.map((r) => r.from[0])), y0 = Math.min(...f.rooms!.map((r) => r.from[1])), W = Math.ceil((Math.max(...f.rooms!.map((r) => r.to[0])) - x0) / CELL), H = Math.ceil((Math.max(...f.rooms!.map((r) => r.to[1])) - y0) / CELL);
  const q: Field = { x0, y0, w: W, h: H, far: new Float64Array(W * H).fill(Infinity), to: new Int32Array(W * H).fill(-1), into: new Int8Array(W * H).fill(-1) }, walls = pieceWalls(f), free = new Uint8Array(W * H), cost = new Float64Array(W * H).fill(1);
  const off = (x: number, y: number, [x1, y1, x2, y2]: readonly number[]): number => { const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2, t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / l2)); return Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1)); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = x0 + (i + 0.5) * CELL, y = y0 + (j + 0.5) * CELL, c = j * W + i;
    free[c] = +(inRooms(f.rooms!, x, y) && walls.every((l) => off(x, y, l) > 0.85));
    way.blocks.forEach(({ holds, at: [x1, y1, x2, y2] }, k) => { if (shut[k] && x > x1 - 0.5 && x < x2 + 0.5 && y > y1 && y < y2) { cost[c] = (COSTS * holds) / ((x2 - x1 + 1) / CELL) + 1; q.into[c] = k; } });
  }
  // (from the way out back to everywhere, nearest first)
  const open: number[] = [];
  for (let c = 0; c < W * H; c++) if (free[c] && x0 + ((c % W) + 0.5) * CELL > way.out + 1) { q.far[c] = 0; open.push(c); }
  while (open.length) {
    let n = 0; for (let k = 1; k < open.length; k++) if (q.far[open[k]] < q.far[open[n]]) n = k;
    const c = open[n]; open[n] = open[open.length - 1]; open.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const i = (c % W) + dx, j = Math.floor(c / W) + dy, e = j * W + i;
      if (i < 0 || j < 0 || i >= W || j >= H || !free[e]) continue;
      const d = q.far[c] + Math.hypot(dx, dy) * CELL * cost[c];
      if (d < q.far[e] - 1e-9) { if (q.far[e] === Infinity) open.push(e); q.far[e] = d; q.to[e] = c; }
    }
  }
  fields.set(key, q);
  return q;
}
function cellAt(w: World, q: Field, x: number, y: number): number {
  const [px, py] = PLACES[w.mine!.fight.place], i = Math.floor((x - px - q.x0) / CELL), j = Math.floor((y - py - q.y0) / CELL);
  for (let r = 0; r < 4; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < q.w && b < q.h && q.far[b * q.w + a] < Infinity) return b * q.w + a; }
  return -1;
}
/** u to the way out from here, with what has to be broken on the way. */
export function mineFar(w: World, x: number, y: number): number { const q = fieldOf(w), c = cellAt(w, q, x, y); return c < 0 ? 200 : q.far[c]; }
/** Where to go next, and, when a block is what comes next on that way, which one. `far`: look some way on for one, or only step by step. */
export function mineStep(w: World, x: number, y: number, far = true): { x: number; y: number; breaks: number } | null {
  const q = fieldOf(w), [px, py] = PLACES[w.mine!.fight.place], at = (c: number): [number, number] => [px + q.x0 + ((c % q.w) + 0.5) * CELL, py + q.y0 + (Math.floor(c / q.w) + 0.5) * CELL];
  let c = cellAt(w, q, x, y), step = -1;
  if (c < 0) return null;
  for (let n = 0; n < (far ? 14 : 4); n++) {
    if (q.into[c] >= 0) { const [x1, y1, , y2] = w.mine!.fight.mine!.blocks[q.into[c]].at; return { x: px + x1, y: Math.max(py + y1 + 0.8, Math.min(py + y2 - 0.8, y)), breaks: q.into[c] }; }
    if (n === 3) step = c;
    if (q.to[c] < 0) break;
    c = q.to[c];
  }
  const [gx, gy] = at(step < 0 ? c : step);
  // (at the way out already: on, to the right)
  return Math.hypot(gx - x, gy - y) < 0.6 ? { x: x + 2, y, breaks: -1 } : { x: gx, y: gy, breaks: -1 };
}

/** The ways that aren't the shortest in each fight's mine, corner by corner, the fight's own u: round by the light (`long`), into the pocket and out again (`pocket`), or one after the other (`both`). */
const DETOURS: Readonly<Record<string, Readonly<Record<'long' | 'pocket', readonly (readonly [number, number])[]>>>> = { 'out-of-the-mine': { long: [[13, 9], [13, -33], [48, -33], [59, -33], [59, 10]], pocket: [[-13.5, 9], [-13.5, -14.5], [-13.5, 9]] } };
export function mineDetour(w: World, which: 'long' | 'pocket' | 'both'): [number, number][] { const { id, place } = w.mine!.fight, [px, py] = PLACES[place], d = DETOURS[id]; return (!d ? [] : which === 'both' ? [...d.pocket, ...d.long] : d[which]).map(([x, y]) => [px + x, py + y]); }
