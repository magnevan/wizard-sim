/**
 * Grassy banks along the low steps of open country: where a meadow's level ends at a drop of a metre or two to the
 * meadow below, the slab's plain side is covered by a bank: the lawn hangs over its brim, under it the earth is bare and
 * lumpy where it has slipped, and grass runs out at its foot, its line wandering. Only drawn: the edge stops bodies as
 * before, so the steep part stays within a body's breadth of it. why: code/2026-12-26-grassy-banks,
 * code/2026-12-27-where-the-way-ends, code/2026-12-28-long-grass-over-low-steps
 */
import * as THREE from 'three';
import type { Scree } from './kit-ground';
import { screeGeometry } from './kit-scree';
import { joinedAt, shelfRise } from './slopes';
import type { FootTuft } from './kit-steps';

type BankFloor = { h: number; mat: string; polys: number[][][][] };
/** A ramp's slab in plan, u: its head from (x, y) to (x2, y2), running `len` u along (dx, dy). */
export type BankRamp = { x: number; y: number; x2: number; y2: number; dx: number; dy: number; len: number };
/** The ground beside an edge: its height in m, or null where no meadow lies there. */
export type GroundAt = (x: number, y: number) => number | null;

/** drop: the least and most a bank covers (m; the more is a cliff's). reach: how far it runs out, u per metre of drop. */
export const BANK_LOW = { drop: [0.3, 2] as const, reach: 0.95, step: 1, lap: 0.35, tile: 48, /** the brim's line is drawn round: u each way it is evened over */ round: 2.6, /** u between two ends that are one step's */ gap: 2.6 };
/** The grass at the bank's foot: how far out (of its reach) and how high (of its drop) each row lies. */
const FOOT: readonly (readonly [number, number])[] = [[0.17, 0.08], [0.32, 0.05], [0.64, 0.025], [1, -0.03]];
/** The bare earth between: rows from the brim to the foot, how far out (of the reach) its foot stands, how rough it is (u), how fine its lumps (1/u), how wide its picture is (u: textures/bank-earth.png, which shows the whole height once), and how far its light leans to the open ground's. */
const EARTH = { rows: 7, foot: 0.15, rough: 0.3, lumps: 1.2, tile: 5, up: 1 };
/** Down a ramp's side the earth ends where the turf over the brim reaches the foot: from this drop (m) it begins to hang lower, by the second it is there. */
const TURFED = [0.6, 0.25] as const;
/** Its colour over the picture's: in the hollows and in the shade under the brim, and on the lumps. */
const SOIL = { dark: [0.55, 0.55, 0.55], light: [1.3, 1.27, 1.2], shade: 0.4 } as const;
/** The grass over the brim: how far out it stands at the least and how much further it wanders (u), and the least and most it hangs down (of the drop). Under half a u in all, where a body at the foot stands. */
const LIP = { out: 0.22, wander: 0.22, down: [0.03, 0.1] as const };
/** Tufts along the brim (`ends`: u of a step's loose end, where it runs into a ramp, that they stand thick on): u between two places for one, the share that have one where they stand thick, and their size. */
const BRIM = { every: 0.4, share: 1, ends: 1.6, size: [0.8, 1.7] as const, /** and at the foot: how far out (u) and how many of them */ foot: 0.42, few: 0.6 };
const UPM = 1 / 0.6;
/** What the earth lets go of. Roots hang out of it under the brim, a few together: u between two places for some, the share that have them where they are thickest, the least drop they need (m), how thick one is where it comes out (u). Loose earth and stones lie at its foot, in heaps: u between two, how far out from the brim (u), and their size (u). */
const LOOSE = { roots: { every: 1.7, share: 0.75, drop: 0.7, thick: 0.075 }, stones: { every: 0.38, share: 1, out: [0.4, 1.7] as const, size: [0.15, 0.42] as const },
  /** Grass that hangs over the brim: u between two bunches, blades in one, how long a blade is (u), at the most (of the drop), how wide (u), and the share left out */ fringe: { every: 0.3, blades: 5, long: [0.45, 1.7] as const, most: 0.72, wide: 0.22, bare: 0.2 }, /** the way out points at least this much down the picture, or none of it is seen */ facing: -0.25 };
/** Their colours over the earth's picture, read at one middling spot of it. */
const TINT = { root: [1.5, 1.35, 1.2], stone: [1.15, 1.3, 1.5], clod: [0.95, 0.9, 0.85], at: [0.31, 0.45] } as const;

/** One stretch of open edge: its points along the slab's brim, the way out at each, and how far each drops (m). `h` is its height, but where a point has its own: down a ramp's side. */
export type BankRun = { h: number; pts: { x: number; y: number; ox: number; oy: number; drop: number; h?: number; /** u the slab's own edge lies behind this point */ in?: number }[] };

/** (`open`: with the strips beside its slab, whose far edges are its flanks') */
const onRamp = (x: number, y: number, r: BankRamp & Partial<Pick<BankFlank, 'open'>>): boolean => {
  const w = Math.hypot(r.x2 - r.x, r.y2 - r.y), c = ((x - r.x) * (r.x2 - r.x) + (y - r.y) * (r.y2 - r.y)) / w, t = (x - r.x) * r.dx + (y - r.y) * r.dy;
  return c > 0.05 - (r.open?.[0] ?? 0) && c < w - 0.05 + (r.open?.[1] ?? 0) && t > -1 && t < r.len + 0.5;
};

/** The open sides of a ramp of earth: how far beside its slab each edge lies (u), null where that side is no open one. */
export type BankFlank = BankRamp & { h: number; low: number; open: readonly (number | null)[] };
/** Those sides as runs, from the head down to where nothing is left to cover. */
function flankRuns(r: BankFlank): BankRun[] {
  const w = Math.hypot(r.x2 - r.x, r.y2 - r.y), ax = (r.x2 - r.x) / w, ay = (r.y2 - r.y) / w, n = Math.ceil(r.len / BANK_LOW.step);
  return r.open.flatMap((d, side) => {
    if (d === null) return [];
    const s = side ? 1 : -1, c = side ? w + d : -d;
    return [{ h: r.h, pts: Array.from({ length: n }, (_, k) => {
      const t = Math.max(0.1, (r.len * k) / n), drop = (r.h - r.low) * (1 - t / r.len);
      return { x: r.x + ax * c + r.dx * t, y: r.y + ay * c + r.dy * t, ox: ax * s, oy: ay * s, drop, h: r.low + drop };
    }) }];
  });
}

/** The open edges of the meadows' levels, as runs of points about BANK_LOW.step apart, and of the `flanks`, in one with the step each runs out of. `round`: with their corners drawn round. */
export function bankRuns(floors: readonly BankFloor[], ramps: readonly BankRamp[], groundAt: GroundAt, round = true, flanks: readonly BankFlank[] = []): BankRun[] {
  const out: BankRun[] = flanks.flatMap(flankRuns);
  for (const f of floors) {
    if (f.mat !== 'meadow') continue;
    for (const poly of f.polys) for (const ring0 of poly) {
      const ring = ring0.length > 1 && ring0[0][0] === ring0[ring0.length - 1][0] && ring0[0][1] === ring0[ring0.length - 1][1] ? ring0.slice(0, -1) : ring0;
      const pts: { x: number; y: number; ox: number; oy: number; drop: number }[] = [];
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 1e-6) return;
        const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L, n = Math.max(1, Math.round(L / BANK_LOW.step));
        for (let k = 0; k < n; k++) {
          const u = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
          // (which side is out is read from the ground, whichever way the ring runs)
          let drop = 0, s = 0;
          for (const side of [1, -1]) {
            const g = groundAt(x + nx * side * 0.6, y + ny * side * 0.6);
            if (g !== null && f.h - g > BANK_LOW.drop[0] && f.h - g < BANK_LOW.drop[1] && Math.abs(f.h - g - shelfRise()) > 0.02 && !joinedAt(x, y, x + nx * side * 0.6, y + ny * side * 0.6, f.h, g)) { drop = f.h - g; s = side; }
          }
          if ([...ramps, ...flanks].some((r) => onRamp(x, y, r))) drop = 0;
          // (each edge's own two ends too, or the bank cuts across a corner and the slab's shows through)
          for (const v of [...(k ? [] : [0.02 / n]), u, ...(k < n - 1 ? [] : [1 - 0.02 / n])]) pts.push({ x: a[0] + (b[0] - a[0]) * v, y: a[1] + (b[1] - a[1]) * v, ox: nx * s, oy: ny * s, drop });
        }
      });
      if (!pts.some((p) => p.drop > 0)) continue;
      // cut into runs, begun at a gap; a ring open all round is closed on its first point
      const gap = pts.findIndex((p) => !p.drop), turned = gap < 0 ? [...pts, pts[0]] : [...pts.slice(gap), ...pts.slice(0, gap)];
      let run: BankRun['pts'] = [];
      for (const p of [...turned, null]) {
        if (p?.drop) { run.push(p); continue; }
        if (run.length) out.push({ h: f.h, pts: run });
        run = [];
      }
    }
  }
  return round ? joined(out).map(rounded) : joined(out);
}

/** The runs, one where a piece of a level's edge ends and the next begins (its ground lies in several floors), and each loose end run on a little. */
function joined(runs: BankRun[]): BankRun[] {
  const near = (a: BankRun['pts'][0], b: BankRun['pts'][0]) => Math.hypot(a.x - b.x, a.y - b.y) < BANK_LOW.gap, out: BankRun[] = [], left = [...runs];
  while (left.length) {
    const r = { h: left[0].h, pts: [...left[0].pts] }; left.shift();
    for (let again = true; again;) {
      again = false;
      for (let q = 0; q < left.length && !again; q++) {
        const o = left[q]; if (o.h !== r.h) continue;
        if (near(r.pts[r.pts.length - 1], o.pts[0])) r.pts.push(...o.pts); else if (near(o.pts[o.pts.length - 1], r.pts[0])) r.pts.unshift(...o.pts);
        // (two floors' outlines may run opposite ways)
        else if (near(r.pts[r.pts.length - 1], o.pts[o.pts.length - 1])) r.pts.push(...[...o.pts].reverse()); else if (near(r.pts[0], o.pts[0])) r.pts.unshift(...[...o.pts].reverse()); else continue;
        left.splice(q, 1); again = true;
      }
    }
    const p = r.pts, m = p.length - 1;
    if (!m) continue;
    const past = (e: BankRun['pts'][0], i: BankRun['pts'][0]) => { const l = Math.hypot(e.x - i.x, e.y - i.y) || 1; return { ...e, x: e.x + ((e.x - i.x) / l) * 0.8, y: e.y + ((e.y - i.y) / l) * 0.8 }; };
    if (m > 3 && near(p[0], p[m])) { if (p[0].x !== p[m].x || p[0].y !== p[m].y) p.push({ ...p[0] }); } else r.pts = [past(p[0], p[1]), ...p, past(p[m], p[m - 1])];
    out.push(r);
  }
  return out;
}

const closed = ({ pts }: BankRun): boolean => { const m = pts.length - 1; return m > 3 && pts[0].x === pts[m].x && pts[0].y === pts[m].y; };

/** The run with its corners drawn round, and just far enough out that the slab's own corners stay behind it. */
function rounded(run: BankRun): BankRun {
  // (of points close together, as at the ends of the cells' edges, one)
  const { h } = run, pts = run.pts.filter((p, i, all) => { if (!i || i === all.length - 1) return true; const q = all[i - 1], z = all[all.length - 1]; return Math.hypot(p.x - q.x, p.y - q.y) > 0.3 && Math.hypot(p.x - z.x, p.y - z.y) > 0.3; });
  const m = pts.length - 1, ring = closed(run), W = BANK_LOW.round;
  if (m < 6) return run;
  const at = (i: number) => (ring ? pts[((i % m) + m) % m] : pts[i]), some = (i: number) => {
    const o: { p: BankRun['pts'][0]; w: number }[] = [{ p: at(i), w: W }];
    for (const s of [1, -1]) for (let k = 1, d = 0; k < m; k++) { const p = at(i + s * k), q = at(i + s * (k - 1)); if (!p || !q) break; d += Math.hypot(p.x - q.x, p.y - q.y); if (d >= W) break; o.push({ p, w: W - d }); }
    return o;
  };
  const even = pts.map((p, i) => {
    if (!ring && (i < 2 || i > m - 2)) return { ...p, in: 0 };   // (a loose end stays where it meets the ramp)
    const o = some(i), sum = o.reduce((s, q) => s + q.w, 0), mean = (f: (q: BankRun['pts'][0]) => number) => o.reduce((s, q) => s + f(q.p) * q.w, 0) / sum;
    const ox = mean((q) => q.ox), oy = mean((q) => q.oy), l = Math.hypot(ox, oy) || 1;
    return { x: mean((q) => q.x), y: mean((q) => q.y), ox: ox / l, oy: oy / l, drop: p.drop, h: p.h, in: Math.max(0, ...o.map(({ p: q }) => (q.x - mean((e) => e.x)) * (ox / l) + (q.y - mean((e) => e.y)) * (oy / l))) };
  });
  // (pushed out by the most any point near by needs)
  const near = even.map((_, i) => { let s = 0, n = 0; for (let k = -2; k <= 2; k++) { const e = ring ? even[((i + k) % m + m) % m] : even[i + k]; if (e) { s += Math.max(e.in!, even[i].in!); n++; } } return s / n; });
  const out = even.map((e, i) => (!ring && (i < 2 || i > m - 2) ? e : { ...e, x: e.x + e.ox * near[i], y: e.y + e.oy * near[i], in: near[i] + Math.hypot(e.x - pts[i].x, e.y - pts[i].y) }));
  if (ring) out[m] = { ...out[0] };
  return { h, pts: out };
}

type Part = { pos: number[]; nor: number[]; idx: number[]; uv: number[]; col: number[] };
/** A tile of the map: its grass, its bare earth, and what broke off that (its edges sharp: smooth). */
type Tile = { grass: Part; bare: Part; rubble: Part };
const tile = (): Tile => ({ grass: part(), bare: part(), rubble: part() });
const part = (): Part => ({ pos: [], nor: [], idx: [], uv: [], col: [] });

/** Normals shared by those of the first `upTo` points that lie in one place, or each strip of a bank is lit as a plank of its own. */
function smooth(g: THREE.BufferGeometry, upTo: number): void {
  g.computeVertexNormals();
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), at = new Map<string, number[]>();
  for (let i = 0; i < upTo; i++) { const k = `${Math.round(p.getX(i) * 50)},${Math.round(p.getY(i) * 50)},${Math.round(p.getZ(i) * 50)}`, l = at.get(k); if (l) l.push(i); else at.set(k, [i]); }
  for (const l of at.values()) {
    if (l.length < 2) continue;
    const v = new THREE.Vector3(); for (const i of l) v.add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)));
    v.normalize(); for (const i of l) n.setXYZ(i, v.x, v.y, v.z);
  }
}

/** Adds a thin tapering root to `to`: from (x, y) at height z (all u, the way out ox, oy), down over the earth by `long`, drifting along it by `drift`. */
function root(to: Part, x: number, y: number, z: number, ox: number, oy: number, long: number, drift: number, thick: number, seed: number): void {
  const N = 5, S = 3, base = to.pos.length / 3;
  for (let k = 0; k <= N; k++) {
    const d = k / N, w = thick * (1 - d * 0.85), side = drift * d + 0.16 * Math.sin(seed * 40 + d * 7) * d, out = 0.05 + 0.2 * Math.sin(Math.min(1, d * 1.6) * Math.PI * 0.5) - 0.12 * d;
    for (let q = 0; q < S; q++) {
      const a = (q / S) * Math.PI * 2, e = out + Math.cos(a) * w, f = side + Math.sin(a) * w;
      to.pos.push(x + ox * e - oy * f, z - long * d, y + oy * e + ox * f); to.uv.push(...TINT.at);
      to.col.push(...TINT.root.map((c) => c * (0.6 + 0.4 * Math.min(1, d * 3)) * (0.8 + 0.2 * Math.cos(a))));
      if (k < N) { const p = base + k * S + q, n = base + k * S + ((q + 1) % S); to.idx.push(p, n, p + S, n, n + S, p + S); }
    }
  }
}

/** One blade that hangs over the brim: rooted `back` u behind its line at (x, y, z), out over it and down by `long`, its tip `side` u along, on a brim that climbs by `tilt`. Never further out than a body at the foot stands. In the meadow's own material, which colours it by where it is. */
function blade(to: Part, x: number, y: number, z: number, ox: number, oy: number, long: number, side: number, wide: number, lean: number, tilt: number): void {
  const b = to.pos.length / 3;
  for (const [out, down, w, s] of [[-0.12, -0.03, 1, 0], [0.1 + Math.min(0.07, long * 0.1), -0.02 + long * 0.14, 0.85, 0.35], [0.1 + Math.min(0.1, long * 0.16), long, 0, 1]] as const) for (const e of w ? [-1, 1] : [0]) {
    const f = side * s + e * w * wide * 0.5, t = lean * s, l = Math.hypot(t, 0.25, 1);   // (lit as the turf where it's rooted, or its root is a dark square on it)
    to.pos.push(x + ox * out - oy * f, z - down + f * tilt, y + oy * out + ox * f); to.nor.push((ox * 0.25 - oy * t) / l, 1 / l, (oy * 0.25 + ox * t) / l);
  }
  for (const [p, q, t] of [[0, 1, 2], [1, 3, 2], [2, 3, 4]]) to.idx.push(b + p, b + q, b + t);
}

/** What makes a run's bank look grown and slipped: grass hanging over its brim, roots under it, stones and loose earth at its foot, into the tiles they lie in. */
function loosened({ pts, h: flat }: BankRun, noise: (x: number, y: number) => number, tileAt: (x: number, y: number) => Tile, open: (x: number, y: number, h: number) => boolean, hung: boolean | ((x: number, y: number) => boolean), fallen?: Scree[]): void {
  const { roots: R, stones: S, fringe: G } = LOOSE;
  let next = R.every, fall = S.every, hang = 0, far = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y), rise = (b.h ?? flat) - (a.h ?? flat), on = (u: number) => [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, (a.h ?? flat) + rise * u, a.drop + (b.drop - a.drop) * u];
    const tilt = l ? ((rise * UPM) / l) * Math.sign((b.y - a.y) * a.ox - (b.x - a.x) * a.oy) : 0;   // how fast the brim climbs along (-oy, ox), u a u
    if (a.oy < LOOSE.facing) { const e = far + l; next = Math.max(next, e); fall = Math.max(fall, e); hang = Math.max(hang, e); far = e; continue; }
    for (; next < far + l; next += R.every) {
      const [x, y, h, drop] = on((next - far) / l);
      if (drop < R.drop || hash(x, y + 9) > R.share * Math.min(1, noise(x * 0.3 + 11, y * 0.3) * 1.6 - 0.2)) continue;
      const to = tileAt(x, y).bare, n = 2 + Math.floor(hash(y, x) * 3);
      for (let q = 0; q < n; q++) { const s = hash(x + q * 3.7, y), at = (q - (n - 1) / 2) * 0.22; root(to, x + a.ox * 0.1 - a.oy * at, y + a.oy * 0.1 + a.ox * at, h * UPM - 0.12 + at * tilt, a.ox, a.oy, drop * UPM * (0.35 + 0.4 * s), at * 2 + (s - 0.5) * 0.7, R.thick * (0.6 + 0.6 * hash(q, x)), s); }
    }
    for (; fall < far + l; fall += S.every) {
      const [x, y, h, drop] = on((fall - far) / l), k = hash(y + 4, x);
      if (k > S.share * Math.max(0, noise(x * 0.27 + 63, y * 0.27) * 2.4 - 0.8)) continue;
      const c = hash(x, y), out = S.out[0] + (S.out[1] - S.out[0]) * c * c, size = (S.size[0] + (S.size[1] - S.size[0]) * hash(x * 3, y) ** 2) * Math.min(1, drop), to = tileAt(x, y).rubble, base = to.pos.length / 3;
      if (!open(x + a.ox * out, y + a.oy * out, h - drop)) continue;
      const st = { x: x + a.ox * out, y: y + a.oy * out, h: h - drop, r: size, seed: c }, clod = hash(x + 1, y + 2) >= (fallen ? 0.65 : 0.45);
      if (fallen) { if (!clod) fallen.push(st); continue; }   // (clods of bare earth, beside painted stones, read as stones nobody had painted)
      const g = screeGeometry([st], (m) => m * UPM), p = g.getAttribute('position'), tint = clod ? TINT.clod : TINT.stone;
      for (let q = 0; q < p.count; q++) { to.pos.push(p.getX(q), p.getY(q), p.getZ(q)); to.uv.push(...TINT.at); to.col.push(...tint); to.idx.push(base + q); }
      g.dispose();
    }
    for (; hung && hang < far + l; hang += G.every) {
      const [x, y, h, drop] = on((hang - far) / l), thick = Math.min(1, Math.max(0, noise(x * 0.4 + 31, y * 0.4) * 2.2 - 0.6)), over = LIP.out + LIP.wander * noise(x * 0.4 + 9, y * 0.4), to = tileAt(x, y).grass;
      if (hung !== true && !(hung(x - a.ox * 0.3, y - a.oy * 0.3) && hung(x + a.ox * 0.5, y + a.oy * 0.5))) continue;
      for (let q = 0; q < G.blades; q++) {
        const s = hash(x + q * 5.1, y), v = hash(y, x + q * 2.3), at = (q / (G.blades - 1) - 0.5) * 0.42;
        if (v < G.bare) continue;
        blade(to, x + a.ox * over * 0.6 - a.oy * at, y + a.oy * over * 0.6 + a.ox * at, h * UPM + 0.02 + at * tilt, a.ox, a.oy, Math.min(drop * UPM * G.most * (0.7 + 0.3 * v), (G.long[0] + (G.long[1] - G.long[0]) * (0.35 + 0.65 * thick) * s) * (0.75 + 0.5 * v)), at * 1.1 + (v - 0.5) * 0.25, G.wide * (0.7 + 0.6 * v), (v - 0.5) * 1.3, tilt);
      }
    }
    far += l;
  }
}

/** The banks' meshes, a tile of the map each: the grass over the brim and at the foot in `mat` (the meadow's), the bare earth between in `earth`, which reads a uv and a colour a point. `noise` is smooth, 0 to 1; `open` says whether a meadow lies at a place, at that height (m), for a stone to lie on; `hung`: with grass hanging over the brim, or where along it (asked at a blade's root and its tip); `fallen` takes the stones at the foot instead of having them drawn in earth. */
export function bankMeshes(runs: readonly BankRun[], mat: THREE.Material, noise: (x: number, y: number) => number, earth: THREE.Material, open: (x: number, y: number, h: number) => boolean = () => true, hung: boolean | ((x: number, y: number) => boolean) = true, fallen?: Scree[]): THREE.Mesh[] {
  const tiles = new Map<string, Tile>();
  for (const run of runs) {
    // the way out, smoothed along the run, so the corners of the slab's cells come out as bends
    const { pts } = run, m = pts.length - 1, round = closed(run);   // (a run closed on its first point is smoothed across it)
    const way = pts.map((_, i) => {
      let x = 0, y = 0;
      for (let k = -3; k <= 3; k++) { const p = pts[round ? (i + k + m) % m : Math.min(m, Math.max(0, i + k))], w = 4 - Math.abs(k); x += p.ox * w; y += p.oy * w; }
      const l = Math.hypot(x, y) || 1; return [x / l, y / l];
    });
    const along = pts.map(() => 0);   // u from the run's start
    for (let i = 1; i < pts.length; i++) along[i] = along[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    /** The bank's cut at u of the way from point i to the next: rows of [u out, height in m, how the light sees it], grass over the brim, earth, grass at the foot. */
    const cut = (i: number, u: number) => {
      const a = pts[i], b = pts[i + 1], mix = (p: number, q: number) => p + (q - p) * u, x = mix(a.x, b.x), y = mix(a.y, b.y), drop = mix(a.drop, b.drop), h = mix(a.h ?? run.h, b.h ?? run.h);
      const wx = mix(way[i][0], way[i + 1][0]), wy = mix(way[i][1], way[i + 1][1]), l = Math.hypot(wx, wy) || 1, ox = wx / l, oy = wy / l;
      const reach = drop * BANK_LOW.reach * (0.75 + 0.75 * noise(x * 0.21, y * 0.21)), hangs = LIP.down[0] + (LIP.down[1] - LIP.down[0]) * noise(x * 1.7 + 40, y * 1.7), turfed = a.h === undefined ? 0 : Math.min(1, Math.max(0, (TURFED[0] - drop) / (TURFED[0] - TURFED[1]))), hang = drop * (hangs + (1 - hangs) * turfed), low = h - drop, lap = BANK_LOW.lap + mix(a.in ?? 0, b.in ?? 0);
      // (out only: the slab's own edge lies under it)
      const over = LIP.out + LIP.wander * noise(x * 0.4 + 9, y * 0.4), lip = [[-lap, h + 0.003, 0], [over * 0.55, h + 0.004, 0.1], [over * 0.88, h - hang * 0.3, 0.25], [over, h - hang, 0.35], [over * 0.45, h - hang * 0.9, 0.35]];
      const s = mix(along[i], along[i + 1]);
      const bare = Array.from({ length: EARTH.rows + 1 }, (_, k) => {
        const d = k / EARTH.rows, z = h - 0.02 - (drop * 0.93) * d, v = z * UPM * 1.3;   // (lumps by the place on the face itself, or they run down it as folds)
        const lump = 0.6 * noise(s * EARTH.lumps + 300, v * EARTH.lumps + 300) + 0.4 * noise(s * EARTH.lumps * 2.3 + 500, v * EARTH.lumps * 2.3 + 500);
        return [over * 0.4 * (1 - d) + reach * EARTH.foot * d ** 1.3 + (lump - 0.5) * EARTH.rough * Math.min(1, d * 3), z, lump * lump * (3 - 2 * lump) * Math.min(1, SOIL.shade + d * 1.4), s];
      });
      return { x, y, ox, oy, lip, bare, foot: FOOT.map(([o, z], k) => [reach * o, low + drop * (k ? z : z * (0.5 + noise(x * 1.1 + 20, y * 1.1))), 0.1]) };   // (its top edge climbs the earth here and there)
    };
    for (let i = 0; i + 1 < pts.length; i++) {
      const key = `${Math.floor(pts[i].x / BANK_LOW.tile)},${Math.floor(pts[i].y / BANK_LOW.tile)}`;
      const t = tiles.get(key) ?? tile(); tiles.set(key, t);
      const a = pts[i], b = pts[i + 1], flip = (b.x - a.x) * way[i][1] - (b.y - a.y) * way[i][0] > 0;
      for (const [u0, u1] of Math.hypot(b.x - a.x, b.y - a.y) > BANK_LOW.step * 0.4 ? [[0, 0.33], [0.33, 0.67], [0.67, 1]] : [[0, 1]]) {
        const ends = [cut(i, u0), cut(i, u1)];
        for (const name of ['lip', 'bare', 'foot'] as const) {
          const to = name === 'bare' ? t.bare : t.grass, base = to.pos.length / 3, R = ends[0][name].length;
          for (const c of ends) for (const [r, [o, z, lie, s]] of c[name].entries()) {
            to.pos.push(c.x + c.ox * o, z * UPM, c.y + c.oy * o);
            if (name === 'bare') { to.uv.push(s / EARTH.tile, 0.985 - (0.97 * r) / EARTH.rows); to.col.push(...SOIL.dark.map((a, q) => a + (SOIL.light[q] - a) * lie)); }
            // (the grass is lit nearly as the open ground it joins, or it comes out another colour)
            else { const l = Math.hypot(lie, 1); to.nor.push((c.ox * lie) / l, 1 / l, (c.oy * lie) / l); }
          }
          for (let r = 0; r + 1 < R; r++) { const p = base + r, q = base + R + r; to.idx.push(...(flip ? [p, p + 1, q, q, p + 1, q + 1] : [p, q, p + 1, q, q + 1, p + 1])); }
        }
      }
    }
  }
  const tileAt = (x: number, y: number) => { const key = `${Math.floor(x / BANK_LOW.tile)},${Math.floor(y / BANK_LOW.tile)}`, t = tiles.get(key) ?? tile(); tiles.set(key, t); return t; };
  for (const run of runs) loosened(run, noise, tileAt, open, hung, fallen);
  const surface = (p: Part) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setIndex(p.idx); return g; };
  return [...tiles.values()].flatMap(({ grass, bare, rubble }) => {
    const from = bare.pos.length / 3;
    for (const k of ['pos', 'uv', 'col'] as const) for (const v of rubble[k]) bare[k].push(v);
    for (const v of rubble.idx) bare.idx.push(v + from);
    const g = surface(grass);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(grass.nor, 3));
    // (the floors' materials read a uv; the ground's own look goes by the place in the world)
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((grass.pos.length / 3) * 2), 2));
    const e = surface(bare); smooth(e, from);
    // (lit partly as open ground, or a side turned from the sun is a black band beside sunlit grass)
    const en = e.getAttribute('normal'); for (let i = 0; i < from; i++) { const l = Math.hypot(en.getX(i), en.getY(i) + EARTH.up, en.getZ(i)); en.setXYZ(i, en.getX(i) / l, (en.getY(i) + EARTH.up) / l, en.getZ(i) / l); }
    e.setAttribute('uv', new THREE.Float32BufferAttribute(bare.uv, 2)); e.setAttribute('color', new THREE.Float32BufferAttribute(bare.col, 3));
    return [new THREE.Mesh(g, mat), new THREE.Mesh(e, earth)].map((m) => {
      m.receiveShadow = m.material !== earth;   // (the level's own side lies right behind the earth, and its shadow would stripe it)
      m.matrixAutoUpdate = false; m.name = 'bank';
      m.userData.noFade = true;   // (ground: never in the way, so never a fading copy of its material)
      return m;
    });
  });
}

/** The grass rooted along the banks' brims and feet, in uneven clumps, so neither is a ruled line. */
export function bankTufts(runs: readonly BankRun[], noise: (x: number, y: number) => number): FootTuft[] {
  const out: FootTuft[] = [], hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (const run of runs) {
    const { pts } = run, m = pts.length - 1, loose = !closed(run);
    let along = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y), ha = a.h ?? run.h, hb = b.h ?? run.h;
      for (; along < l; along += BRIM.every) {
        const u = along / l, h = ha + (hb - ha) * u, x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u, end = loose && Math.min(Math.hypot(x - pts[0].x, y - pts[0].y), Math.hypot(x - pts[m].x, y - pts[m].y)) < BRIM.ends, thick = end ? 1 : noise(x * 0.35 + 70, y * 0.35);
        if (hash(x, y) < BRIM.share * Math.min(1, thick * 1.5)) out.push({ x: x + a.ox * LIP.out, y: y + a.oy * LIP.out, h: h - 0.06, nx: a.ox, ny: a.oy, free: true, s: BRIM.size[0] + (BRIM.size[1] - BRIM.size[0]) * thick * hash(y, x) });
        if (hash(y, x + 3) < (end ? 1 : BRIM.few) * Math.min(1, noise(x * 0.4, y * 0.4 + 30) * 1.7)) out.push({ x: x + a.ox * BRIM.foot, y: y + a.oy * BRIM.foot, h: h - a.drop - (b.drop - a.drop) * u, nx: a.ox, ny: a.oy, free: true, s: 0.8 + 0.6 * hash(x, y + 5) });
      }
      along -= l;
    }
  }
  return out;
}

/** Tufts down a grassy ramp's two sides: rows this far out from its edge (u), u between two places for one, and how far the side leans out for each metre up (m; kit-render BANK_LEAN). */
const FLANK = { rows: [0.05, 0.4, 0.75, 1.1], every: 0.45, share: 0.95, lean: 0.8 };

/** The grass on the sloped sides a ramp has between steps of bare rock (`h` and `low` in m), thick enough that the ground's picture, which is drawn from above and stretches there, never shows bare. */
export function rampTufts(ramps: readonly (BankRamp & { h: number; low: number })[], noise: (x: number, y: number) => number): FootTuft[] {
  const out: FootTuft[] = [], hash = (a: number, b: number) => { const v = Math.sin(a * 91.7 + b * 263.3) * 24634.6345; return v - Math.floor(v); };
  for (const r of ramps) {
    const w = Math.hypot(r.x2 - r.x, r.y2 - r.y), ax = (r.x2 - r.x) / w, ay = (r.y2 - r.y) / w;
    for (const s of [-1, 1]) for (const [q, o] of FLANK.rows.entries()) for (let t = 0.4 + q * 0.2; t < r.len - 0.3; t += FLANK.every) {
      const top = r.h + (r.low - r.h) * (t / r.len), h = top - (o * 0.6) / FLANK.lean;
      if (h < r.low) continue;
      const c = s < 0 ? -o : w + o, x = r.x + ax * c + r.dx * t, y = r.y + ay * c + r.dy * t;
      if (hash(x, y) < FLANK.share * Math.min(1, 0.4 + noise(x * 0.35 + 70, y * 0.35) * 1.4)) out.push({ x, y, h, nx: ax * s, ny: ay * s, free: true, s: 0.8 + 0.7 * hash(y, x) });
    }
  }
  return out;
}

// ---- the same steps in bare rock (land-look.ts)

/** The bank's cut: how far out (of its reach) and how high (of its drop) each row lies. */
const CUT: readonly (readonly [number, number])[] = [[0, 1], [0.1, 0.5], [0.27, 0.18], [0.6, 0.05], [1, -0.03]];

/** The banks of a land whose steps are bare rock, in `mat`, a tile of the map each. `noise` is smooth, 0 to 1. They are lit by its true slope, its aRim 1 along its upper edge and its foot for the turf to break (land-look.ts inLandRock). */
export function scarpMeshes(runs: readonly BankRun[], mat: THREE.Material, noise: (x: number, y: number) => number): THREE.Mesh[] {
  const tiles = new Map<string, { pos: number[]; nor: number[]; idx: number[]; rim: number[] }>(), R = CUT.length + 1;
  for (const { h, pts } of runs) {
    // the way out, smoothed along the run, so the corners of the slab's cells come out as bends
    const m = pts.length - 1, round = m > 3 && pts[0].x === pts[m].x && pts[0].y === pts[m].y;   // (a run closed on its first point is smoothed across it)
    const way = pts.map((_, i) => {
      let x = 0, y = 0;
      for (let k = -3; k <= 3; k++) { const p = pts[round ? (i + k + m) % m : Math.min(m, Math.max(0, i + k))], w = 4 - Math.abs(k); x += p.ox * w; y += p.oy * w; }
      const l = Math.hypot(x, y) || 1; return [x / l, y / l];
    });
    for (let i = 0; i + 1 < pts.length; i++) {
      const key = `${Math.floor(pts[i].x / BANK_LOW.tile)},${Math.floor(pts[i].y / BANK_LOW.tile)}`;
      const t = tiles.get(key) ?? { pos: [], nor: [], idx: [], rim: [] }; tiles.set(key, t);
      const base = t.pos.length / 3;
      for (const q of [i, i + 1]) {
        const p = pts[q], [ox, oy] = way[q], gully = noise(p.x * 0.8 + 7, p.y * 0.8) - 0.5, bite = 1.1 * (noise(p.x * 0.45 + 19, p.y * 0.45) - 0.45) + 0.8 * gully;
        const reach = p.drop * BANK_LOW.reach * (0.75 + 0.75 * noise(p.x * 0.21, p.y * 0.21) + 1.1 * gully);
        // (its brim laps over the slab, whose edge would show as a crack)
        // (and rock is bared back into the turf, by bites)
        const lap = BANK_LOW.lap + 0.55 + Math.max(0, bite);
        // (a scarp's rock breaks up over its last strides, where a ramp or a wall ends it)
        const end = !round ? Math.max(0, 1.15 - Math.min(Math.hypot(p.x - pts[0].x, p.y - pts[0].y), Math.hypot(p.x - pts[m].x, p.y - pts[m].y)) / 3.5) : 0;
        t.rim.push(1, end, ...CUT.slice(1).map((_, k) => (k === CUT.length - 2 ? 1 : end)));
        t.pos.push(p.x - ox * lap, h * UPM + 0.004, p.y - oy * lap); t.nor.push(0, 1, 0);
        CUT.forEach(([o, z]) => {
          t.pos.push(p.x + ox * reach * o, (h - p.drop + p.drop * z) * UPM + (z === 1 ? 0.004 : 0), p.y + oy * reach * o);
          const lie = z > 0 ? 1.6 : 0.5, side = z < 1 ? 1.6 * (noise(p.x * 0.8 + 7 - oy * 0.4, p.y * 0.8 + ox * 0.4) - noise(p.x * 0.8 + 7 + oy * 0.4, p.y * 0.8 - ox * 0.4)) : 0, l = Math.hypot(lie, 1, side);
          t.nor.push((ox * lie - oy * side) / l, 1 / l, (oy * lie + ox * side) / l);
        });
      }
      const a = pts[i], b = pts[i + 1], flip = (b.x - a.x) * way[i][1] - (b.y - a.y) * way[i][0] > 0;
      for (let r = 0; r + 1 < R; r++) {
        const p = base + r, q = base + R + r;
        t.idx.push(...(flip ? [p, p + 1, q, q, p + 1, q + 1] : [p, q, p + 1, q, q + 1, p + 1]));
      }
    }
  }
  return [...tiles.values()].map((t) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.nor, 3)); g.setIndex(t.idx);
    // (the floors' materials read a uv; the ground's own look goes by the place in the world)
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((t.pos.length / 3) * 2), 2));
    g.setAttribute('aRim', new THREE.Float32BufferAttribute(t.rim, 1));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'bank';
    m.userData.noFade = true;   // (ground: never in the way, so never a fading copy of its material)
    return m;
  });
}

const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** The blocks broken out of a bare scarp, a list per tile of the map: the big ones still in its face, small ones rolled to its foot (low enough to be walked over). */
export function scarpBlocks(runs: readonly BankRun[]): Scree[][] {
  const tiles = new Map<string, Scree[]>();
  for (const { h, pts } of runs) pts.forEach((p, i) => {
    for (let k = 0; k < 3; k++) {
      const a = hash(p.x + k * 7.3, p.y), b = hash(p.y + k * 3.1, p.x), c = hash(a * 91, b * 57 + i);
      if (a > 0.72) continue;
      const foot = k === 2, out = p.drop * BANK_LOW.reach * (foot ? 0.9 + 1.3 * b : 0.02 + 0.35 * b), r = foot ? 0.1 + 0.14 * c : (0.22 + 0.4 * c) * Math.min(1, p.drop);
      const x = p.x + p.ox * out - p.oy * (c - 0.5), y = p.y + p.oy * out + p.ox * (c - 0.5), key = `${Math.floor(x / BANK_LOW.tile)},${Math.floor(y / BANK_LOW.tile)}`;
      const t = tiles.get(key) ?? []; tiles.set(key, t);
      t.push({ x, y, h: foot ? h - p.drop : h - p.drop * Math.min(0.92, 0.12 + b * 0.8), r, seed: a });
    }
  });
  return [...tiles.values()];
}

/** Outcrops along a step: u between two, how many beds lie over each other in one, half a bed's length (u; shorter where the step runs across the beds), the share that have lost a block, u kept clear of a run's loose end, where a ramp or a cliff begins, and how far (u) a bed may reach past the middle of the face. */
const CROP = { gap: [1.2, 6.5], beds: 3, half: [1.3, 2.3], shed: 0.5, clear: 3.2, out: 0.1 };
/** Where the rock breaks out of the pass's steps, a list per tile of the map: tilted beds in the face, overlapping, and now and then a block slid from them with its chips. `along`: the way the beds run (kit-rocks.ts). */
export function outcrops(runs: readonly BankRun[], along: readonly [number, number]): { ledge: Scree[]; broken: Scree[] }[] {
  const tiles = new Map<string, { ledge: Scree[]; broken: Scree[] }>();
  const put = (kind: 'ledge' | 'broken', s: Scree) => { const key = `${Math.floor(s.x / BANK_LOW.tile)},${Math.floor(s.y / BANK_LOW.tile)}`; (tiles.get(key) ?? tiles.set(key, { ledge: [], broken: [] }).get(key)!)[kind].push(s); };
  for (const run of runs) {
    const { pts } = run, loose = !closed(run), first = pts[0], last = pts[pts.length - 1];
    let walked = 0, next = CROP.gap[1] * hash(first.x, first.y), left = 0;
    pts.forEach((p, i) => {
      if (i) walked += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
      if (walked < next || p.drop < 0.45 || (loose && Math.min(Math.hypot(p.x - first.x, p.y - first.y), Math.hypot(p.x - last.x, p.y - last.y)) < CROP.clear)) return;
      const a = hash(p.x, p.y * 1.7), b = hash(p.y, p.x * 1.3), c = hash(a * 91, b * 57), way = Math.abs(-p.oy * along[0] + p.ox * along[1]);
      const deep = p.drop * BANK_LOW.reach, h = p.h ?? run.h;
      // (a bed lying across the step is short: it may not reach far out over the way past it)
      const half = Math.min((CROP.half[0] + (CROP.half[1] - CROP.half[0]) * a) * (0.45 + 0.55 * way) * Math.min(1, 0.45 + 0.6 * p.drop), (deep * 0.5 + CROP.out) / (1.3 * Math.max(0.1, Math.sqrt(1 - way * way))));
      if (!left) left = 1 + Math.floor(b * CROP.beds);
      left--;
      // (the next bed starts under this one's end; after the last, open ground)
      next = walked + half * 1.25 + (left ? 0 : CROP.gap[0] + (CROP.gap[1] - CROP.gap[0]) * c * c);
      put('ledge', { x: p.x + p.ox * deep * 0.12, y: p.y + p.oy * deep * 0.12, h: h - p.drop * (left % 2 ? 0.95 : 0.8), r: half, seed: c });
      if (left || c > CROP.shed) return;
      const side = (b - 0.5) * half, out = deep + 0.4;
      for (let k = 0; k < 3; k++) {
        const d = hash(a * 31 + k, b), o = side + (k ? (d - 0.5) * 2.4 : 0);
        put('broken', { x: p.x + p.ox * (out + k * 0.3 * d) - p.oy * o, y: p.y + p.oy * (out + k * 0.3 * d) + p.ox * o, h: h - p.drop, r: k ? 0.1 + 0.1 * d : 0.3 + 0.3 * d, seed: d });
      }
    });
  }
  return [...tiles.values()];
}

/** Chalk along a step: where the noise is over `from` it shows (the rest is healed over with turf), u of step to a piece of wall, how far out (of the bank's reach) it stands, how its stones lie (kit-rocks.ts WALL: small, of uneven height, most under the turf that hangs over them) and a cliff's, how far a step may face away from the camera (seen from behind, its rock is a kerb round the lawn), how far apart its fallen blocks lie (u) and how big they are (u), and the same for the lone stones on the brim of a step that does face away: without any, nothing told it from a path. */
export const CHALK = { from: 0.4, fine: 0.17, piece: [1.6, 6], face: 0.25, lay: { top: [-0.5, 0.02], tall: [1.7, 1.2, 2.6], step: 0.74, front: [0.35, 0.5] }, cliff: { top: [-0.05, 0.17], tall: [1.4, 1.1, 1.9], step: 0.6, front: [0.4, 0.45] }, away: -0.4, every: [0.35, 1.5], block: [0.16, 0.62], brim: { every: [0.9, 3], size: [0.28, 0.72] } };
/** The green country's crags in its low steps, small ones, in a few short stretches (kit-rocks.ts cragWall), how much rarer than chalk they show, and the size of their fallen blocks against its. */
export const CROPS = { rarer: 0.16, block: 0.75, lay: { top: [-0.45, -0.08], tall: [1.3, 1, 1.8], step: 0.7, front: [0.4, 0.3] } };
/** Where the chalk hills' steps show their rock: low walls of it (kit-rocks.ts cragWall, in u) in broken stretches, and the blocks fallen from them. `noise` is smooth, 0 to 1. */
export function chalkSteps(runs: readonly BankRun[], noise: (x: number, y: number) => number, yOf: (m: number) => number): { walls: { pts: number[][]; h: number; low: number; face: number }[]; broken: Scree[] } {
  const walls: { pts: number[][]; h: number; low: number; face: number }[] = [], broken: Scree[] = [];
  for (const run of runs) {
    const { pts } = run, loose = !closed(run), first = pts[0], last = pts[pts.length - 1];
    let part: BankRun['pts'] = [], long = 0, next = CHALK.every[0], edge = CHALK.brim.every[0];
    const end = () => {
      if (long > CHALK.piece[0]) {
        const mean = (f: (p: BankRun['pts'][number]) => number) => part.reduce((a, p) => a + f(p), 0) / part.length, h = mean((p) => p.h ?? run.h), drop = mean((p) => p.drop), a = part[0], b = part[part.length - 1];
        const line = part.map((p) => [p.x, p.y]);
        // (cragWall has the drop on a line's right)
        if (-(b.y - a.y) * a.ox + (b.x - a.x) * a.oy < 0) line.reverse();
        walls.push({ pts: line, h: yOf(h), low: yOf(h - drop), face: drop * BANK_LOW.reach * CHALK.face });
      }
      part = part.length ? [part[part.length - 1]] : []; long = 0;
    };
    pts.forEach((p, i) => {
      const q = pts[i - 1], step = q ? Math.hypot(p.x - q.x, p.y - q.y) : 0, clear = !loose || Math.min(Math.hypot(p.x - first.x, p.y - first.y), Math.hypot(p.x - last.x, p.y - last.y)) > CROP.clear;
      if (p.drop >= 0.45 && clear && p.oy < CHALK.away && (edge -= step) < 0) {
        const a = hash(p.x * 1.1, p.y * 2.3), r = CHALK.brim.size[0] + (CHALK.brim.size[1] - CHALK.brim.size[0]) * hash(p.y * 1.9, p.x) ** 2;
        broken.push({ x: p.x + p.ox * 0.2, y: p.y + p.oy * 0.2, h: (p.h ?? run.h) - 0.3 * r, r, seed: a });
        edge = CHALK.brim.every[0] + (CHALK.brim.every[1] - CHALK.brim.every[0]) * a;
      }
      if (p.drop < 0.45 || !clear || p.oy < CHALK.away || noise(p.x * CHALK.fine, p.y * CHALK.fine) < CHALK.from) { end(); part = []; return; }
      if (part.length) long += step;
      part.push(p);
      if ((next -= step) < 0) {
        const a = hash(p.x, p.y * 1.7), b = hash(p.y, p.x * 1.3), out = p.drop * BANK_LOW.reach * (0.75 + 0.75 * b);
        broken.push({ x: p.x + p.ox * out, y: p.y + p.oy * out, h: (p.h ?? run.h) - p.drop, r: CHALK.block[0] + (CHALK.block[1] - CHALK.block[0]) * (1 - b) * (0.4 + 0.6 * a), seed: a });
        next = CHALK.every[0] + (CHALK.every[1] - CHALK.every[0]) * a;
      }
      if (long > CHALK.piece[1]) end();
    });
    end();
  }
  return { walls, broken };
}
