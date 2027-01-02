/**
 * The sums behind the F8 heat map (heat-map.ts): the squares the picture is cut into, a square's milliseconds out of many noisy
 * timings, and which kind of thing to name on it. No drawing here, so tests can hold it.
 */

/** A square of the picture, as fractions of it from its bottom left (as the graphics card counts). */
export interface Square { x: number; y: number; w: number; h: number }
export interface Grid { cols: number; rows: number; squares: Square[] }

/** About square cells, `cols` across. Square k is column k % cols of row k / cols, rows from the bottom up. */
export function gridOf(width: number, height: number, cols = 16): Grid {
  const rows = Math.max(1, Math.round(height / (width / cols))), squares: Square[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) squares.push({ x: c / cols, y: r / rows, w: 1 / cols, h: 1 / rows });
  return { cols, rows, squares };
}

/** A square's place in whole pixels: neighbours share an edge, so together they cover every pixel once. */
export function pixels(s: Square, width: number, height: number): { x: number; y: number; w: number; h: number } {
  // (the nudge: two sums for one edge can fall on either side of a half)
  const edge = (f: number, of: number) => Math.round(f * of + 1e-6), x = edge(s.x, width), y = edge(s.y, height);
  return { x, y, w: edge(s.x + s.w, width) - x, h: edge(s.y + s.h, height) - y };
}

/** 0 to n - 1 in an order that jumps about, so that a card that slows down as it runs doesn't tint one side of the picture. */
export function scattered(n: number): number[] {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let step = Math.max(1, Math.round(n * 0.382));
  while (gcd(step, n) !== 1) step++;
  return Array.from({ length: n }, (_, i) => (i * step) % n);
}

export function median(xs: readonly number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** The middle timing, which one stutter can't move, and how far off it may be: two standard errors, from the middle distance to it (Infinity from fewer than three). */
export interface Took { ms: number; pm: number }
export function took(xs: readonly number[]): Took {
  const ms = median(xs);
  if (xs.length < 3) return { ms, pm: Infinity };
  return { ms, pm: (2 * 1.253 * 1.483 * median(xs.map((x) => Math.abs(x - ms)))) / Math.sqrt(xs.length) };
}

/**
 * A square's ms out of its rounds. What disturbs the card only ever adds time, for a few timings or for a stretch of them, so the truth
 * lies low among the tries: the value a fifth of the way up gives the same map twice where the middle one doesn't (why: code/2026-12-31-heat-map).
 */
export function low(xs: readonly number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b), i = 0.2 * (s.length - 1), l = Math.floor(i);
  return s[l] + (i - l) * ((s[l + 1] ?? s[l]) - s[l]);
}

/** `ms` less one equal share each (none below nothing), so that they come to `rest` together; as they are when they don't come to more. NaN stays. */
export function level(ms: readonly number[], rest: number): number[] {
  const sum = (by: number) => ms.reduce((a, x) => a + (x - by > 0 ? x - by : 0), 0), real = ms.filter((x) => !Number.isNaN(x));
  if (!(sum(0) > rest)) return ms.map((x) => (x < 0 ? 0 : x));
  let few = 0, many = Math.max(...real);
  for (let i = 0; i < 50; i++) { const by = (few + many) / 2; if (sum(by) > rest) few = by; else many = by; }
  return ms.map((x) => (Number.isNaN(x) ? x : Math.max(0, x - many)));
}

/** `ms` is each square's, `sum` what they came to before they were levelled, `doubt` how far off a typical square may be. */
export interface Holds { ok: boolean; why: null | 'lost' | 'sum' | 'noise'; ms: number[]; sum: number; doubt: number }
/**
 * Each square's ms, and whether they can be shown at all. Together they must come to somewhere near `rest`, what the whole picture costs
 * beyond an empty one (disturbances add to every square, so up to three times as much is taken, more in a very cheap picture, and levelled), and every other round must tell
 * about the same as the rounds between: one square's doubt must be smaller than what a square takes on average. Else a tint would
 * show noise as if it were heat. In a picture so cheap that this asks too much, a doubt well under yellow (a fair share) will do.
 * `why` says which of the two fails, or that too few timings came back; squares that lost theirs count as the others' average.
 */
export function holds(tries: readonly (readonly number[])[], rest: number): Holds {
  const n = tries.length, raw = tries.map(low), got = raw.filter((x) => !Number.isNaN(x)), sum = (got.reduce((a, x) => a + x, 0) * n) / got.length, fair = fairShare(n);
  const apart = median(tries.filter((t) => t.length > 3).map((t) => Math.abs(low(t.filter((_, i) => i % 2)) - low(t.filter((_, i) => !(i % 2))))));
  const doubt = Number.isNaN(apart) ? Infinity : 1.48 * apart;   // (halves of the tries lie twice as far apart as the whole is off; 1.48 from the middle distance to a standard error, doubled)
  const off = sum - rest, why = !(rest > 0) || got.length < 0.9 * n ? 'lost' : off > Math.max(2 * rest, (n * fair) / 3) || -off > Math.max(0.5 * rest, (n * fair) / 8) ? 'sum' : !(doubt <= Math.max(rest / n, fair / 4)) ? 'noise' : null;
  return { ok: !why, why, ms: why ? raw : level(raw, (rest * got.length) / n), sum, doubt };
}

/** How many times to draw the useless work for it to take `want` ms, when `times` of it took `ms`; at most `most`. */
export const enough = (times: number, ms: number, want: number, most: number): number => Math.min(most, Math.max(1, ms > 0 ? Math.ceil((times * want) / ms) : most));

/**
 * Pixels one triangle covers where `edges` of them run through each pixel on average. Each triangle draws its own three edges, so one
 * with sides of s pixels draws about 2.7 s of them (a line paints a pixel per step along its longer way) on 0.43 s² pixels.
 */
export const triangleSize = (edges: number): number => 17 / (edges * edges);
/** How red a triangle of so many pixels is, 0 to 1: blue from 400 pixels, red from 4 down, even steps between by how many times smaller. */
export const intricate = (size: number): number => Math.max(0, Math.min(1, 1 - Math.log(size / 4) / Math.log(100)));

/** The mean of `n` in a box of `2 r + 1` pixels round each pixel (less of it at the picture's edge). */
export function blurred(n: ArrayLike<number>, width: number, height: number, r: number): Float32Array {
  const out = new Float32Array(width * height), col = new Float64Array(width);
  for (let y = 0; y <= Math.min(r, height - 1); y++) for (let x = 0; x < width; x++) col[x] += n[y * width + x];
  for (let y = 0; y < height; y++) {
    const rows = Math.min(height - 1, y + r) - Math.max(0, y - r) + 1;
    let sum = 0; for (let x = 0; x <= Math.min(r, width - 1); x++) sum += col[x];
    for (let x = 0; x < width; x++) {
      out[y * width + x] = sum / rows / (Math.min(width - 1, x + r) - Math.max(0, x - r) + 1);
      if (x + r + 1 < width) sum += col[x + r + 1];
      if (x - r >= 0) sum -= col[x - r];
    }
    for (let x = 0; x < width; x++) { if (y + r + 1 < height) col[x] += n[(y + r + 1) * width + x]; if (y - r >= 0) col[x] -= n[(y - r) * width + x]; }
  }
  return out;
}

/** What one square may take if a whole picture of them is to take 1/60 s. */
export const fairShare = (squares: number): number => 1000 / 60 / squares;

/** Where the tint is all red (ms): three fair shares, or, in a picture so slow that most of it would be, what only its dearest twentieth takes. */
export function redFrom(ms: readonly number[]): number {
  const s = ms.filter((x) => x > 0).sort((a, b) => a - b);
  return Math.max(3 * fairShare(ms.length), s[Math.floor(s.length * 0.95)] ?? 0);
}

/** The tint over a square that takes `part` of what is all red: none at nothing, yellow at a third, red from 1. RGBA, 0 to 255. */
export function tint(part: number): [number, number, number, number] {
  const s = Number.isFinite(part) ? Math.max(0, Math.min(3, part * 3)) : 0, hot = Math.max(0, (s - 1) / 2);
  return [255, Math.round(215 * (1 - hot)), Math.round(40 * (1 - hot)), Math.round(255 * (s < 1 ? 0.42 * s : 0.42 + 0.26 * hot))];
}

/** A kind of thing in a square: how much of what is painted there is its, and (once timed) what the square saves without it. */
export interface Part { kind: string; share: number; saves?: Took }
/**
 * The kind to name on a square. The one whose absence saves most, when the saving is clear of the noise and at least a fifth of the
 * square; else the one that paints most there (what hides something as dear saves nothing when it goes), marked as not sure.
 */
export function blame(ms: number, parts: readonly Part[]): { kind: string; saves: number | null } | null {
  const sure = parts.filter((p) => p.saves && p.saves.ms > p.saves.pm && p.saves.ms >= 0.2 * ms).sort((a, b) => b.saves!.ms - a.saves!.ms)[0];
  if (sure) return { kind: sure.kind, saves: sure.saves!.ms };
  const most = [...parts].sort((a, b) => b.share - a.share)[0];
  return most ? { kind: most.kind, saves: null } : null;
}

/** The `n` dearest squares, no two of them touching (one waterfall shouldn't take every place on the list). */
export function worst(ms: readonly number[], grid: Grid, n: number): number[] {
  const out: number[] = [], col = (k: number) => k % grid.cols, row = (k: number) => Math.floor(k / grid.cols);
  for (const k of ms.map((_, i) => i).filter((i) => ms[i] > 0).sort((a, b) => ms[b] - ms[a])) {
    if (out.length >= n) break;
    if (!out.some((o) => Math.abs(col(o) - col(k)) <= 1 && Math.abs(row(o) - row(k)) <= 1)) out.push(k);
  }
  return out;
}
