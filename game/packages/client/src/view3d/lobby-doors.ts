/**
 * The frames round the lobby's small doors: each was carried here on its sledge from the place seen through it, and is built as they build
 * there. The great door, which takes any place, is the hall's own. Sim u, z up. why: design/2027-01-01-a-lobby-with-doors-to-the-fights
 */
import type { V3 } from '../world/building/model';
import { dice, type Rnd } from '../world/building/dress';
import type { Seen } from '../fight-doors';
import type { Masonry, Stuff } from './lobby-hall';
import { HALL } from './lobby-hall';

/** The opening of a door, u wide and high and how high its sill lies; the great one's first. */
export const HOLE = [{ w: 3.9, h: 3.5, sill: 0.1 }, { w: 2.7, h: 2.7, sill: 0.34 }] as const;
/** Where the place is seen, and the front of a frame (y): behind the arch's face, so that nobody walks into it. */
export const PANE = HALL.far - 0.85, FRONT = HALL.far - 0.2;
export type Frame = 'barn' | 'temple' | 'chapel' | 'palisade' | 'arch' | 'scaffold';
/** The frames that suit a place, the best first: no two doors wear the same while there is another. */
const SUITS: Readonly<Record<Seen, readonly Frame[]>> = { road: ['barn', 'scaffold'], bows: ['scaffold', 'barn'], dead: ['chapel', 'temple'], brutes: ['palisade', 'scaffold'], rule: ['temple', 'arch'] };
const ALL: readonly Frame[] = ['barn', 'temple', 'chapel', 'palisade', 'arch', 'scaffold'];
export function framesFor(seen: readonly (Seen | undefined)[]): Frame[] {
  const free = new Set(ALL);
  return seen.map((s) => { const f = (s ? SUITS[s] : []).find((q) => free.has(q)) ?? [...free][0] ?? 'scaffold'; free.delete(f); return f; });
}

const UP: V3 = [0, 0, 1], OUT: V3 = [0, 1, 0];
/** Two slopes of boards meeting over the door, `half` u to each side, from the eaves' height to the ridge's. */
function gable(q: Masonry, x: number, half: number, eaves: number, ridge: number, tint: string, rnd: Rnd, y0 = PANE - 0.5, y1 = FRONT + 0.14): void {
  const n = 5, l = Math.hypot(half, ridge - eaves), mid = (y0 + y1) / 2;
  for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
    const a = k / n, b = Math.min(1, (k + 1) / n + 0.05), at = (t: number, up: number): [number, number, number] => [x + s * half * (1 - t) + (s * (ridge - eaves) * up) / l, mid, eaves + (ridge - eaves) * t + (half * up) / l];
    // (each row of boards laps the one under it)
    q.timber(at(a, 0.1), at(b, 0.04), y1 - y0, 0.09, [(s * (ridge - eaves)) / l, 0, half / l], tint, rnd);
  }
  q.timber([x, y0 - 0.04, ridge + 0.1], [x, y1 + 0.06, ridge + 0.1], 0.16, 0.16, UP, tint, rnd);
}
/** Iron straps round an upright at these heights. */
const strap = (q: Masonry, x: number, wide: number, ...at: number[]): void => { for (const z of at) q.box('iron', x - wide / 2, x + wide / 2, PANE - 0.1, FRONT + 0.045, z, z + 0.13); };

export function layFrame(q: Masonry, f: Frame, x: number): void {
  const { w, h, sill } = HOLE[1], half = w / 2, top = sill + h, rnd = dice(f), deep = FRONT - PANE + 0.12, mid = (FRONT + PANE) / 2 - 0.06;
  // the sledge it came on: two runners, and the sill across them
  for (const s of [-1, 1]) { const rx = x + s * (half - 0.15); q.timber([rx, PANE - 0.6, 0.1], [rx, FRONT + 0.42, 0.1], 0.24, 0.2, UP, '#4d3222', rnd); q.timber([rx, FRONT + 0.38, 0.1], [rx, FRONT + 0.62, 0.3], 0.24, 0.16, UP, '#4d3222', rnd); }
  q.timber([x - half - 0.72, mid + 0.04, sill - 0.08], [x + half + 0.72, mid + 0.04, sill - 0.08], deep + 0.24, 0.2, UP, '#6b4630', rnd);
  const post = (out: number, wide: number, tint: string, to = top): void => { for (const s of [-1, 1]) q.timber([x + s * (half + out), mid, sill], [x + s * (half + out), mid, to], wide, deep, OUT, tint, rnd); };
  const stone = (of: Stuff, x0: number, x1: number, z0: number, z1: number, out = 0): void => q.box(of, x0, x1, PANE - 0.1, FRONT + out, z0, z1);
  // (the edge of the opening itself, so that the place lies in behind something)
  for (const s of [-1, 1]) q.box('iron', x + s * (half - 0.03) - 0.05, x + s * (half - 0.03) + 0.05, PANE, PANE + 0.14, sill, top);
  q.box('iron', x - half, x + half, PANE, PANE + 0.14, top - 0.09, top);

  if (f === 'barn') {
    post(0.2, 0.4, '#a8683a'); strap(q, x - half - 0.2, 0.46, 0.8, 2.3); strap(q, x + half + 0.2, 0.46, 0.8, 2.3);
    q.timber([x - half - 0.5, mid, top + 0.16], [x + half + 0.5, mid, top + 0.16], deep + 0.06, 0.32, UP, '#a8683a', rnd);
    for (let k = -3; k <= 3; k++) { const e = Math.abs(k) * 0.42; q.timber([x + k * 0.42, mid + 0.02, top + 0.3], [x + k * 0.42, mid + 0.02, top + 1.28 - e * 0.62], 0.4, 0.3, OUT, '#b98a54', rnd); }
    gable(q, x, half + 0.72, top + 0.28, top + 1.32, '#b3402c', rnd);
    // its leaves stand open, folded back against the wall
    for (const s of [-1, 1]) {
      const a = [x + s * (half + 0.42), FRONT - 0.02], b = [x + s * (half + 1.18), FRONT + 0.42], at = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], n: V3 = [-s * (b[1] - a[1]), Math.abs(b[0] - a[0]), 0];
      for (let k = 0; k < 3; k++) { const [px, py] = at((k + 0.5) / 3); q.timber([px, py, sill + 0.06], [px, py, top - 0.12], 0.27, 0.09, n, '#9a5f34', rnd); }
      for (const z of [0.85, 2.45]) { const [p0, p1] = [at(0.02), at(0.98)]; q.timber([p0[0] - s * 0.03, p0[1] + 0.07, z], [p1[0] - s * 0.03, p1[1] + 0.07, z], 0.16, 0.05, n, '#4a3630', rnd); }
    }
  } else if (f === 'temple') {
    for (const s of [-1, 1]) { const px = x + s * (half + 0.28); stone('grey', px - 0.38, px + 0.38, sill, sill + 0.28, 0.08); for (const e of [-0.15, 0.15]) q.box('grey', px + e - 0.12, px + e + 0.12, PANE - 0.1, FRONT - 0.02, sill + 0.28, top - 0.18); stone('grey', px - 0.38, px + 0.38, top - 0.18, top, 0.08); }
    stone('grey', x - half - 0.7, x + half + 0.7, top, top + 0.3); stone('grey', x - half - 0.82, x + half + 0.82, top + 0.3, top + 0.44, 0.14);
    const e = half + 0.8, z0 = top + 0.44, z1 = top + 1.2;
    q.face('grey', OUT, [x - e + 0.2, FRONT - 0.1, z0], [x + e - 0.2, FRONT - 0.1, z0], [x, FRONT - 0.1, z1 - 0.06]);
    for (const s of [-1, 1]) { const a: [number, number, number] = [x + s * e, 0, z0], l = Math.hypot(e, z1 - z0), nx = (s * (z1 - z0)) / l, nz = e / l, t = 0.16; for (const [o, ...p] of [[[nx, 0, nz], [a[0], PANE - 0.3, a[2]], [x, PANE - 0.3, z1], [x, FRONT + 0.12, z1], [a[0], FRONT + 0.12, a[2]]], [OUT, [a[0], FRONT + 0.12, a[2]], [x, FRONT + 0.12, z1], [x, FRONT + 0.12, z1 - t - 0.03], [a[0] - s * 0.3, FRONT + 0.12, a[2]]], [[-nx, 0, -nz], [a[0] - s * 0.3, FRONT - 0.1, a[2]], [x, FRONT - 0.1, z1 - t - 0.03], [x, FRONT + 0.12, z1 - t - 0.03], [a[0] - s * 0.3, FRONT + 0.12, a[2]]]] as [V3, ...[number, number, number][]][]) q.face('grey', o, ...p); }
    q.box('gold', x - 0.19, x + 0.19, FRONT - 0.1, FRONT + 0.02, z0 + 0.14, z0 + 0.5);
  } else if (f === 'chapel') {
    post(0.24, 0.48, '#4b3a63', top + 0.1);
    for (const s of [-1, 1]) { const px = x + s * (half + 0.24); strap(q, px, 0.54, 0.7, 1.7, 2.7); q.trunk([px + s * 0.16, FRONT - 0.1, top + 0.1], [px + s * 0.16, FRONT - 0.1, top + 0.5], 0.14, '#54426e', rnd, 0.5); }
    q.timber([x - half - 0.5, mid, top + 0.16], [x + half + 0.5, mid, top + 0.16], deep, 0.32, UP, '#4b3a63', rnd);
    for (let k = -2; k <= 2; k++) q.timber([x + k * 0.5, mid - 0.02, top + 0.3], [x + k * 0.5, mid - 0.02, top + 1.55 - Math.abs(k) * 0.5], 0.48, 0.3, OUT, '#5f4d7c', rnd);
    gable(q, x, half + 0.5, top + 0.24, top + 1.5, '#3d3054', rnd);
    q.box('gold', x - 0.07, x + 0.07, FRONT - 0.02, FRONT + 0.06, top + 0.5, top + 1.1); q.box('gold', x - 0.24, x + 0.24, FRONT - 0.02, FRONT + 0.05, top + 0.78, top + 0.9);
  } else if (f === 'palisade') {
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const px = x + s * (half + 0.2 + k * 0.38), high = top + [0.75, 0.3, -0.25][k] + rnd() * 0.2; q.trunk([px, mid + 0.1 - k * 0.04, sill], [px + s * 0.03, mid + 0.1 - k * 0.04, high], 0.2, ['#8a5a36', '#7a4c2e', '#94643c'][k], rnd, 0.44); }
    q.trunk([x - half - 1.15, mid + 0.16, top + 0.2], [x + half + 1.15, mid + 0.16, top + 0.28], 0.24, '#7a4c2e', rnd);
    for (const z of [0.9, 2.2]) for (const s of [-1, 1]) q.timber([x + s * (half - 0.02), FRONT + 0.1, z], [x + s * (half + 1.18), FRONT + 0.1, z + 0.04], 0.16, 0.1, OUT, '#c9a468', rnd);
    for (const k of [-0.9, -0.3, 0.3, 0.9]) q.trunk([x + k, mid + 0.1, top + 0.4], [x + k + 0.02, mid + 0.1, top + 0.72], 0.15, '#94643c', rnd, 0.36);
  } else if (f === 'arch') {
    const spring = top - 1.05, rise = 1.0;
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const z = sill + (k * (spring - sill)) / 4, e = k % 2 ? 0.62 : 0.5; q.box('ice', Math.min(x + s * (half - 0.14), x + s * (half + e)), Math.max(x + s * (half - 0.14), x + s * (half + e)), PANE - 0.1, FRONT, z + 0.015, z + (spring - sill) / 4 - 0.015); }
    q.arch('ice', x, spring, half - 0.14, rise + 0.02, 0.66, PANE + 0.02, FRONT - PANE - 0.02, 9);
    // (crystal grown at its feet)
    for (const s of [-1, 1]) for (const [o, t, lean, r] of [[0.75, 1.1, 0.16, 0.2], [1.02, 0.7, 0.3, 0.16], [0.52, 0.55, -0.08, 0.14]]) {
      const cx = x + s * (half + o), cy = FRONT + 0.16, c = (k: number): [number, number, number] => [cx + r * Math.cos((k / 5) * 6.283), cy + r * Math.sin((k / 5) * 6.283), 0.05], m = (k: number): [number, number, number] => [c(k)[0] + s * lean * 0.7, c(k)[1], t * 0.72];
      for (let k = 0; k < 5; k++) { const a = ((k + 0.5) / 5) * 6.283, o2: V3 = [Math.cos(a), Math.sin(a), 0.2]; q.face('crystal', o2, c(k), c(k + 1), m(k + 1), m(k)); q.face('crystal', o2, m(k), m(k + 1), [cx + s * lean, cy, t]); }
    }
  } else {
    post(0.16, 0.32, '#c08a50', top + 0.3);
    q.timber([x - half - 0.66, mid + 0.06, top + 0.2], [x + half + 0.66, mid + 0.06, top + 0.2], deep * 0.7, 0.34, UP, '#b47c44', rnd);
    for (const s of [-1, 1]) { q.timber([x + s * (half + 0.9), mid, sill], [x + s * (half + 0.3), mid, top - 0.5], 0.22, 0.22, OUT, '#a87040', rnd); q.timber([x + s * (half - 0.02), mid + 0.18, top - 0.7], [x + s * (half - 0.78), mid + 0.18, top + 0.1], 0.18, 0.18, OUT, '#a87040', rnd); q.timber([x + s * (half + 0.45), mid, top + 0.36], [x, mid, top + 1.24], 0.5, 0.24, UP, '#c08a50', rnd); }
    q.timber([x, mid, top + 0.36], [x, mid, top + 1.1], 0.24, 0.24, OUT, '#a87040', rnd); strap(q, x - half - 0.16, 0.38, 1, 2.2); strap(q, x + half + 0.16, 0.38, 1, 2.2);
  }
}

/** The great door's own frame: two stone posts with gilt balls, and the lintel between them. Gives where the balls lie. */
export function layGreat(q: Masonry, x: number): { x: number; y: number; up: number }[] {
  const { w, h, sill } = HOLE[0], half = w / 2, top = sill + h;
  for (const s of [-1, 1]) {
    const px = x + s * (half + 0.5);
    q.box('trim', px - 0.66, px + 0.66, PANE - 0.1, FRONT + 0.16, 0, 0.5); q.box('wall', px - 0.5, px + 0.5, PANE - 0.1, FRONT, 0.5, top - 0.24); q.box('trim', px - 0.64, px + 0.64, PANE - 0.1, FRONT + 0.14, top - 0.24, top); q.box('gold', px - 0.53, px + 0.53, PANE - 0.1, FRONT + 0.035, top - 0.4, top - 0.3); q.box('trim', px - 0.3, px + 0.3, PANE + 0.02, FRONT - 0.05, top, top + 0.16);
  }
  q.box('trim', x - half - 0.02, x + half + 0.02, PANE - 0.1, FRONT + 0.2, 0, sill); q.box('trim', x - half, x + half, PANE - 0.1, FRONT - 0.1, top - 0.3, top);
  return [-1, 1].map((s) => ({ x: x + s * (half + 0.5), y: (PANE + FRONT) / 2, up: top + 0.52 }));
}
/** The great door's two leaves, shut: planks in iron bands with a gilt ring on each. */
export function layLeaves(q: Masonry, x: number): void {
  const { w, h, sill } = HOLE[0], rnd = dice('leaves'), n = 5, y = PANE + 0.2;
  for (const s of [-1, 1]) {
    for (let k = 0; k < n; k++) { const c = x + s * ((k + 0.5) / n) * (w / 2); q.timber([c, y, sill], [c, y, sill + h - 0.3], w / 2 / n - 0.015, 0.14, OUT, '#7c4a2c', rnd); }
    for (const z of [0.6, 1.75, 2.85]) { const [a, b] = [x + s * 0.06, x + s * (w / 2 - 0.02)]; q.box('iron', Math.min(a, b), Math.max(a, b), y, y + 0.12, z, z + 0.17); for (let k = 0; k < 4; k++) { const c = a + ((k + 0.5) / 4) * (b - a); q.box('gold', c - 0.045, c + 0.045, y + 0.1, y + 0.16, z + 0.04, z + 0.13); } }
  }
}

/** A door's step: a round of flags in a ring of cut stones, `r` u across its middle. */
export function layStep(q: Masonry, x: number, y: number, r: number): void {
  const n = Math.round(r * 9), high = 0.13, low = 0.085, wide = 0.5, at = (a: number, d: number): [number, number] => [x + Math.cos(a) * d, y + Math.sin(a) * d];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.28319 + 0.006, b = ((k + 1) / n) * 6.28319 - 0.006, m = (a + b) / 2, p = [at(a, r - wide), at(b, r - wide), at(b, r - 0.05), at(a, r - 0.05)], f = [at(a, r), at(b, r)], i = [at(a, r - wide - 0.02), at(b, r - wide - 0.02)];
    q.face('trim', [0, 0, 1], ...p.map((c): [number, number, number] => [...c, high]));
    q.face('trim', [Math.cos(m), Math.sin(m), 0.5], [...p[3], high], [...p[2], high], [...f[1], 0], [...f[0], 0]); q.face('trim', [-Math.cos(m), -Math.sin(m), 0], [...p[0], high], [...p[1], high], [...i[1], 0], [...i[0], 0]);
  }
  q.face('trim', [0, 0, 1], ...Array.from({ length: n }, (_, k): [number, number, number] => [...at((k / n) * 6.28319, r - wide), low]));
}
/** How high a step's ring lies. */
export const STEP = 0.13;
