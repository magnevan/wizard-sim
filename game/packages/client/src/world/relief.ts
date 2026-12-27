/**
 * TRIAL (?relief=1, or how strong): ground that isn't level. The floors a land is made of are flat sheets; here the drawn ground swells and
 * dips, and its roads lie sunk between low banks. Only the drawing: the sim's floors stay level. Worked out once a load and put
 * into the meshes themselves, so no frame pays for it but for the finer floor. What stands on the ground is moved whole; what lies along it is bent.
 * It is level under buildings, paving and walls, and at every edge.
 */
import * as THREE from 'three';
import { groundFields } from './kit-ground';
import { settledLand } from './settled';

const CELL = 0.5;       // u: the ground map's cell (kit-ground.ts)
const CELL_MAX = 1.2;   // u: a floor's longest edge once cut up
const FAR_MAX = 9, SLACK = 0.18;   // u: the longest edge anywhere, and how far a floor may miss the ground's true height
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };

let R: { nx: number; ny: number; x0: number; y0: number; cell: number; h: Float32Array } | null = null;
/** How far the drawn ground lies over its level floor at (x, z), u. */
export function reliefAt(x: number, z: number): number {
  if (!R) return 0;
  const fx = (x - R.x0) / R.cell - 0.5, fy = (z - R.y0) / R.cell - 0.5, i = Math.floor(fx), j = Math.floor(fy);
  if (i < 0 || j < 0 || i >= R.nx - 1 || j >= R.ny - 1) return 0;
  const u = fx - i, v = fy - j, q = j * R.nx + i, h = R.h;
  return (h[q] * (1 - u) + h[q + 1] * u) * (1 - v) + (h[q + R.nx] * (1 - u) + h[q + R.nx + 1] * u) * v;
}

/** Work the land's relief out from the ground map last built. */
function plan(amp: number): void {
  const F = groundFields(), S = settledLand();
  R = null;
  if (!F || !S) return;
  const { nx, ny } = F, N = nx * ny, cell = CELL, far = 1e3, d = new Float32Array(N).fill(far);
  const worn = (x: number, y: number) => { const i = Math.floor((x - S.x0) / 0.5), j = Math.floor((y - S.y0) / 0.5); return i < 0 || j < 0 || i >= S.nx || j >= S.ny ? 0 : S.worn[j * S.nx + i]; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i;
    const step = (k: number) => Math.abs(F.top[k] - F.top[q]) > 0.02;
    if (!F.lawn[q] || F.walled[q] || F.dHard[q] < 0.3 || i === 0 || j === 0 || i === nx - 1 || j === ny - 1 || step(q - 1) || step(q + 1) || step(q - nx) || step(q + nx) || worn(F.x0 + (i + 0.5) * cell, F.y0 + (j + 0.5) * cell) === 255) d[q] = 0;
  }
  const D = Math.SQRT2;
  for (let j = 1; j < ny; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i; d[q] = Math.min(d[q], d[q - 1] + 1, d[q - nx] + 1, d[q - nx - 1] + D, d[q - nx + 1] + D); }
  for (let j = ny - 2; j >= 0; j--) for (let i = nx - 2; i > 0; i--) { const q = j * nx + i; d[q] = Math.min(d[q], d[q + 1] + 1, d[q + nx] + 1, d[q + nx + 1] + D, d[q + nx - 1] + D); }
  // the dip feet have worn: how trodden the ground is round about, so it's deepest down the middle of a path and gone at its edge
  const blur = (a: Float32Array, n: number, s: number) => { const o = new Float32Array(N); for (let q = n * s; q < N - n * s; q++) { let t = 0; for (let k = -n; k <= n; k++) t += a[q + k * s]; o[q] = t / (2 * n + 1); } return o; };
  let trod: Float32Array = Float32Array.from(F.R, (r) => smooth(0.25, 0.75, r)); for (let k = 0; k < 2; k++) trod = blur(blur(trod, 2, 1), 2, nx);
  let h = new Float32Array(N);
  for (let q = 0; q < N; q++) {
    const m = smooth(0.4, 4, d[q] * cell); if (m <= 0) continue;
    const x = F.x0 + ((q % nx) + 0.5) * cell, y = F.y0 + (Math.floor(q / nx) + 0.5) * cell, w = F.dWear[q];
    const swell = ((vn(x / 14 + 40, y / 14) - 0.5) * 2.0 + (vn(x / 4.6, y / 4.6 + 70) - 0.5) * 0.8 * (1 - smooth(5, 10, w))) * smooth(0.5, 4, w);
    const bank = 0.3 * smooth(-0.2, 1.1, w) * (1 - smooth(1.6, 5, w)) * (0.25 + 0.95 * vn(x / 5 + 9, y / 5 + 3));
    // (out in the meadow only the long swells: every short one costs corners over the whole land)
    h[q] = amp * m * (swell + bank - 0.7 * trod[q] * trod[q]);
  }
  for (let k = 0; k < 1; k++) { const o = new Float32Array(N); for (let q = nx + 1; q < N - nx - 1; q++) o[q] = d[q] === 0 ? 0 : (h[q] * 4 + 2 * (h[q - 1] + h[q + 1] + h[q - nx] + h[q + nx]) + h[q - nx - 1] + h[q - nx + 1] + h[q + nx - 1] + h[q + nx + 1]) / 16; h = o; }
  R = { nx, ny, x0: F.x0, y0: F.y0, cell, h };
}

let groundSize: readonly number[] = [0, 0];
/** A floor's sheet cut into pieces small enough to bend: each edge by its own length alone, so neighbours still meet. */
function cutUp(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const names = Object.keys(g.attributes), at = names.map((n) => g.getAttribute(n) as THREE.BufferAttribute), P = at[names.indexOf('position')];
  const data = at.map((a) => Array.from(a.array as Float32Array)), size = at.map((a) => a.itemSize), pos = data[names.indexOf('position')];
  let count = P.count, tris = g.index ? Array.from(g.index.array) : Array.from({ length: count }, (_, i) => i);
  const box = new URLSearchParams(location.search).get(location.search.includes('reliefall') ? 'none' : 'kitnear')?.split(',').map(Number);   // (sim; the trial cuts only what a still shows)
  const off = box ? [groundSize[0] / 2, groundSize[1] / 2] : [0, 0];
  const seen = (a: number, b: number, c: number) => { if (!box) return true; const X = [a, b, c].map((i) => pos[i * 3] - off[0]), Y = [a, b, c].map((i) => -pos[i * 3 + 1] - off[1]); return Math.max(...X) > box[0] && Math.min(...X) < box[2] && Math.max(...Y) > box[1] && Math.min(...Y) < box[3]; };
  const mids = new Map<number, number>(), key = (a: number, b: number) => Math.min(a, b) * 4e6 + Math.max(a, b);
  const len = (a: number, b: number) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1]);
  // an edge is cut while the ground leaves it by more than SLACK, so a level meadow stays coarse and a road's banks get the corners
  const need = (a: number, b: number) => {
    const l = len(a, b); if (l <= CELL_MAX) return false; if (l > FAR_MAX) return true;
    const ax = pos[a * 3], ay = pos[a * 3 + 1], bx = pos[b * 3], by = pos[b * 3 + 1], ha = reliefAt(ax, -ay), hb = reliefAt(bx, -by);
    for (const t of [0.25, 0.5, 0.75]) if (Math.abs(reliefAt(ax + (bx - ax) * t, -(ay + (by - ay) * t)) - ha - (hb - ha) * t) > SLACK) return true;
    return false;
  };
  const mid = (a: number, b: number) => {
    const k = key(a, b); let m = mids.get(k);
    if (m === undefined) { m = count++; for (let n = 0; n < data.length; n++) for (let c = 0; c < size[n]; c++) data[n].push((data[n][a * size[n] + c] + data[n][b * size[n] + c]) / 2); mids.set(k, m); }
    return m;
  };
  // always by its longest edge, and again wherever a neighbour has cut an edge of it, till nobody has a corner in the middle of an edge
  const cut = (a: number, b: number) => mids.has(key(a, b)) || need(a, b);
  for (let again = true; again;) {
    again = false;
    const next: number[] = [];
    for (let t = 0; t < tris.length; t += 3) {
      let [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
      if (!(cut(a, b) || cut(b, c) || cut(c, a)) || !seen(a, b, c)) { next.push(a, b, c); continue; }
      let ab = len(a, b), bc = len(b, c), ca = len(c, a);
      while (ab < bc || ab < ca) { [a, b, c] = [b, c, a]; [ab, bc, ca] = [bc, ca, ab]; }
      const m = mid(a, b); next.push(a, m, c, m, b, c); again = true;
    }
    tris = next;
  }
  const o = new THREE.BufferGeometry();
  names.forEach((n, k) => o.setAttribute(n, new THREE.BufferAttribute(new Float32Array(data[k]), size[k])));
  o.setIndex(tris);
  return o;
}

const v = new THREE.Vector3(), inv = new THREE.Matrix4(), mt = new THREE.Matrix4();
const LIT = 0.5;   // the corners' own normals tilt half as far as the ground, since the shaders take steeper for a side; the light makes up for it (kit-render.ts, the floors' normal)
const slope = (x: number, z: number) => v.set(reliefAt(x - 0.4, z) - reliefAt(x + 0.4, z), 0.8 / LIT, reliefAt(x, z - 0.4) - reliefAt(x, z + 0.4)).normalize();
/** Bend a mesh along the ground, a corner at a time. */
function bend(m: THREE.Mesh, floor: boolean): void {
  let g = m.geometry as THREE.BufferGeometry; const p0 = g.getAttribute('position'); if (!p0) return;
  let any = false; for (let i = 0; i < p0.count && !any; i++) { v.fromBufferAttribute(p0, i).applyMatrix4(m.matrixWorld); any = reliefAt(v.x, v.z) !== 0; }
  if (!any && !floor) return;
  if (floor) { const W = window as unknown as { __reliefBefore?: number[] }; (W.__reliefBefore ??= []).push((g.index?.count ?? p0.count) / 3); }
  g = floor ? cutUp(g) : g.clone();
  const p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute; inv.copy(m.matrixWorld).invert();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const x = v.x, z = v.z;
    v.y += reliefAt(x, z); v.applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z);
    if (floor && n && n.getZ(i) > 0.99) { slope(x, z).transformDirection(inv); n.setXYZ(i, v.x, v.y, v.z); }
  }
  p.needsUpdate = true; g.boundingBox = null; g.boundingSphere = null;
  const old = m.geometry; m.geometry = g; for (const c of m.children) if ((c as THREE.Mesh).geometry === old) (c as THREE.Mesh).geometry = g;
}

/** Lay a built scene over the land's relief (its strength `amp`, 0 for none). */
export function layOnRelief(kit: THREE.Object3D, inst: readonly { x: number; y: number; pts?: unknown; x2?: number }[], amp: number, size: readonly number[]): void {
  R = null; groundSize = size;
  if (!amp) return;
  const t = performance.now(); plan(amp); if (!R) return;
  kit.updateMatrixWorld(true);
  const done = new Set<THREE.Object3D>(); let tris = 0;
  const go = (o: THREE.Object3D): void => {
    if (done.has(o)) return; done.add(o);
    const it = typeof o.userData.inst === 'number' ? inst[o.userData.inst] : undefined;
    if (it && !it.pts && it.x2 === undefined) { o.position.y += reliefAt(it.x, it.y); return; }
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      const root = m.geometry.getAttribute('aRoot') as THREE.InstancedBufferAttribute | undefined, im = m as unknown as THREE.InstancedMesh;
      if (root) { for (let i = 0; i < root.count; i++) root.setY(i, root.getY(i) + reliefAt(root.getX(i), root.getZ(i))); root.needsUpdate = true; }
      else if (im.isInstancedMesh) { for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, mt); v.setFromMatrixPosition(mt).applyMatrix4(m.matrixWorld); mt.elements[13] += reliefAt(v.x, v.z); im.setMatrixAt(i, mt); } im.instanceMatrix.needsUpdate = true; }
      else { const kids = [...m.children]; bend(m, !!m.userData.floor && m.userData.floor.mat !== 'water'); for (const c of kids) if ((c as THREE.Mesh).geometry === m.geometry) done.add(c); if (m.userData.floor) tris += (m.geometry.index?.count ?? 0) / 3; }
    }
    for (const c of [...o.children]) go(c);
  };
  for (const c of [...kit.children]) go(c);
  kit.updateMatrixWorld(true);
  (window as unknown as { __relief?: unknown }).__relief = { tris, ms: Math.round(performance.now() - t) };
  console.info(`[relief] ${Math.round(performance.now() - t)} ms, floors of ${tris} triangles`);
}
