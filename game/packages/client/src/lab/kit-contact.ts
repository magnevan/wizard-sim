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

/** A thing's foot as found: its outline in plan (metres, world x and z) and the floor's height there (metres). */
export type Foot = { pts: Pt[]; h: number };

/** Feet already found, in their thing's own frame, by piece and scale (every lamp of a scene is one lamp). */
const LOCAL = new Map<string, { pts: THREE.Vector3[] } | null>();
/** Forget the feet found (a new kit: pieces may have changed). */
export function clearFeet() { LOCAL.clear(); }

/**
 * A thing's foot (metres, world), from its solid meshes (foliage and see-through parts left out): the hull of its
 * points within FOOT of its lowest, or null if it has none or stands off the floor (`floor`, metres) by more than 0.2 m.
 * Found once for each `key` in the thing's own frame, and moved to where this one stands.
 */
export function footOf(g: THREE.Object3D, floor: number, key: string): Foot | null {
  g.updateMatrixWorld(true);
  // (a piece drawn from one of several models is told apart by its meshes)
  const ids: number[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) ids.push((o as THREE.Mesh).geometry.id); });
  key += '|' + ids.join(',');
  let local = LOCAL.get(key);
  if (local === undefined) {
    const toLocal = g.matrixWorld.clone().invert(), at = new THREE.Matrix4(), sc = new THREE.Vector3().setFromMatrixScale(g.matrixWorld);
    let lo = Infinity;
    const meshes: { m: THREE.Mesh; at: THREE.Matrix4 }[] = [];
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.foliage || m.userData.foliageProxy || (m.material as THREE.Material).transparent || !m.visible) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const mat = at.multiplyMatrices(toLocal, m.matrixWorld).clone();
      lo = Math.min(lo, m.geometry.boundingBox!.clone().applyMatrix4(mat).min.y); meshes.push({ m, at: mat });
    });
    local = null;
    if (meshes.length) {
      const cut = lo + (FOOT * M) / (sc.y || 1), pts: Pt[] = [], v = new THREE.Vector3();
      for (const { m, at: mat } of meshes) {
        const pos = m.geometry.attributes.position as THREE.BufferAttribute, step = Math.max(1, Math.floor(pos.count / 20000));
        for (let k = 0; k < pos.count; k += step) { v.fromBufferAttribute(pos, k).applyMatrix4(mat); if (v.y <= cut) pts.push([v.x, v.z]); }
      }
      const h = hull(pts);
      if (h.length >= 3) local = { pts: h.map(([x, z]) => new THREE.Vector3(x, lo, z)) };
    }
    LOCAL.set(key, local);
  }
  if (!local) return null;
  const w = local.pts.map((p) => p.clone().applyMatrix4(g.matrixWorld));
  const h = w[0].y / M;
  if (Math.abs(h - floor) > 0.2) return null;
  const pts = thin(w.map((p): Pt => [p.x / M, p.z / M]), 0.08);
  return pts.length >= 3 ? { pts, h } : null;
}

/** The foot's outline with each point's way out (unit), ready for a contact band and tufts. */
function footLine(f: Foot): { p: Pt; out: Pt }[] {
  const n = f.pts.length, c = f.pts.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
  let m = mitres(f.pts, true);
  // (mitres turns right of the way the outline runs: outward for one winding, inward for the other)
  if ((m[0][0] * (f.pts[0][0] - c[0]) + m[0][1] * (f.pts[0][1] - c[1])) < 0) m = m.map(([x, y]): Pt => [-x, -y]);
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
 * halo; grime, with moss in the joint-wide ring at the foot in patches. Pushed onto the arrays of one mesh.
 */
function ringFilm(line: { p: Pt; out: Pt }[], reach: number, h: number, pos: number[], col: number[], idx: number[]) {
  const grime = new THREE.Color(FILM.grime), moss = new THREE.Color(FILM.moss), c = new THREE.Color();
  const n = line.length, b = pos.length / 3, y = (h + 0.006) * M, R = FILM.rings.length;
  for (let i = 0; i < n; i++) {
    const { p, out } = line[i], wander = 0.55 + 0.9 * blots(p[0], p[1]), mossy = Math.max(0, blots(p[0], p[1], 1) * 1.8 - 0.7);
    FILM.rings.forEach(([d, a], r) => {
      // (the inner rings at fixed distances, the dark core never broken; the outer ones' reach wanders)
      const dd = d < 0 ? d : r < R - 2 ? d : d * reach * wander;
      pos.push((p[0] + out[0] * dd) * M, y, (p[1] + out[1] * dd) * M);
      c.copy(grime).lerp(moss, r === 1 ? mossy : mossy * 0.4);
      col.push(c.r, c.g, c.b, a * FILM.alpha);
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
    const reach = Math.min(FILM.outMax, FILM.out + 0.2 * Math.sqrt(Math.abs(area) / 2));
    ringFilm(line, reach, f.h, pos, col, idx);
    tufts.push(...footTufts(line, true, f.h, FILM.tuftStep, FILM.tuft));
  }
  if (!idx.length) return { mesh: null, tufts };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  // (as the steps' contact film: unlit, the same dark over lit and shaded floor, pulled toward the camera so it wins)
  filmMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geo, filmMat);
  mesh.name = 'foot-contact'; mesh.renderOrder = 1; mesh.raycast = () => undefined;
  mesh.userData.noFade = true;   // flat on the floor: never an occluder to fade, and not stood on (view3d/kit-scene.ts)
  return { mesh, tufts };
}

/**
 * The lawn's lap along a building's walls (kit-ground.ts marginGrass), from the plan pieces its contact shade rings
 * (building/contact.ts groundSolids, on the shade mesh as userData.solids): a tuft every FILM.tuftStep along each
 * piece's outline, but none whose root would stand inside another piece of the same building.
 */
export function buildingTufts(g: THREE.Object3D, h: number): FootTuft[] {
  let shade: THREE.Object3D | undefined;
  g.traverse((o) => { if (o.userData.contact && o.userData.solids) shade = o; });
  if (!shade?.parent) return [];
  g.updateMatrixWorld(true);
  const to = shade.parent.matrixWorld, v = new THREE.Vector3();
  const polys = (shade.userData.solids as Pt[][]).map((pl) => pl.map(([x, y]): Pt => { v.set(x * M, 0, y * M).applyMatrix4(to); return [v.x / M, v.z / M]; }));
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
    for (const t of footTufts(line, true, h, FILM.tuftStep, FILM.tuft)) if (!inside([t.x / M + t.nx * 0.12, t.y / M + t.ny * 0.12])) out.push(t);
  }
  return out;
}
