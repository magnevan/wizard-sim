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
import { contactBand, footTufts, mitres, type FootTuft } from './kit-steps';

const M = 1 / 0.6;
/** m: what counts as a thing's foot: everything of it within this of its lowest point. */
const FOOT = 0.12;
/** The film: its reach out from the foot (m) for a small thing and at most, how dark it is at the foot, its colours (grime, moss). */
const FILM = { out: 0.22, outMax: 0.55, alpha: 0.55, grime: 0x34261a, moss: 0x343c1c };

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
      if (!m.isMesh || m.userData.foliage || (m.material as THREE.Material).transparent || !m.visible) return;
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

let filmMat: THREE.Material | undefined;
/**
 * Every foot's film as one mesh (world units), and the tufts for a lawn to lap over them. The film reaches out more
 * round a bigger foot (FILM.out to outMax); its colour drifts from grime to moss along the foot.
 */
export function contactFilm(feet: Foot[]): { mesh: THREE.Mesh | null; tufts: FootTuft[] } {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], tufts: FootTuft[] = [];
  const grime = new THREE.Color(FILM.grime), moss = new THREE.Color(FILM.moss), c = new THREE.Color();
  for (const f of feet) {
    const line = footLine(f);
    let area = 0;
    for (let i = 0; i < f.pts.length; i++) { const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const reach = Math.min(FILM.outMax, FILM.out + 0.12 * Math.sqrt(Math.abs(area) / 2));
    const { inner, outer, alpha } = contactBand(line, true, { out: reach, alpha: FILM.alpha, under: 0.03 });
    const b = pos.length / 3, n = line.length, y = (f.h + 0.006) * M;
    for (let i = 0; i < n; i++) {
      c.copy(grime).lerp(moss, Math.max(0, hash(Math.round(line[i].p[0] * 2), Math.round(line[i].p[1] * 2)) * 1.6 - 0.6));
      pos.push(inner[i][0] * M, y, inner[i][1] * M, outer[i][0] * M, y, outer[i][1] * M);
      col.push(c.r, c.g, c.b, alpha[i], c.r, c.g, c.b, 0);
    }
    for (let i = 0; i < n; i++) { const a = b + 2 * i, d = b + 2 * ((i + 1) % n); idx.push(a, d, a + 1, d, d + 1, a + 1); }
    tufts.push(...footTufts(line, true, f.h));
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
