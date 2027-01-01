/**
 * The walls of an indoor place, laid from its room's own rock (the barrow's and the lobby's). A wall is as tall as it can be without
 * hiding the floor behind it from the camera, so the near side of every room is a low edge and the far side stands.
 * why: code/2026-12-28-walls-cut-for-the-camera
 */
import * as THREE from 'three';
import { CELL, type RoomDef } from '@wizard-sim/sim';

/** u: a wall's full height where a place names none, and its least; how much of its height a wall may have for each u it stands south of a floor; a pillar's height. */
export const TALL = 3.6, LOW = 1, PILLAR = 2.4;
const RISE = 0.95;
/** Cells of a wall's top that show as stone, from the floor outward. */
const RIM = 2;
/** Share of its own colour that stone gives off, so that no side of it is black in a lit room. */
export const GLOW = 0.12;
/** Cells to each side that a wall's height is evened out over. */
const EVEN = 2;
/** The blocks a wall is laid of, u long and high. */
const BLOCK = { long: 2, high: 0.9 };
/** The cut top of the rock, and the stone. */
export const CUT = 0x141218, STONE = 0x8d8478, SLAB = 0xb0a48f;

/** The rock's height at every cell, 0 on floor. */
export function wallHeights(def: RoomDef, tall = TALL): Float32Array {
  const rows = def.terrain, gw = rows[0].length, out = new Float32Array(rows.length * gw), pillars = def.markers.filter((m) => m.id.startsWith('pillar-'));
  for (let cx = 0; cx < gw; cx++) {
    let off = Infinity;   // u of rock north of here before the next floor
    for (let cy = 0; cy < rows.length; cy++) {
      if (rows[cy][cx] !== '#') { off = 0; continue; }
      const x = (cx + 0.5) * CELL - def.w / 2, y = (cy + 0.5) * CELL - def.h / 2;
      out[cy * gw + cx] = pillars.some((m) => Math.abs(m.x - x) < 2 && Math.abs(m.y - y) < 2) ? PILLAR : off < 1.5 ? LOW : Math.min(tall, Math.max(LOW, off * RISE));
      off += CELL;
    }
  }
  // each as low as the lowest of its neighbours to the east and west, so that a cut corner steps down evenly and never hides more
  const low = out.slice();
  for (let cy = 0; cy < rows.length; cy++) for (let cx = 0; cx < gw; cx++) for (let d = -EVEN; d <= EVEN; d++) { const q = out[cy * gw + cx + d], at = cy * gw + cx; if (cx + d >= 0 && cx + d < gw && q > 0 && q !== PILLAR && low[at] !== PILLAR) low[at] = low[at] && Math.min(low[at], q); }
  return low;
}

/** Quads with a normal and a colour each, gathered into one geometry. */
export class Quads {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly col: number[] = []; readonly index: number[] = [];
  add(p: readonly (readonly [number, number, number])[], n: readonly [number, number, number], shade: number): void {
    const at = this.pos.length / 3;
    for (const v of p) { this.pos.push(...v); this.nor.push(...n); this.col.push(shade, shade, shade); }
    this.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  build(): THREE.BufferGeometry {
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
      .setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)).setIndex(this.index);
  }
}
const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** A soft round light, to lay on things. */
export const flame = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 64;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.42)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};

/** Lays the walls into `faces` (the side of a wall that looks on a spot goes to that spot's), what is cut through into `tops`, and a lid over every cell of floor into `cover`. Gives the walls' height at a cell. */
export function layWalls(def: RoomDef, faces: (x: number, y: number) => Quads, tops: Quads, cover?: (x: number, y: number) => Quads, tall = TALL): (cx: number, cy: number) => number {
  const rows = def.terrain, gw = rows[0].length, gh = rows.length, h = wallHeights(def, tall), high = (cx: number, cy: number): number => (cx < 0 || cy < 0 || cx >= gw || cy >= gh ? tall : h[cy * gw + cx]);
  const X = (cx: number): number => cx * CELL - def.w / 2, Y = (cy: number): number => cy * CELL - def.h / 2;
  /** One upright strip of wall from `lo` to `hi`, in courses of blocks: `u` is how far along the wall it is. */
  const strip = (q: Quads, a: [number, number], b: [number, number], n: [number, number, number], lo: number, hi: number, u: number): void => {
    for (let c = Math.floor(lo / BLOCK.high); c * BLOCK.high < hi - 1e-3; c++) {
      const y0 = Math.max(lo, c * BLOCK.high), y1 = Math.min(hi, (c + 1) * BLOCK.high), along = (u + (c % 2 ? BLOCK.long / 2 : 0)) / BLOCK.long, block = Math.floor(along), shade = 0.72 + 0.4 * hash(block + a[1] * 0.01, c);
      // a dark joint under each course, and one at a block's end
      const joint = along - block < CELL / BLOCK.long - 1e-3;
      q.add([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y0 + 0.07, b[1]], [a[0], y0 + 0.07, a[1]]], n, 0.3);
      q.add([[a[0], y0 + 0.07, a[1]], [b[0], y0 + 0.07, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], n, shade);
      if (joint) { const e = 0.14, m: [number, number] = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e], o = 0.004; q.add([[a[0] + n[0] * o, y0, a[1] + n[2] * o], [m[0] + n[0] * o, y0, m[1] + n[2] * o], [m[0] + n[0] * o, y1, m[1] + n[2] * o], [a[0] + n[0] * o, y1, a[1] + n[2] * o]], n, 0.3); }
    }
  };
  const floorNear = (cx: number, cy: number): boolean => { for (let dy = -RIM; dy <= RIM; dy++) for (let dx = -RIM; dx <= RIM; dx++) if (!high(cx + dx, cy + dy)) return true; return false; };
  for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
    const own = high(cx, cy), x0 = X(cx), x1 = X(cx + 1), y0 = Y(cy), y1 = Y(cy + 1);
    if (!own) {
      const q = cover?.((x0 + x1) / 2, (y0 + y1) / 2);
      q?.add([[x0, 0.06, y1], [x1, 0.06, y1], [x1, 0.06, y0], [x0, 0.06, y0]], [0, 1, 0], 1);
      continue;
    }
    // (the top of a wall is stone as far as a wall is thick, and the rock behind it black)
    const mid = [(x0 + x1) / 2, (y0 + y1) / 2] as const, rim = own === PILLAR || floorNear(cx, cy);
    (rim ? faces(...mid) : tops).add([[x0, own, y1], [x1, own, y1], [x1, own, y0], [x0, own, y0]], [0, 1, 0], rim ? 0.62 : 1);
    // the sides that stand over what is beside them; those over other rock are cut too, and black
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
      const by = high(cx + dx, cy + dy);
      if (by >= own) continue;
      const a: [number, number] = dy > 0 ? [x0, y1] : dy < 0 ? [x1, y0] : dx > 0 ? [x1, y1] : [x0, y0], b: [number, number] = dy > 0 ? [x1, y1] : dy < 0 ? [x0, y0] : dx > 0 ? [x1, y0] : [x0, y1];
      if (by > 0) { (rim ? faces(...mid) : tops).add([[a[0], by, a[1]], [b[0], by, b[1]], [b[0], own, b[1]], [a[0], own, a[1]]], [dx, 0, dy], rim ? 0.5 : 1); continue; }
      strip(faces((x0 + x1) / 2 + dx * CELL, (y0 + y1) / 2 + dy * CELL), a, b, [dx, 0, dy], 0, own, dy ? x0 : y0);
    }
  }
  // the rock goes on past the map's edge
  const e = 60, w2 = def.w / 2, h2 = def.h / 2;
  for (const [x0, y0, x1, y1] of [[-w2 - e, -h2 - e, w2 + e, -h2], [-w2 - e, h2, w2 + e, h2 + e], [-w2 - e, -h2, -w2, h2], [w2, -h2, w2 + e, h2]]) tops.add([[x0, tall, y1], [x1, tall, y1], [x1, tall, y0], [x0, tall, y0]], [0, 1, 0], 1);
  return high;
}
