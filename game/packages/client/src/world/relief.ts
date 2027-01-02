/**
 * A settled land's ground isn't level to look at (?bentground=0 leaves it so): its roads lie worn in where feet go, between low banks, and its
 * meadows rise and fall. Only the drawing: the sim's floors stay level, and the view puts bodies and spells on the drawn ground (view3d/kit-scene.ts
 * heightAt). Worked out once a load and put into the meshes themselves, so a frame pays only for the finer floor. What stands on the
 * ground is moved whole; what lies along it is bent. It is level under buildings, dug graves, paving and walls, and at every step and edge.
 * why: code/2026-12-27-roads-worn-in
 */
import * as THREE from 'three';
import { GROUND_U, groundFields } from './kit-ground';
import { SLACK, SLACK_ROAD, clearOf, nearAt, reliefAt, riseFrom, setRelief } from './relief-map';
import { runAll } from '../slices';
import { settledLand } from './settled';
import { faceAt, hasSlopes, joinedAt } from './slopes';
import { optOn } from '../dev-options';

const CELL = 0.5;       // u: the ground map's cell (kit-ground.ts)
const CELL_MAX = 1.2;   // u: a floor's longest edge once cut up
const FAR_MAX = 9;   // u: the longest edge anywhere
const RIM = 0.35, TRUE = 0.03;       // u: the same along a floor's rim, where another floor's corners fall elsewhere and a miss is a gap
const DIP = 1.05;       // u: how deep feet wear the middle of a road
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };

/** Work the land's relief out from the ground map last built, or false for a land that has none. */
function* plan(): Generator<{ text?: string }, boolean> {
  const F = groundFields(), S = settledLand();
  if (F && hasSlopes() && (!S || !F.settled || !optOn('bentground'))) { setRelief({ nx: F.nx, ny: F.ny, x0: F.x0, y0: F.y0, cell: CELL, h: new Float32Array(F.nx * F.ny), top: F.top }); return true; }
  if (!F || !S || !F.settled) return false;
  const { nx, ny } = F, N = nx * ny, cell = CELL, far = 1e3, d = new Float32Array(N).fill(far);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i;
    const at = (k: number): [number, number] => [F.x0 + ((k % nx) + 0.5) * cell, F.y0 + (Math.floor(k / nx) + 0.5) * cell], step = (k: number) => Math.abs(F.top[k] - F.top[q]) > 0.02 && !joinedAt(...at(q), ...at(k), F.top[q], F.top[k]);
    if (!F.lawn[q] || F.walled[q] || F.dHard[q] < 0.3 || i === 0 || j === 0 || i === nx - 1 || j === ny - 1 || step(q - 1) || step(q + 1) || step(q - nx) || step(q + nx) || F.houses[q] || F.dug[q]) d[q] = 0;
  }
  const D = Math.SQRT2;
  for (let j = 1; j < ny; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i; d[q] = Math.min(d[q], d[q - 1] + 1, d[q - nx] + 1, d[q - nx - 1] + D, d[q - nx + 1] + D); }
  for (let j = ny - 2; j >= 0; j--) for (let i = nx - 2; i > 0; i--) { const q = j * nx + i; d[q] = Math.min(d[q], d[q + 1] + 1, d[q + nx] + 1, d[q + nx + 1] + D, d[q + nx - 1] + D); }
  yield {};
  // the dip feet have worn: how trodden the ground is round about, so it's deepest down the middle of a path and gone at its edge
  const blur = (a: Float32Array, n: number, s: number) => { const o = new Float32Array(N); for (let q = n * s; q < N - n * s; q++) { let t = 0; for (let k = -n; k <= n; k++) t += a[q + k * s]; o[q] = t / (2 * n + 1); } return o; };
  let trod: Float32Array = Float32Array.from(F.R, (r) => smooth(0.25, 0.75, r)); for (let k = 0; k < 2; k++) trod = blur(blur(trod, 2, 1), 2, nx);
  yield {};
  // slow noise, worked out every 2 u and read between
  const slow = (f: (x: number, y: number) => number) => {
    const w = Math.ceil(nx / 4) + 2, t = new Float32Array(w * (Math.ceil(ny / 4) + 2)); for (let k = 0; k < t.length; k++) t[k] = f(F.x0 + (k % w) * 2, F.y0 + Math.floor(k / w) * 2);
    return (x: number, y: number) => { const a = (x - F.x0) / 2, b = (y - F.y0) / 2, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * w + i; return (t[k] * (1 - u) + t[k + 1] * u) * (1 - v) + (t[k + w] * (1 - u) + t[k + w + 1] * u) * v; };
  };
  const swells = slow((x, y) => (vn(x / 14 + 40, y / 14) - 0.5) * 3), humps = slow((x, y) => vn(x / 4.6, y / 4.6 + 70)), lumps = slow((x, y) => vn(x / 5 + 9, y / 5 + 3));
  const h = new Float32Array(N), near = new Uint8Array(N); yield {};
  for (let q = 0; q < N; q++) {
    if (q % 200_000 === 0) yield {};
    if (F.dWear[q] < 5) near[q] = F.dWear[q] < 2 ? 2 : 1;
    const m = smooth(0.4, 4, d[q] * cell); if (m <= 0) continue;
    const x = F.x0 + ((q % nx) + 0.5) * cell, y = F.y0 + (Math.floor(q / nx) + 0.5) * cell, w = F.dWear[q];
    // (out in the meadow only the long swells: every short one costs corners over the whole land)
    const swell = (swells(x, y) + (w < 10 ? 1.2 * (humps(x, y) - 0.5) * (1 - smooth(5, 10, w)) : 0)) * smooth(0.5, 4, w);
    const bank = w < 5 ? 0.45 * smooth(-0.2, 1.1, w) * (1 - smooth(1.6, 5, w)) * (0.25 + 0.95 * lumps(x, y)) : 0;
    h[q] = m * (swell + bank - DIP * trod[q] * trod[q]);
  }
  const o = new Float32Array(N);
  for (let q = nx + 1; q < N - nx - 1; q++) if (d[q]) o[q] = (h[q] * 4 + 2 * (h[q - 1] + h[q + 1] + h[q - nx] + h[q + nx]) + h[q - nx - 1] + h[q - nx + 1] + h[q + nx - 1] + h[q + nx + 1]) / 16;
  setRelief({ nx, ny, x0: F.x0, y0: F.y0, cell, h: o, near, top: F.top });
  return true;
}

/** A floor's sheet cut into pieces small enough to bend; its rim follows the ground closely, so that floors side by side still meet, and a sloped road its floors. `at`: from the mesh to the land. */
export const cutUp = (g: THREE.BufferGeometry, at3 = new THREE.Matrix4().makeRotationX(-Math.PI / 2)): THREE.BufferGeometry => runAll(cutUpSteps(g, at3));
function* cutUpSteps(g: THREE.BufferGeometry, at3: THREE.Matrix4): Generator<{ text?: string }, THREE.BufferGeometry> {
  const names = Object.keys(g.attributes), at = names.map((n) => g.getAttribute(n) as THREE.BufferAttribute), P = at[names.indexOf('position')];
  const data = at.map((a) => Array.from(a.array as Float32Array)), size = at.map((a) => a.itemSize), pos = data[names.indexOf('position')];
  let count = P.count, tris = g.index ? Array.from(g.index.array) : Array.from({ length: count }, (_, i) => i);
  // the edges by number, three to a triangle, so that the many passes below read arrays and not maps
  let of: number[] = [], edges = 0;
  const [lo, hi, mids, fromLo, fromHi, state, rim] = Array.from({ length: 7 }, () => [] as number[]);   // its corners, its middle (-1: whole), its two halves, whether to cut it (0: not asked, 1 no, 2 yes), 1 if only one triangle has it
  const edge = (a: number, b: number, alone: number): number => { lo.push(Math.min(a, b)); hi.push(Math.max(a, b)); mids.push(-1); fromLo.push(-1); fromHi.push(-1); state.push(0); rim.push(alone); return edges++; };
  const byEnds = new Map<number, number>();
  for (let t = 0; t < tris.length; t++) { const a = tris[t], b = tris[t % 3 === 2 ? t - 2 : t + 1], k = Math.min(a, b) * 4e6 + Math.max(a, b); let n = byEnds.get(k); if (n === undefined) byEnds.set(k, n = edge(a, b, 1)); else rim[n] ^= 1; of.push(n); }
  const e = at3.elements, X = (a: number) => e[0] * pos[a * 3] + e[4] * pos[a * 3 + 1] + e[8] * pos[a * 3 + 2] + e[12], Z = (a: number) => e[2] * pos[a * 3] + e[6] * pos[a * 3 + 1] + e[10] * pos[a * 3 + 2] + e[14];
  const floorY = e[1] * pos[0] + e[5] * pos[1] + e[9] * pos[2] + e[13];   // (a floor is level till it is bent; a ramp's slab meets no slope)
  const len = (a: number, b: number) => Math.hypot(X(a) - X(b), Z(a) - Z(b));
  // an edge is cut while the ground leaves it by more than SLACK, so a level meadow stays coarse and a road's banks get the corners
  const need = (n: number, a: number, b: number) => {
    const l = len(a, b), edge = rim[n] === 1; if (l <= (edge ? RIM : CELL_MAX)) return false; if (l > FAR_MAX) return true;
    const ax = X(a), az = Z(a), bx = X(b), bz = Z(b), ha = reliefAt(ax, az, floorY), hb = reliefAt(bx, bz, floorY);
    const slack = edge ? TRUE : nearAt((ax + bx) / 2, (az + bz) / 2) ? SLACK_ROAD : SLACK;
    for (const t of [0.25, 0.5, 0.75]) if (Math.abs(reliefAt(ax + (bx - ax) * t, az + (bz - az) * t, floorY) - ha - (hb - ha) * t) > slack) return true;
    return false;
  };
  /** Cuts edge n, between corners a and b. */
  const split = (n: number, a: number, b: number): void => {
    if (mids[n] >= 0) return;
    const m = mids[n] = count++;
    for (let k = 0; k < data.length; k++) for (let c = 0; c < size[k]; c++) data[k].push((data[k][a * size[k] + c] + data[k][b * size[k] + c]) / 2);
    fromLo[n] = edge(lo[n], m, rim[n]); fromHi[n] = edge(hi[n], m, rim[n]);
  };
  // always by its longest edge, and again wherever a neighbour has cut an edge of it, till nobody has a corner in the middle of an edge
  // (an edge needs working out once: the ground doesn't move)
  const cut = (n: number, a: number, b: number) => mids[n] >= 0 || (state[n] ||= need(n, a, b) ? 2 : 1) === 2;
  for (let again = true; again;) {
    again = false;
    const next: number[] = [], nextOf: number[] = [];
    for (let t = 0; t < tris.length; t += 3) {
      if (t % 30_000 === 0) yield {};
      let a = tris[t], b = tris[t + 1], c = tris[t + 2], p = of[t], q = of[t + 1], r = of[t + 2];
      if (!(cut(p, a, b) || cut(q, b, c) || cut(r, c, a))) { next.push(a, b, c); nextOf.push(p, q, r); continue; }
      let ab = len(a, b), bc = len(b, c), ca = len(c, a);
      while (ab < bc || ab < ca) { [a, b, c, p, q, r, ab, bc, ca] = [b, c, a, q, r, p, bc, ca, ab]; }
      split(p, a, b);
      const m = mids[p], inner = edge(m, c, 0), am = lo[p] === a ? fromLo[p] : fromHi[p], mb = lo[p] === a ? fromHi[p] : fromLo[p];
      next.push(a, m, c, m, b, c); nextOf.push(am, inner, r, mb, q, inner); again = true;
    }
    tris = next; of = nextOf;
  }
  const o = new THREE.BufferGeometry();
  names.forEach((n, k) => o.setAttribute(n, new THREE.BufferAttribute(new Float32Array(data[k]), size[k])));
  o.setIndex(tris);
  return o;
}

/** The pieces made in code as rock standing out of the ground, each its own shape. */
const ROCK = /^dress\.(crag|outcrop|lawn-stone)$/;
const ROW = 8;   // u: a bent floor is drawn in rows this deep, from the first in view to the last
const seen = new THREE.Frustum(), pv = new THREE.Matrix4();
/** A floor is one mesh over the whole land, so once it is cut up a frame would work on every corner of it: its triangles are put in rows from north to south, and only the rows the camera sees are drawn. */
function drawInRows(m: THREE.Mesh): void {
  const g = m.geometry, t = g.index!.array, p = g.getAttribute('position'), n = t.length / 3; if (n < 2000) return;
  const X = new Float32Array(p.count), Y = new Float32Array(p.count), Z = new Float32Array(p.count); let z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); X[i] = v.x; Y[i] = v.y; Z[i] = v.z; if (v.z < z0) z0 = v.z; if (v.z > z1) z1 = v.z; }
  const rows = Math.floor((z1 - z0) / ROW) + 1, row = new Uint16Array(n), start = new Uint32Array(rows + 1), box = Array.from({ length: rows }, () => new THREE.Box3());
  for (let k = 0; k < n; k++) {
    const r = row[k] = Math.floor(((Z[t[k * 3]] + Z[t[k * 3 + 1]] + Z[t[k * 3 + 2]]) / 3 - z0) / ROW); start[r + 1]++;
    for (let c = 0; c < 3; c++) { const i = t[k * 3 + c]; box[r].expandByPoint(v.set(X[i], Y[i], Z[i])); }
  }
  for (let r = 0; r < rows; r++) start[r + 1] += start[r];
  const at = start.slice(), o = new Uint32Array(t.length);
  for (let k = 0; k < n; k++) { const q = at[row[k]]++ * 3; o[q] = t[k * 3]; o[q + 1] = t[k * 3 + 1]; o[q + 2] = t[k * 3 + 2]; }
  g.setIndex(new THREE.BufferAttribute(o, 1));
  for (const d of [m, ...m.children] as THREE.Mesh[]) if (d.geometry === g) {
    d.onBeforeRender = (_r, _s, cam) => {
      seen.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      let a = 0, b = rows; while (a < b && !seen.intersectsBox(box[a])) a++; while (b > a && !seen.intersectsBox(box[b - 1])) b--;
      g.setDrawRange(start[a] * 3, (start[b] - start[a]) * 3);
    };
    d.frustumCulled = false; d.userData.once = true;   // (till it has been drawn once, behind the loading screen: a big floor sent to the graphics card in play is a hitch)
    d.onAfterRender = () => { g.setDrawRange(0, Infinity); d.frustumCulled = true; };   // (rays read the whole floor)
  }
}
const v = new THREE.Vector3(), up = new THREE.Vector3(), inv = new THREE.Matrix4(), mt = new THREE.Matrix4();
const LIT = 0.5;   // the corners' own normals tilt half as far as the ground, since the shaders take steeper for a side; the light makes up for it (kit-render.ts, the floors' normal)
/** How far the ground falls over 0.8 u from (x, z) towards (dx, dz). A side where it breaks off within that isn't counted: one corner at a cliff's foot tilted by the cliff drew a pale patch over its whole triangle. */
const fall = (x: number, z: number, y: number, dx: number, dz: number) => {
  const here = riseFrom(x, z, y), a = riseFrom(x - dx, z - dz, y) - here, b = here - riseFrom(x + dx, z + dz, y), A = Math.abs(a) < BREAK, B = Math.abs(b) < BREAK;
  return A && B ? a + b : A ? 2 * a : B ? 2 * b : 0;
};
const BREAK = 0.45;   // u over 0.4 u
/** Straight up (`n`), tilted with the ground. */
const tilt = (n: THREE.Vector3, x: number, z: number, y: number) => n.add(v.set(fall(x, z, y, 0.4, 0) * LIT / 0.8, 0, fall(x, z, y, 0, 0.4) * LIT / 0.8)).normalize();
const ROOT = 0.3;   // u: how deep at most a fence goes into a slope, since the floor's sheet may miss the ground's height (SLACK)
const FAR = 1.5;    // u: further than this no stone lies from its own shelf
/** Bend a mesh along the ground, a corner at a time. `film`: the soft shade at things' feet, held clear of the ground. A sloped road's top is lit as if its slope were level (kit-render.ts, the floors' normal), and so is `turf` that isn't cut up: the banks. */
export function* bend(m: THREE.Mesh, floor: boolean, turf = floor, film = false, base?: number | ((x: number, z: number) => number)): Generator<{ text?: string }> {
  if (m.userData.still) return;
  const floorY = (y: number, x: number, z: number): number => (base === undefined ? y : typeof base === 'number' ? base : base(x, z));
  const each = base === undefined && !floor ? m.geometry.userData.each as number[] | undefined : undefined; let stone = 0;
  let g = m.geometry as THREE.BufferGeometry; const p0 = g.getAttribute('position'); if (!p0) return;
  let any = false; for (let i = 0; i < p0.count && !any; i++) { v.fromBufferAttribute(p0, i).applyMatrix4(m.matrixWorld); any = reliefAt(v.x, v.z, floorY(v.y, v.x, v.z)) !== 0; }
  if (!any && !turf) return;
  g = floor ? yield* cutUpSteps(g, m.matrixWorld) : g.clone();
  const p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute; inv.copy(m.matrixWorld).invert();
  for (let i = 0; i < p.count; i++) {
    // (loose stones, many to a mesh: each moved whole, or one beside a drop is torn in two)
    if (each) { while (i >= each[stone * 4]) stone++; const k = stone * 4, d = reliefAt(each[k + 1], each[k + 3], each[k + 2]); if (Math.abs(d) < FAR) p.setY(i, p.getY(i) + d); continue; }   // (one in the water, off every shelf, stays)
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const x = v.x, z = v.z, y = floorY(v.y, x, z);
    if (typeof base === 'function') v.y -= Math.min(ROOT, 0.6 * (Math.abs(fall(x, z, y, 0.4, 0)) + Math.abs(fall(x, z, y, 0, 0.4))));
    v.y += reliefAt(x, z, y) + (film ? clearOf(x, z) : 0); v.applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z);
    if (turf && n && up.fromBufferAttribute(n, i).transformDirection(m.matrixWorld).y > 0.9) { tilt(up.set(0, 1, 0), x, z, y).transformDirection(inv); n.setXYZ(i, up.x, up.y, up.z); }
  }
  p.needsUpdate = true; g.boundingBox = null; g.boundingSphere = null;
  const old = m.geometry; m.geometry = g; for (const c of m.children) if ((c as THREE.Mesh).geometry === old) (c as THREE.Mesh).geometry = g;
  if (floor) drawInRows(m);
}

const THIN = 0.75;   // u
/** Stretch a cliff's rock between the ground above it and the ground below it, a corner at a time: its back stays under the turf where the land falls away behind. `h`, `low`: its shelves, u. */
function stretch(m: THREE.Mesh, h: number, low: number): void {
  const p0 = m.geometry.getAttribute('position'); if (!p0) return;
  const g = m.geometry.clone(), p = g.getAttribute('position') as THREE.BufferAttribute, at: [number, number] = [h, low]; inv.copy(m.matrixWorld).invert();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); faceAt(v.x, v.z, h, low, at);
    const t = Math.min(1, Math.max(0, (v.y - low) / (h - low))); v.y += (at[0] - h) * t + (at[1] - low) * (1 - t);
    const g0 = riseFrom(v.x, v.z, 0); if (v.y < g0 + THIN) v.y = Math.min(v.y, g0 - 0.2);   // (what would lie on the turf as a thin flap goes under it)
    v.applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.boundingBox = null; g.boundingSphere = null; m.geometry = g;
}

/** The height (u) a run of fence stands on near (x, z): its nearest span's. Its own corners don't say, since the top of a wall is as high as the next shelf. */
export const footOf = (spans: readonly (readonly number[])[]) => (x: number, z: number): number => {
  let best = Infinity, h = 0;
  for (const [ax, az, ah, bx, bz, bh] of spans) { const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2; if (d < best) { best = d; h = ah + (bh - ah) * t; } }
  return h / 0.6;
};
/** Lay a built scene over the land's relief, a floor at a time; with the switch off, or on a land that hasn't settled, it stays level. */
export function* layOnReliefSteps(kit: THREE.Object3D, inst: readonly { p?: string; h?: number; low?: number; x: number; y: number; pts?: unknown; x2?: number; spans?: readonly (readonly number[])[] }[]): Generator<{ text?: string }> {
  setRelief(null); GROUND_U.grBent.value = 0;
  if (!hasSlopes() && (!optOn('bentground') || !settledLand())) return;
  yield { text: 'the ground\'s rise and fall' };
  if (!(yield* plan())) return;
  GROUND_U.grBent.value = 1;
  kit.updateMatrixWorld(true);
  const done = new Set<THREE.Object3D>();
  function* go(o: THREE.Object3D, foot?: (x: number, z: number) => number): Generator<{ text?: string }> {
    if (done.has(o)) return; done.add(o);
    const it = typeof o.userData.inst === 'number' ? inst[o.userData.inst] : undefined;
    // (rock that grows out of the ground follows it: moved whole, a wide one hung over a road's dip with its other end buried in the bank)
    if (it?.p && ROCK.test(it.p)) { const all: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) all.push(c as THREE.Mesh); }); for (const c of all) { const was = c.geometry; yield* bend(c, false, false, false, (it.h ?? 0) / 0.6); if (c.geometry !== was) c.geometry.computeVertexNormals(); } return; }
    if (it?.p === 'cliff.face' && it.low !== undefined && hasSlopes()) { const all: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh && !(c as THREE.InstancedMesh).isInstancedMesh) all.push(c as THREE.Mesh); }); for (const c of all) { stretch(c, it.h! / 0.6, it.low / 0.6); done.add(c); } }
    if (it && !it.pts && it.x2 === undefined) { o.position.y += reliefAt(it.x, it.y, it.h === undefined ? undefined : it.h / 0.6); return; }
    if (it?.spans?.length) foot = footOf(it.spans);
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      const root = m.geometry.getAttribute('aRoot') as THREE.InstancedBufferAttribute | undefined, im = m as unknown as THREE.InstancedMesh, floor = m.userData.floor;
      if (root) { for (let i = 0; i < root.count; i++) root.setY(i, root.getY(i) + reliefAt(root.getX(i), root.getZ(i), root.getY(i))); root.needsUpdate = true; }
      else if (im.isInstancedMesh) { for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, mt); v.setFromMatrixPosition(mt).applyMatrix4(m.matrixWorld); mt.elements[13] += reliefAt(v.x, v.z, foot?.(v.x, v.z) ?? v.y); im.setMatrixAt(i, mt); } im.instanceMatrix.needsUpdate = true; }
      else {
        const kids = [...m.children];
        const cut = !!m.userData.slab || (!!floor && floor.mat !== 'water');
        yield* bend(m, cut, cut || !!m.userData.turf, !!m.userData.film, floor ? floor.h / 0.6 : foot);
        for (const c of kids) if ((c as THREE.Mesh).geometry === m.geometry) done.add(c);
        if (floor) yield {};
      }
    }
    for (const c of [...o.children]) yield* go(c, foot);
  }
  for (const c of [...kit.children]) yield* go(c);
  kit.updateMatrixWorld(true);
}
