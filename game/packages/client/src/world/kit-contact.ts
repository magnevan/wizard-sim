/**
 * Where a thing stands on the floor (a planter, a lamp, a sundial, a cart): a soft dark film on the floor round its
 * foot, darkest against it, with a little green of moss in it here and there, so it stands in the paving or the lawn
 * rather than set down on top; and the tufts that let a lawn lap over its foot (kit-ground.ts marginGrass). Its foot
 * is found from the thing itself: the outline round everything of it within FOOT of its lowest point. Laid once when
 * the kit is built, as one mesh; nothing per frame.
 * why: code/2026-12-16-contact-at-the-foot
 */
import * as THREE from 'three';
import type { Pt } from './building/model';
import { footTufts, mitres, type FootTuft } from './kit-steps';

const M = 1 / 0.6;
/** m: what counts as a thing's foot: everything of it within this of its lowest point. */
const FOOT = 0.12;
/** The film: its reach out from the foot (m) for a small thing and at most, how dark it is at the foot, its colours (grime, moss), m along the foot per blot of its noise. */
const FILM = {
  out: 0.35, outMax: 0.8, alpha: 0.85, grime: 0x2e2216, moss: 0x3a4220, blot: 0.35,
  /** rings out from the foot: [m out (negative: tucked under it; past the second, a share of the reach), darkness 0..1] */
  rings: [[-0.03, 1], [0.05, 0.95], [0.4, 0.35], [1, 0]] as [number, number][],
  /** a root's: near black, thinner, and well in under it, since its outline is taken a little wide of it */
  root: { grime: 0x100d0c, moss: 0x14180c, alpha: 0.6, rings: [[-0.3, 1], [-0.02, 0.9], [0.4, 0.4], [1, 0]] as [number, number][] },
  /** broken rock sunk in the ground: gone on both sides of its outline, which runs straight past the hollows between its blocks */
  rock: { grime: 0x2e2216, moss: 0x3a4220, alpha: 0.75, rings: [[-0.6, 0], [-0.02, 0.8], [0.4, 0.35], [1, 0]] as [number, number][] },
  /** the lawn's lap round a foot: m between tufts, and their size against the steps' */
  tuftStep: 0.1, tuft: 1.35,
};

/** The convex hull of plan points (x, z), anticlockwise as seen from above (+y). */
export function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [], hi: Pt[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

/** Points on an outline no closer than `step` apart (a round foot's hull has hundreds), keeping its shape. */
function thin(pts: Pt[], step: number): Pt[] {
  const out: Pt[] = [];
  for (const q of pts) if (!out.length || Math.hypot(q[0] - out[out.length - 1][0], q[1] - out[out.length - 1][1]) >= step) out.push(q);
  if (out.length > 3 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < step) out.pop();
  return out;
}

/** m: how far an outline may stray from the found one when points on a gentle curve are dropped: too little to see. */
const STRAY = 0.01;
/** A closed outline without the points that lie within `stray` of the line past them (a round foot needs no more than SIDE cuts it to). */
function straighten(pts: Pt[], stray: number): Pt[] {
  if (pts.length < 4) return pts;
  const keep = new Set<number>(), n = pts.length, at = (k: number) => pts[k % n];
  const split = (a: number, b: number) => {
    const p = at(a), q = at(b), dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
    let far = -1, most = stray;
    for (let k = a + 1; k < b; k++) { const d = Math.abs((at(k)[0] - p[0]) * dy - (at(k)[1] - p[1]) * dx) / l; if (d > most) { most = d; far = k; } }
    keep.add(a % n); keep.add(b % n);
    if (far >= 0) { split(a, far); split(far, b); }
  };
  // (from its first point to the one farthest off, and back)
  let far = 1;
  for (let k = 2; k < n; k++) if (Math.hypot(pts[k][0] - pts[0][0], pts[k][1] - pts[0][1]) > Math.hypot(pts[far][0] - pts[0][0], pts[far][1] - pts[0][1])) far = k;
  split(0, far); split(far, n);
  const out = pts.filter((_, k) => keep.has(k));
  return out.length >= 3 ? out : pts;
}

/** A thing's foot as found: one piece of its outline where it meets the floor, in plan (metres, world x and z), and the floor's height there (metres); `lap` false: the film alone, no lawn lapping it; `reach` (m): how far its film goes, for an outline that branches; `sunk`: it goes deep into the ground (BURIED) */
export type Foot = { pts: Pt[]; h: number; lap?: boolean; reach?: number; sunk?: boolean };

/** m: the grain the ground contact is found at, how long a straight side may run before it is cut (so the noise wanders along it), and the most a foot piece may be across before a sparse one is cut up. */
const GRAIN = 0.1, SIDE = 0.15, CHUNK = 0.8;
/** m: the most a thing may be across for its foot to follow its own sides (smaller), not the grain's cells (a building-sized set piece: the grain is fine there, and following every side of it costs). */
const EXACT = 3;
/** m: a thing sunk deeper than this is outlined where it comes out of the ground: what is buried of it may reach far wider (a tilted slab of rock). */
const BURIED = 0.3;
/** The same, signed by which way round its points go. */
const turning = (pl: Pt[]) => pl.reduce((s, p, k) => { const q = pl[(k + 1) % pl.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** A closed outline's area (its own units, squared). */
const area = (pl: Pt[]) => Math.abs(turning(pl));

/** Feet already found, in their thing's own frame, by piece and scale (every lamp of a scene is one lamp). */
const LOCAL = new Map<string, { lo: number; outlines: Pt[][]; sunk?: boolean }>();
/** Forget the feet found (a new kit: pieces may have changed). */
export function clearFeet() { LOCAL.clear(); }

/**
 * Where a thing's solid meshes meet the floor, in its own frame: every triangle's part below FOOT over the floor (its
 * origin, y 0; or over its lowest point, if that is higher) marked on a grid of `cell`, then each run of touching
 * cells outlined (its hull). A run that fills little of its hull (the lines of a tent's walls, a fence's rails) is cut
 * into CHUNK squares first, so the outline never closes across an opening. Legs and posts stay apart: a cot is four
 * small feet, a tent's posts each their own. What lies deeper than `from` is left out.
 */
export function contactOutlines(tris: Iterable<[THREE.Vector3, THREE.Vector3, THREE.Vector3]>, cut: number, cell: number, exactSides = true, from = -Infinity): Pt[][] {
  const on = new Set<number>(), key = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768), exact = new Map<number, Pt[]>();
  const mark = (x: number, z: number) => on.add(key(Math.floor(x / cell), Math.floor(z / cell)));
  // (a part's own corners, by cell, so an outline follows the thing's sides rather than the grid's)
  // (only a cell's outermost corner each way, of eight: a hull needs no more, and a big model has thousands a cell)
  const DIRS: Pt[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const keep = (p: Pt) => {
    const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell)), l = exact.get(k);
    if (!l) { exact.set(k, DIRS.map(() => p)); return; }
    for (let d = 0; d < 8; d++) if (p[0] * DIRS[d][0] + p[1] * DIRS[d][1] > l[d][0] * DIRS[d][0] + l[d][1] * DIRS[d][1]) l[d] = p;
  };
  for (const [a, b, c] of tris) {
    if (Math.min(a.y, b.y, c.y) > cut || Math.max(a.y, b.y, c.y) < from) continue;
    // the triangle's part at or below the cut and no deeper than `from`, in plan
    let part = [[a.x, a.z, a.y], [b.x, b.z, b.y], [c.x, c.z, c.y]];
    for (const [at, s] of from > -Infinity ? [[cut, 1], [from, -1]] : [[cut, 1]]) {
      const next: number[][] = [];
      part.forEach((p, k) => {
        const q = part[(k + 1) % part.length], pin = p[2] * s <= at * s;
        if (pin) next.push(p);
        if (pin !== q[2] * s <= at * s) { const t = (at - p[2]) / (q[2] - p[2]); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, at]); }
      });
      part = next;
    }
    if (!part.length) continue;
    const poly = part.map(([x, z]): Pt => [x, z]);
    if (exactSides) poly.forEach(keep);
    // (most of a detailed model's triangles lie in one cell: that cell, and no more to do)
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    const i0 = Math.floor(x0 / cell), j0 = Math.floor(z0 / cell);
    if (i0 === Math.floor(x1 / cell) && j0 === Math.floor(z1 / cell)) { on.add(key(i0, j0)); continue; }
    // its edges (a wall's foot seen from above is a line) and its inside
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k], q = poly[(k + 1) % poly.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (cell / 2)) + 1;
      for (let s = 0; s <= n; s++) mark(p[0] + ((q[0] - p[0]) * s) / n, p[1] + ((q[1] - p[1]) * s) / n);
    }
    // (a steep face seen from above is no wider than its edges: nothing inside it to fill)
    if (poly.length < 3 || Math.abs(poly.reduce((s, p, k) => { const q = poly[(k + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2 < cell * cell) continue;
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
    for (let i = Math.floor(Math.min(...xs) / cell); i <= Math.floor(Math.max(...xs) / cell); i++) for (let j = Math.floor(Math.min(...zs) / cell); j <= Math.floor(Math.max(...zs) / cell); j++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell;
      let inside = false;
      for (let k = 0, l = poly.length - 1; k < poly.length; l = k++) if ((poly[k][1] > z) !== (poly[l][1] > z) && x < ((poly[l][0] - poly[k][0]) * (z - poly[k][1])) / (poly[l][1] - poly[k][1]) + poly[k][0]) inside = !inside;
      if (inside) on.add(key(i, j));
    }
  }
  // runs of touching cells (diagonals too), each outlined
  const seen = new Set<number>(), out: Pt[][] = [];
  const outline = (all: [number, number][]) => {
    const edge = all.filter(([i, j]) => !(on.has(key(i - 1, j)) && on.has(key(i + 1, j)) && on.has(key(i, j - 1)) && on.has(key(i, j + 1))));
    const own = (edge.length ? edge : all).flatMap(([i, j]) => exact.get(key(i, j)) ?? []);
    if (own.length >= 3) { const h = hull(own); if (h.length >= 3) return h; }
    const cells = all.filter(([i, j]) => !(on.has(key(i - 1, j)) && on.has(key(i + 1, j)) && on.has(key(i, j - 1)) && on.has(key(i, j + 1))));
    return hull((cells.length ? cells : all).flatMap(([i, j]): Pt[] => [[i * cell, j * cell], [(i + 1) * cell, j * cell], [(i + 1) * cell, (j + 1) * cell], [i * cell, (j + 1) * cell]]));
  };
  for (const k0 of on) {
    if (seen.has(k0)) continue;
    const run: [number, number][] = [], stack = [k0];
    seen.add(k0);
    while (stack.length) {
      const k = stack.pop()!, i = Math.floor(k / 65536) - 32768, j = (k % 65536) - 32768;
      run.push([i, j]);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const q = key(i + di, j + dj);
        if (on.has(q) && !seen.has(q)) { seen.add(q); stack.push(q); }
      }
    }
    const pl = outline(run), a = area(pl);
    // (of a buried rock only the shell is here, so it always looks sparse)
    if (from === -Infinity && a > CHUNK * CHUNK && (run.length * cell * cell) / a < 0.6) {
      // sparse: cut into squares, each outlined alone
      const by = new Map<string, [number, number][]>(), n = Math.max(1, Math.round(CHUNK / cell));
      for (const c of run) { const k = `${Math.floor(c[0] / n)},${Math.floor(c[1] / n)}`; by.set(k, [...(by.get(k) ?? []), c]); }
      for (const cs of by.values()) out.push(outline(cs));
    } else out.push(pl);
  }
  return out.filter((pl) => pl.length >= 3);
}

/** A mesh's triangles that reach below `cut`, moved by `at` (its points moved once; the rest never made). */
function* trianglesOf(m: THREE.Mesh, at: THREE.Matrix4, cut: number): Generator<[THREE.Vector3, THREE.Vector3, THREE.Vector3]> {
  const pos = m.geometry.attributes.position as THREE.BufferAttribute, idx = m.geometry.index, n = idx ? idx.count : pos.count, e = at.elements;
  // (heights first, for every point: most triangles stand wholly above the cut and need no more)
  const ys = new Float32Array(pos.count);
  for (let k = 0; k < pos.count; k++) ys[k] = e[1] * pos.getX(k) + e[5] * pos.getY(k) + e[9] * pos.getZ(k) + e[13];
  // (one triangle's points, used again for the next: whoever reads them copies what it keeps)
  const t: [THREE.Vector3, THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const of = (k: number) => (idx ? idx.getX(k) : k);
  for (let k = 0; k + 2 < n; k += 3) {
    const a = of(k), b = of(k + 1), c = of(k + 2);
    if (ys[a] > cut && ys[b] > cut && ys[c] > cut) continue;
    t[0].fromBufferAttribute(pos, a).applyMatrix4(at); t[1].fromBufferAttribute(pos, b).applyMatrix4(at); t[2].fromBufferAttribute(pos, c).applyMatrix4(at);
    yield t;
  }
}

/**
 * A thing's feet (metres, world): where its solid meshes (foliage, shadow proxies and see-through parts left out) meet
 * the floor (contactOutlines), laid at the floor's height (`floor`, metres) however deep the piece is sunk in it; none
 * if it stands more than 0.2 m off its floor. Found once for each `key` in the thing's own frame, and moved to where
 * this one stands.
 */
export function feetOf(g: THREE.Object3D, floor: number, key: string): Foot[] {
  g.updateMatrixWorld(true);
  // (a piece drawn from one of several models is told apart by its meshes)
  const ids: number[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) ids.push((o as THREE.Mesh).geometry.id); });
  key += '|' + ids.join(',');
  let local = LOCAL.get(key);
  if (local === undefined) {
    const toLocal = g.matrixWorld.clone().invert(), sc = new THREE.Vector3().setFromMatrixScale(g.matrixWorld);
    let lo = Infinity;
    const meshes: { m: THREE.Mesh; at: THREE.Matrix4; low: number; wide: number }[] = [];
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.foliage || m.userData.foliageProxy || (m.material as THREE.Material).transparent || !m.visible) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const mat = new THREE.Matrix4().multiplyMatrices(toLocal, m.matrixWorld);
      const bb = m.geometry.boundingBox!.clone().applyMatrix4(mat);
      lo = Math.min(lo, bb.min.y); meshes.push({ m, at: mat, low: bb.min.y, wide: Math.max((bb.max.x - bb.min.x) * sc.x, (bb.max.z - bb.min.z) * sc.z) / M });
    });
    local = { lo, outlines: [] };
    if (meshes.length && lo <= (0.2 * M) / (sc.y || 1)) {
      const base = Math.max(lo, 0), cut = base + (FOOT * M) / (sc.y || 1), cell = (GRAIN * M) / (sc.x || 1);
      // (only the parts that reach the floor say how wide its foot is: spread arms over a small base leave it exact)
      const wide = Math.max(0, ...meshes.filter((q) => q.low <= cut).map((q) => q.wide));
      const tris = (function* () { for (const { m, at } of meshes) yield* trianglesOf(m, at, cut); })();
      local.outlines = contactOutlines(tris, cut, cell, wide <= EXACT, (local.sunk = lo < (-BURIED * M) / (sc.y || 1)) ? 0 : undefined);
    }
    LOCAL.set(key, local);
  }
  const v = new THREE.Vector3();
  // (its lowest point in the world, or where it meets its own origin's level if sunk below it, against the floor)
  if (local.outlines.length && v.set(0, Math.max(local.lo, 0), 0).applyMatrix4(g.matrixWorld).y / M - floor > 0.2) return [];
  return local.outlines.map((pl) => {
    const w = pl.map(([x, z]): Pt => { v.set(x, 0, z).applyMatrix4(g.matrixWorld); return [v.x / M, v.z / M]; });
    return { pts: subdivide(straighten(thin(w, 0.04), STRAY), SIDE), h: floor, sunk: local.sunk };
  }).filter((f) => f.pts.length >= 3);
}

/** A closed outline with no side longer than `most` (cut evenly). */
function subdivide(pts: Pt[], most: number): Pt[] {
  const out: Pt[] = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / most);
    for (let s = 0; s < n; s++) out.push([p[0] + ((q[0] - p[0]) * s) / n, p[1] + ((q[1] - p[1]) * s) / n]);
  });
  return out;
}

/** The foot's outline with each point's way out (unit), ready for a contact band and tufts. */
function footLine(f: Foot): { p: Pt; out: Pt }[] {
  const n = f.pts.length, c = f.pts.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
  let m = mitres(f.pts, true);
  // (mitres turns right of the way the outline runs: outward for one winding, inward for the other)
  if (f.reach ? turning(f.pts) < 0 : (m[0][0] * (f.pts[0][0] - c[0]) + m[0][1] * (f.pts[0][1] - c[1])) < 0) m = m.map(([x, y]): Pt => [-x, -y]);
  return f.pts.map((p, i) => { const l = Math.hypot(m[i][0], m[i][1]) || 1; return { p, out: [m[i][0] / l, m[i][1] / l] as Pt }; });
}

/** A hash of a plan point, 0..1. */
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise over the plan, 0..1: hashed every FILM.blot m and eased between (`k` picks one of several). */
function blots(x: number, y: number, k = 0): number {
  const u = x / FILM.blot + k * 17.3, v = y / FILM.blot - k * 9.1, i = Math.floor(u), j = Math.floor(v);
  const e = (f: number) => f * f * (3 - 2 * f), fu = e(u - i), fv = e(v - j);
  const a = hash(i, j) * (1 - fu) + hash(i + 1, j) * fu, b = hash(i, j + 1) * (1 - fu) + hash(i + 1, j + 1) * fu;
  return a * (1 - fv) + b * fv;
}

/**
 * A foot's film: rings out from just under the foot (FILM.rings, each a share of the reach and how dark it is), the
 * outermost's reach wandering along the foot by noise so the edge comes and goes rather than running as an even
 * halo; grime, with moss in the joint-wide ring at the foot in patches. Pushed onto the arrays of one mesh. `deep`: the most a ring may go
 * in under it (m), so a small foot's never comes out on its other side.
 */
function ringFilm(line: { p: Pt; out: Pt }[], reach: number, h: number, pos: number[], col: number[], idx: number[], look: Pick<typeof FILM, 'grime' | 'moss' | 'alpha' | 'rings'>, deep: number) {
  const grime = new THREE.Color(look.grime), moss = new THREE.Color(look.moss), c = new THREE.Color();
  const n = line.length, b = pos.length / 3, y = (h + 0.006) * M, R = look.rings.length;
  for (let i = 0; i < n; i++) {
    const { p, out } = line[i], wander = 0.55 + 0.9 * blots(p[0], p[1]), mossy = Math.max(0, blots(p[0], p[1], 1) * 1.8 - 0.7);
    look.rings.forEach(([d, a], r) => {
      // (the inner rings at fixed distances, the dark core never broken; the outer ones' reach wanders)
      const dd = d < 0 ? Math.max(d, -deep) : r < R - 2 ? d : d * reach * wander;
      pos.push((p[0] + out[0] * dd) * M, y, (p[1] + out[1] * dd) * M);
      c.copy(grime).lerp(moss, r === 1 ? mossy : mossy * 0.4);
      col.push(c.r, c.g, c.b, a * look.alpha);
    });
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let r = 0; r < R - 1; r++) { const a0 = b + i * R + r, a1 = b + j * R + r; idx.push(a0, a1, a0 + 1, a1, a1 + 1, a0 + 1); }
  }
}

let filmMat: THREE.Material | undefined;
/**
 * Every foot's film as one mesh (world units), and the tufts for a lawn to lap over them, bigger and fuller than
 * the steps'. The film reaches out more round a bigger foot (FILM.out to outMax).
 */
export function contactFilm(feet: Foot[]): { mesh: THREE.Mesh | null; tufts: FootTuft[] } {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], tufts: FootTuft[] = [];
  for (const f of feet) {
    const line = footLine(f);
    let area = 0;
    for (let i = 0; i < f.pts.length; i++) { const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const reach = f.reach ?? Math.min(FILM.outMax, FILM.out * Math.min(1, 0.4 + 1.2 * Math.sqrt(Math.abs(area) / 2)) + 0.2 * Math.sqrt(Math.abs(area) / 2));
    ringFilm(line, reach, f.h, pos, col, idx, f.reach ? FILM.root : f.sunk ? FILM.rock : FILM, 0.3 * Math.sqrt(Math.abs(area) / 2));
    if (f.lap !== false) tufts.push(...footTufts(line, true, f.h, FILM.tuftStep, FILM.tuft));
  }
  if (!idx.length) return { mesh: null, tufts };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  // (as the steps' contact film: unlit, the same dark over lit and shaded floor, pulled toward the camera so it wins)
  if (!filmMat) {
    filmMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    filmMat.userData.anyOrder = true;   // nearly one dark tone, so overlapping films look the same drawn in any order (view3d/kit-batch.ts cuts them into tiles)
  }
  const mesh = new THREE.Mesh(geo, filmMat);
  mesh.name = 'foot-contact'; mesh.raycast = () => undefined;
  mesh.renderOrder = 0.5;   // (before the glyph lines, renderOrder 1, so their glow lies over the film, never dimmed by it)
  mesh.userData.film = true;     // (relief.ts holds it a little off a bent ground)
  mesh.userData.noFade = true;   // flat on the floor: never an occluder to fade, and not stood on (view3d/kit-scene.ts)
  return { mesh, tufts };
}

/** A placed building's plan on the ground (u): the outlines its shade rings, and the stretch of wall each door stands in. Null while it has none. */
export function groundPlan(g: THREE.Object3D): { polys: Pt[][]; doors: Pt[][] } | null {
  let shade: THREE.Object3D | undefined;
  g.traverse((o) => { if (o.userData.contact && o.userData.solids) shade = o; });
  if (!shade?.parent) return null;
  g.updateMatrixWorld(true);
  const to = shade.parent.matrixWorld, v = new THREE.Vector3();
  const place = ([x, y]: Pt): Pt => { v.set(x * M, 0, y * M).applyMatrix4(to); return [v.x / M, v.z / M]; };
  return { polys: (shade.userData.solids as Pt[][]).map((pl) => pl.map(place)), doors: ((shade.userData.doors ?? []) as [Pt, Pt][]).map(([a, b]) => [place(a), place(b)]) };
}
/** m: how clear of a door the grass at a building's foot stays. */
const DOOR_CLEAR = 0.3;
/**
 * The lawn's lap along a building's walls (kit-ground.ts marginGrass), from the plan pieces its contact shade rings
 * (building/contact.ts groundSolids, on the shade mesh as userData.solids): a tuft every FILM.tuftStep along each
 * piece's outline, but none whose root would stand inside another piece of the same building or before a door (userData.doors).
 */
export function buildingTufts(g: THREE.Object3D, h: number): FootTuft[] {
  const plan = groundPlan(g);
  if (!plan) return [];
  const { polys, doors } = plan;
  const atDoor = (x: number, y: number) => doors.some(([a, b]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < DOOR_CLEAR;
  });
  const inside = (p: Pt) => polys.some((pl) => {
    let on = false;
    for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) if ((pl[i][1] > p[1]) !== (pl[j][1] > p[1]) && p[0] < ((pl[j][0] - pl[i][0]) * (p[1] - pl[i][1])) / (pl[j][1] - pl[i][1]) + pl[i][0]) on = !on;
    return on;
  });
  const out: FootTuft[] = [];
  for (const pl of polys) {
    let area = 0;
    for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length]; area += a[0] * b[1] - b[0] * a[1]; }
    // (mitres turn right of the way the outline runs: outward when it runs with positive area)
    const m = mitres(pl, true).map(([x, y]): Pt => { const l = Math.hypot(x, y) || 1; return area > 0 ? [x / l, y / l] : [-x / l, -y / l]; });
    const line = pl.map((p, i) => ({ p, out: m[i] }));
    for (const t of footTufts(line, true, h, FILM.tuftStep, FILM.tuft)) if (!atDoor(t.x / M, t.y / M) && !inside([t.x / M + t.nx * 0.12, t.y / M + t.ny * 0.12])) out.push(t);
  }
  return out;
}
