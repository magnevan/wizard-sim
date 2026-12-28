/**
 * The lie of a generated land over its shelves (kit data `slopes`, from tools/wilds/region-scene.mjs). The sim's floors are level shelves; where
 * two of them meet no steeper than `steep` no edge parts them, and the ground is drawn as one slope from the true height at every corner. The same
 * rule decides in tools/kit/slopes.py where the sim has a wall, so change both. No Three.js here. why: code/2026-12-28-slopes-between-shelves
 */
const UPM = 1 / 0.6;
export interface SlopesDoc { /** m between shelves; m between two corners from which it is a cliff */ step: number; steep: number; /** base64: int16, hundredths of a metre at every corner */ h: string; /** base64: a bit a corner, under water */ water: string }
interface Lie { nx: number; ny: number; G: number; steep: number; /** u between shelves */ rise: number; /** u */ h: Float32Array; shelf: Float32Array; wet: Uint8Array }
let L: Lie | null = null;
const bytes = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** The land now drawn: `G` u between corners, `size` u across and down. Null for one without slopes. */
export function setSlopes(doc: SlopesDoc | undefined, G = 2, size: readonly [number, number] = [0, 0]): void {
  if (!doc) { L = null; return; }
  const nx = Math.round(size[0] / G) + 1, ny = Math.round(size[1] / G) + 1, raw = bytes(doc.h), v = new DataView(raw.buffer), bits = bytes(doc.water), n = nx * ny;
  const h = new Float32Array(n), shelf = new Float32Array(n), wet = new Uint8Array(n);
  for (let k = 0; k < n; k++) { const m = v.getInt16(k * 2, true) / 100; h[k] = m * UPM; shelf[k] = Math.round(m / doc.step) * doc.step * UPM; wet[k] = (bits[k >> 3] >> (k & 7)) & 1; }
  L = { nx, ny, G, steep: (doc.steep + 0.006) * UPM, rise: doc.step * UPM, h, shelf, wet };
}
export const hasSlopes = (): boolean => !!L;

const ring = new Int32Array(4), part = new Int32Array(4), weigh = new Float64Array(4);
/** Which of a cell's corners hang together, into `part`; and the four corners, round it, into `ring`. */
function cellOf(l: Lie, x: number, z: number): void {
  const fx = Math.min(l.nx - 1.0001, Math.max(0, x / l.G)), fz = Math.min(l.ny - 1.0001, Math.max(0, z / l.G)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * l.nx + i;
  ring[0] = k; ring[1] = k + 1; ring[2] = k + l.nx + 1; ring[3] = k + l.nx;
  weigh[0] = (1 - u) * (1 - v); weigh[1] = u * (1 - v); weigh[2] = u * v; weigh[3] = (1 - u) * v;
  for (let c = 0; c < 4; c++) part[c] = c;
  for (let pass = 0; pass < 3; pass++) for (let c = 0; c < 4; c++) { const d = (c + 1) & 3; if (part[c] !== part[d] && !l.wet[ring[c]] && !l.wet[ring[d]] && Math.abs(l.h[ring[c]] - l.h[ring[d]]) <= l.steep) part[c] = part[d] = Math.min(part[c], part[d]); }
}
/** How far (u) the ground at (x, z) lies over the shelf at height `y` (u; of the shelves there, the nearest to it): 0 on water, and where nothing slopes. */
export function lieOver(x: number, z: number, y: number): number {
  if (!L) return 0;
  cellOf(L, x, z);
  let at = -1, off = Infinity;
  for (let c = 0; c < 4; c++) { const d = Math.abs(L.shelf[ring[c]] - y) - weigh[c] * 1e-3 + (L.wet[ring[c]] ? 1e-2 : 0); if (d < off) { off = d; at = c; } }
  if (L.wet[ring[at]]) return 0;
  let sum = 0, all = 0;
  for (let c = 0; c < 4; c++) if (part[c] === part[at]) { sum += L.h[ring[c]] * weigh[c]; all += weigh[c]; }
  // (a shelf's rounded tip can lie in a cell none of whose corners is on it: then up or down from its own height)
  return (all > 1e-6 ? sum / all : L.h[ring[at]]) - (off > L.rise / 2 ? y : L.shelf[ring[at]]);
}
/** Does the ground run from the shelf at `a` to the one at `b` (m) near (x, z) and (x2, z2) without a cliff? */
export function joinedAt(x: number, z: number, x2: number, z2: number, a: number, b: number): boolean {
  const l = L; if (!l) return false;
  return [0, 0.5, 1].some((t) => {
    cellOf(l, x + (x2 - x) * t, z + (z2 - z) * t);
    if (part.every((p) => p === 0)) return true;   // (all of it one slope: the shelves' line is rounded off, and can run a little past the corners it parts)
    for (let c = 0; c < 4; c++) if (!l.wet[ring[c]] && Math.abs(l.shelf[ring[c]] - a * UPM) < 0.02) for (let d = 0; d < 4; d++) if (part[d] === part[c] && !l.wet[ring[d]] && Math.abs(l.shelf[ring[d]] - b * UPM) < 0.02) return true;
    return false;
  });
}
