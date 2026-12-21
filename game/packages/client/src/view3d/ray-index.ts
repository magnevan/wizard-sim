/**
 * A bounding-volume tree over a fixed set of triangles, to ask "does this segment meet any of them?" without testing
 * every one: the camera fader (fade.ts) asks it of each piece a ray to a wizard crosses, many times a frame, and a
 * cliff run or a floor's side skirt is 50k to over a million triangles under one box. Each triangle is still tested by
 * three's own Ray.intersectTriangle, as Mesh.raycast tests it, so the answer is the same; the tree only skips the
 * triangles whose boxes the segment misses.
 *
 * The tree grows as it is asked: a node is split only when a segment reaches it, so the first query through a big mesh
 * costs a few passes over its triangles (about what testing them all did), the next ones a few dozen boxes, and the
 * parts of a mesh no ray goes near are never sorted. It keeps one number a triangle besides its nodes, and reads the
 * mesh's own positions and index.
 * why: code/2026-12-19-fade-ray-index
 */
import * as THREE from 'three';
import { workAdd } from '@wizard-sim/sim';

/** Triangles a leaf holds at most. */
const LEAF = 8;
/** kid: a leaf for good. */
const NONE = 0xffffffff;

/**
 * How a triangle is tested, as Mesh.raycast tests it by its material's side: 0 front faces only (FrontSide), 1 both
 * (DoubleSide), 2 back faces only (BackSide: its corners reversed, front faces only).
 */
export type Facing = 0 | 1 | 2;

/** The triangles a RayIndex is over. */
export interface Triangles {
  /** corner positions, x, y, z a corner */
  pos: ArrayLike<number>;
  /** each triangle's three corners (null: triangle t is corners 3t..3t+2) */
  corners: ArrayLike<number> | null;
  /** how many triangles */
  count: number;
  /** each triangle's facing, or one for all */
  facing: Uint8Array | Facing;
}

export class RayIndex {
  private readonly pos: ArrayLike<number>;
  private readonly corners: ArrayLike<number> | null;
  private readonly facing: Uint8Array | Facing;
  /** the triangles, each node's a run of it */
  private readonly order: Uint32Array;
  /** each node's box (min x, y, z, max x, y, z) */
  private box: Float64Array;
  /** each node's run in `order`: its start and length */
  private start: Uint32Array;
  private len: Uint32Array;
  /** each node's first child (the second follows it), 0 while not split yet, or NONE: a leaf for good */
  private kid: Uint32Array;
  private nodes = 0;
  private readonly va = new THREE.Vector3();
  private readonly vb = new THREE.Vector3();
  private readonly vc = new THREE.Vector3();
  private readonly hit = new THREE.Vector3();
  private readonly stack: number[] = [];

  constructor(t: Triangles) {
    this.pos = t.pos; this.corners = t.corners; this.facing = t.facing;
    this.order = new Uint32Array(t.count);
    for (let i = 0; i < t.count; i++) this.order[i] = i;
    const cap = 64;
    this.box = new Float64Array(cap * 6); this.start = new Uint32Array(cap); this.len = new Uint32Array(cap); this.kid = new Uint32Array(cap);
    if (t.count) this.bound(this.add(0, t.count));
  }

  get triangles(): number { return this.order.length; }
  /** Nodes made so far (the tree grows as it is asked). */
  get size(): number { return this.nodes; }

  /**
   * Whether `ray` meets one of the triangles within `len` of its origin (in the triangles' own space; its direction a
   * unit vector), and `accept` (if given) takes the hit point: the first such triangle found, not the nearest.
   */
  any(ray: THREE.Ray, len: number, accept?: (point: THREE.Vector3) => boolean): boolean {
    if (!this.nodes) return false;
    const { stack, va, vb, vc, hit, pos, facing } = this;
    const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z, dx = ray.direction.x, dy = ray.direction.y, dz = ray.direction.z;
    stack.length = 0;
    stack.push(0);
    let tested = 0;
    while (stack.length) {
      const id = stack.pop()!;
      if (!this.meetsBox(id, ox, oy, oz, dx, dy, dz, len)) continue;
      if (this.kid[id] === 0) this.split(id);
      const k = this.kid[id];
      if (k !== NONE) { stack.push(k + 1, k); continue; }
      for (let i = this.start[id], e = i + this.len[id]; i < e; i++) {
        const t = this.order[i], f = typeof facing === 'number' ? facing : facing[t];
        va.fromArray(pos as number[], this.corner(t, 0) * 3); vb.fromArray(pos as number[], this.corner(t, 1) * 3); vc.fromArray(pos as number[], this.corner(t, 2) * 3);
        tested++;
        const got = f === 2 ? ray.intersectTriangle(vc, vb, va, true, hit) : ray.intersectTriangle(va, vb, vc, f === 0, hit);
        if (got && (accept ? accept(hit) : ray.origin.distanceTo(hit) <= len)) { workAdd('ray tris fader', tested); return true; }
      }
    }
    workAdd('ray tris fader', tested);
    return false;
  }

  private add(s: number, n: number): number {
    if (this.nodes >= this.len.length) {
      const grow = <T extends Float64Array | Uint32Array>(a: T): T => { const b = new (a.constructor as new (k: number) => T)(a.length * 2); b.set(a); return b; };
      this.box = grow(this.box); this.start = grow(this.start); this.len = grow(this.len); this.kid = grow(this.kid);
    }
    const id = this.nodes++;
    this.start[id] = s; this.len[id] = n; this.kid[id] = 0;
    return id;
  }

  /** A corner's index (k: 0..2) of triangle t. */
  private corner(t: number, k: number): number { return this.corners ? this.corners[t * 3 + k] : t * 3 + k; }

  /** Sets a node's box from its triangles, widened a hair so a segment grazing a face is never lost to rounding. */
  private bound(id: number): void {
    const { pos, order } = this;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = this.start[id], e = i + this.len[id]; i < e; i++) {
      const t = order[i];
      for (let k = 0; k < 3; k++) {
        const c = this.corner(t, k) * 3, x = pos[c], y = pos[c + 1], z = pos[c + 2];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        if (z < z0) z0 = z;
        if (z > z1) z1 = z;
      }
    }
    const pad = 1e-5 * Math.max(1, x1 - x0, y1 - y0, z1 - z0), o = id * 6, b = this.box;
    b[o] = x0 - pad; b[o + 1] = y0 - pad; b[o + 2] = z0 - pad; b[o + 3] = x1 + pad; b[o + 4] = y1 + pad; b[o + 5] = z1 + pad;
  }

  /** A triangle's centre along an axis (times 3). */
  private centre(t: number, ax: number): number {
    const p = this.pos;
    return p[this.corner(t, 0) * 3 + ax] + p[this.corner(t, 1) * 3 + ax] + p[this.corner(t, 2) * 3 + ax];
  }

  /**
   * Splits a node in two at the middle of its triangles' centres along their longest spread; a node of LEAF or fewer,
   * or whose centres all sit together, stays a leaf for good.
   */
  private split(id: number): void {
    const s = this.start[id], n = this.len[id], order = this.order;
    if (n <= LEAF) { this.kid[id] = NONE; return; }
    let ax = 0, mid = 0, spread = 0;
    for (let k = 0; k < 3; k++) {
      let lo = Infinity, hi = -Infinity;
      for (let i = s; i < s + n; i++) { const c = this.centre(order[i], k); if (c < lo) lo = c; if (c > hi) hi = c; }
      if (hi - lo > spread) { spread = hi - lo; ax = k; mid = lo + (hi - lo) / 2; }
    }
    let i = s, j = s + n - 1;
    while (i <= j) {
      if (this.centre(order[i], ax) < mid) i++;
      else { const t = order[i]; order[i] = order[j]; order[j] = t; j--; }
    }
    // a spread too small to halve in floats (or none, or NaN corners) leaves one side empty: a leaf for good
    if (i === s || i === s + n) { this.kid[id] = NONE; return; }
    const a = this.add(s, i - s), b = this.add(i, s + n - i);
    this.bound(a); this.bound(b);
    this.kid[id] = a;
  }

  /** Whether the segment from (ox, oy, oz) along (dx, dy, dz) for `len` meets node id's box (slab by slab). */
  private meetsBox(id: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): boolean {
    const b = this.box, o = id * 6;
    let t0 = 0, t1 = len;
    for (let k = 0; k < 3; k++) {
      const p = k === 0 ? ox : k === 1 ? oy : oz, d = k === 0 ? dx : k === 1 ? dy : dz, lo = b[o + k], hi = b[o + 3 + k];
      if (d === 0) { if (p < lo || p > hi) return false; continue; }
      let u = (lo - p) / d, v = (hi - p) / d;
      if (u > v) { const w = u; u = v; v = w; }
      if (u > t0) t0 = u;
      if (v < t1) t1 = v;
      if (t0 > t1) return false;
    }
    return true;
  }
}
