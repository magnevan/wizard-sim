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
/** The slopes now drawn, to be given back to `withSlopes`. */
export const slopesNow = (): unknown => L;
/** `f` as if those slopes were the ones drawn: a scene still up while the next one is being built. */
export function withSlopes<T>(was: unknown, f: () => T): T { const now = L; L = was as Lie | null; try { return f(); } finally { L = now; } }
export const hasSlopes = (): boolean => !!L;
/** m between two shelves of a land with slopes, whose own edges are all rock (tools/kit/compile.py cliffs); 0 for another. */
export const shelfRise = (): number => (L ? L.rise / UPM : 0);

const ring = new Int32Array(4), part = new Int32Array(4), weigh = new Float64Array(4);
/** Which of a cell's corners hang together, into `part`; and the four corners, round it, into `ring`. */
function cellOf(l: Lie, x: number, z: number): void {
  const fx = Math.min(l.nx - 1.0001, Math.max(0, x / l.G)), fz = Math.min(l.ny - 1.0001, Math.max(0, z / l.G)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * l.nx + i;
  ring[0] = k; ring[1] = k + 1; ring[2] = k + l.nx + 1; ring[3] = k + l.nx;
  weigh[0] = (1 - u) * (1 - v); weigh[1] = u * (1 - v); weigh[2] = u * v; weigh[3] = (1 - u) * v;
  for (let c = 0; c < 4; c++) part[c] = c;
  for (let pass = 0; pass < 3; pass++) for (let c = 0; c < 4; c++) { const d = (c + 1) & 3; if (part[c] !== part[d] && !l.wet[ring[c]] && !l.wet[ring[d]] && (l.shelf[ring[c]] === l.shelf[ring[d]] || Math.abs(l.h[ring[c]] - l.h[ring[d]]) <= l.steep)) part[c] = part[d] = Math.min(part[c], part[d]); }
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
  const h = all > 1e-6 ? sum / all : L.h[ring[at]];
  // (a shelf's rounded tip can lie in a cell none of whose corners is on it: then up or down from its own height)
  return off > L.rise / 2 ? brink(L, x, z, y, h) - y : h - L.shelf[ring[at]];
}
/** The ground at (x, z) lies at `h`, not near the shelf at `y`: `h` if that shelf runs down to it, else (its turf hanging out over a cliff) the height of the shelf's own corners at the brink. */
function brink(l: Lie, x: number, z: number, y: number, h: number): number {
  const i = Math.floor(x / l.G), j = Math.floor(z / l.G); let sum = 0, all = 0, close = Infinity;
  for (let b = Math.max(0, j - 1); b <= Math.min(l.ny - 1, j + 2); b++) for (let a = Math.max(0, i - 1); a <= Math.min(l.nx - 1, i + 2); a++) {
    const k = b * l.nx + a; if (l.wet[k] || Math.abs(l.shelf[k] - y) > l.rise / 2) continue;
    const w = 1 / (0.01 + (a * l.G - x) ** 2 + (b * l.G - z) ** 2) ** 2; sum += l.h[k] * w; all += w; close = Math.min(close, Math.abs(l.h[k] - h));
  }
  if (close === Infinity) return y < h - l.rise * 1.6 ? y : h;   // (the foot of a floor's side, deep down behind the rock, stays there)
  return close > l.steep * 1.2 ? sum / all : h;
}
/**
 * A cliff's own top and foot at (x, z), u: the ground above it and the ground below it there, or where there is none (out over the drop, or in
 * behind the face) at the nearest corners that have it. `h`, `low`: the two shelves it stands between. Into `out`.
 */
export function faceAt(x: number, z: number, h: number, low: number, out: [number, number]): void {
  out[0] = h; out[1] = low; const l = L; if (!l) return;
  cellOf(l, x, z);
  const half = (h + low) / 2, i = Math.floor(x / l.G), j = Math.floor(z / l.G);
  for (const side of [0, 1] as const) {
    const on = (k: number): boolean => !l.wet[k] && l.h[k] > half === !side && Math.abs(l.h[k] - (side ? low : h)) < l.rise * 1.6;
    let sum = 0, all = 0;
    for (let c = 0; c < 4; c++) if (on(ring[c])) { sum += l.h[ring[c]] * weigh[c]; all += weigh[c]; }
    if (all < 1e-3) { sum = all = 0; for (let b = Math.max(0, j - 2); b <= Math.min(l.ny - 1, j + 3); b++) for (let a = Math.max(0, i - 2); a <= Math.min(l.nx - 1, i + 3); a++) { const k = b * l.nx + a; if (on(k)) { const w = 1 / (0.01 + (a * l.G - x) ** 2 + (b * l.G - z) ** 2) ** 2; sum += l.h[k] * w; all += w; } } }
    if (all > 0) out[side] = sum / all;
  }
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
