/**
 * What a tree that has gone out of the way (fade.ts) leaves standing: its trunk cut off low, and this, the sawn face on top of it.
 * A trunk is a hollow shell, so without the face one would look down into it.
 * why: design/2026-12-30-trees-down-to-the-stump
 */
import * as THREE from 'three';

/** The side of the year rings' picture (px). */
const SIZE = 128;
/** How wide (u) the bark round the sawn face is, and a trunk so wide (u, its middle to its bark) has many more year rings than a young one, and a stump twice as high. */
const BARK = 0.07, OLD = 1.5;
/** A loop smaller than this (square u) is a splinter, not wood. */
const LEAST = 0.004;

/** Whether a mesh is a tree's leaves or blossom (cards), its wood, or neither: the shade under it, the lobes that only cast. */
export function treePart(m: THREE.Mesh): 'crown' | 'wood' | null {
  if (m.userData.foliage) return 'crown';
  const mats = [m.material].flat();
  return m.userData.foliageProxy || mats.some((t) => !t.colorWrite || t.transparent) ? null : 'wood';
}

type P = [number, number];
/** One outline of a cut: closed, anticlockwise in (x, z), its area (square u) and its middle. */
export interface Loop { p: P[]; area: number; x: number; z: number }

/** The outlines where the level `y` (world) cuts a tree's wood, the largest (its trunk) first; roots that stand apart there have their own. */
export function trunkAt(obj: THREE.Object3D, y: number): Loop[] {
  const at = new Map<string, P>(), next = new Map<string, string[]>(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  // (by place, not by corner: a trunk's skin has a seam, with its corners twice)
  const key = (x: number, z: number) => { const k = `${Math.round(x * 2000)},${Math.round(z * 2000)}`; if (!at.has(k)) at.set(k, [x, z]); return k; };
  const join = (a: string, b: string) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  obj.updateWorldMatrix(true, true);
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || treePart(m) !== 'wood') return;
    const pos = m.geometry.getAttribute('position'), idx = m.geometry.index, n = idx ? idx.count : pos.count;
    const up = Float64Array.from({ length: pos.count }, (_, i) => v[0].fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).y);
    for (let k = 0; k + 2 < n; k += 3) {
      const c = [0, 1, 2].map((e) => (idx ? idx.getX(k + e) : k + e)), over = c.map((i) => up[i] > y);
      if (over[0] === over[1] && over[1] === over[2]) continue;
      c.forEach((i, e) => v[e].fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
      const cut: string[] = [];
      for (let e = 0; e < 3; e++) {
        const f = (e + 1) % 3;
        if (over[e] === over[f]) continue;
        // from the end that is over it, so both triangles at an edge find the very same point
        const a = over[e] ? v[e] : v[f], b = over[e] ? v[f] : v[e], t = (y - a.y) / (b.y - a.y);
        cut.push(key(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
      }
      if (cut[0] !== cut[1]) { join(cut[0], cut[1]); join(cut[1], cut[0]); }
    }
  });
  const loops: Loop[] = [], done = new Set<string>();
  for (const start of next.keys()) {
    if (done.has(start)) continue;
    const p: P[] = [];
    const on = (from: string) => next.get(from)!.find((q) => !done.has(q));
    done.add(start); p.push(at.get(start)!);
    for (let k = on(start); k; k = on(k)) { done.add(k); p.push(at.get(k)!); }
    // (a skin with a gap in it: what is left lies the other way from where this began)
    for (let k = on(start); k; k = on(k)) { done.add(k); p.unshift(at.get(k)!); }
    let area = 0, x = 0, z = 0;
    p.forEach(([ax, az], i) => { const [bx, bz] = p[(i + 1) % p.length], c = ax * bz - bx * az; area += c / 2; x += (ax + bx) * c; z += (az + bz) * c; });
    if (p.length < 3 || Math.abs(area) < LEAST) continue;
    loops.push({ p: area < 0 ? p.reverse() : p, area: Math.abs(area), x: x / (6 * area), z: z / (6 * area) });
  }
  return loops.sort((a, b) => b.area - a.area);
}

/** Where a tree is cut (world y) and the outlines of its wood there, for a stump `low` u high. */
export interface CutLevel { low: number; y: number; loops: Loop[] }
/** Whether a trunk is an old giant's. */
const giant = (l: Loop | undefined): boolean => !!l && Math.sqrt(l.area / Math.PI) > OLD;
/** Where to cut a tree: `low` over its foot, or twice that for an old giant, whose roots run together no lower. */
export function cutLevel(obj: THREE.Object3D, low: number): CutLevel {
  const y = obj.getWorldPosition(new THREE.Vector3()).y, loops = trunkAt(obj, y + low);
  return giant(loops[0]) ? { low, y: y + low * 2, loops: trunkAt(obj, y + low * 2) } : { low, y: y + low, loops };
}
/** Whether (x, z) lies in the outline. */
export function within(p: readonly P[], x: number, z: number): boolean {
  let odd = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) odd = !odd;
  return odd;
}

const rings = new Map<boolean, THREE.DataTexture>();
/** Year rings round a heart a little off the middle, and a split or two; `old`: many of them. */
function ringsTexture(old: boolean): THREE.DataTexture {
  const have = rings.get(old);
  if (have) return have;
  const px = new Uint8Array(SIZE * SIZE * 4), pale = [178, 156, 130], dark = [136, 112, 88], many = old ? 100 : 34;
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const u = (i + 0.5) / SIZE * 2 - 1, w = (j + 0.5) / SIZE * 2 - 1, a = Math.atan2(w - 0.06, u + 0.08);
    const r = Math.hypot(u + 0.08, w - 0.06) + 0.02 * Math.sin(a * 3 + 1) + 0.012 * Math.sin(a * 7);
    const ring = 0.5 + 0.5 * Math.sin(r * many), split = Math.max(0, 1 - Math.abs(Math.sin((a - 0.7) / 2)) * r * 16 * (old ? 3 : 1)) * (r < 0.8 ? 1 : 0);
    const k = Math.min(1, 0.65 * ring + split + 0.25 * r), at = (j * SIZE + i) * 4;
    for (let c = 0; c < 3; c++) px[at + c] = pale[c] + (dark[c] - pale[c]) * k;
    px[at + 3] = 255;
  }
  const t = new THREE.DataTexture(px, SIZE, SIZE);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  rings.set(old, t);
  return t;
}
/** The sawn face's material: lit, but out of its own tree's shade, which still lies on the ground round it. */
export const sawnMaterial = (old = false): THREE.Material => new THREE.MeshLambertMaterial({ map: ringsTexture(old), color: old ? 0x6c6862 : 0x9c8f84, vertexColors: true });

/** The sawn face of a tree cut at `at`, added to it in its own space, its material as `dress` makes it; null for one with no wood there. */
export function sawnFace(obj: THREE.Object3D, { y, loops }: CutLevel, dress = (m: THREE.Material): THREE.Material => m): THREE.Mesh | null {
  if (!loops.length) return null;
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert(), q = new THREE.Vector3(), pos: number[] = [], uv: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [];
  const up = new THREE.Vector3(0, 1, 0).transformDirection(inv), { x, z } = loops[0], wide = Math.max(...loops[0].p.map((a) => Math.hypot(a[0] - x, a[1] - z)));
  const put = ([a, b]: P, h: number, bark: boolean) => {
    q.set(a, h, b).applyMatrix4(inv); pos.push(q.x, q.y, q.z); nrm.push(up.x, up.y, up.z);
    uv.push(0.5 + (a - x) / wide / 2, 0.5 + (b - z) / wide / 2); col.push(...(bark ? [0.17, 0.13, 0.12] : [1, 1, 1]));
    return pos.length / 3 - 1;
  };
  for (const loop of loops) {
    // (corners closer than the bark is wide would turn its inner edge over)
    let last: P | undefined;
    const p = loop.p.filter((a) => { if (last && Math.hypot(a[0] - last[0], a[1] - last[1]) < BARK) return false; last = a; return true; });
    if (p.length < 3) continue;
    const n = p.length, base = pos.length / 3;
    for (const a of p) put(a, y, false);
    // (anticlockwise in x and z is seen from below)
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(p.map(([a, b]) => new THREE.Vector2(a, b)), [])) idx.push(base + a, base + c, base + b);
    // its bark, a dark band inside the edge
    const rim = p.map((a, i) => {
      const f = p[(i + n - 1) % n], g = p[(i + 1) % n], dx = g[0] - f[0], dz = g[1] - f[1], len = Math.hypot(dx, dz) || 1;
      return [put(a, y + 0.01, true), put([a[0] - (dz / len) * BARK, a[1] + (dx / len) * BARK], y + 0.01, true)];
    });
    // (none where two stems or roots run into each other: that is inside the wood)
    rim.forEach(([a, b], i) => { const [c, d] = rim[(i + 1) % n], e = p[(i + 1) % n], mx = (p[i][0] + e[0]) / 2, mz = (p[i][1] + e[1]) / 2; if (!loops.some((l) => l !== loop && within(l.p, mx, mz))) idx.push(a, b, c, b, d, c); });
  }
  const g = new THREE.BufferGeometry(), set = (name: string, a: number[], size: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
  set('position', pos, 3); set('normal', nrm, 3); set('uv', uv, 2); set('color', col, 3); g.setIndex(idx);
  const m = new THREE.Mesh(g, dress(sawnMaterial(giant(loops[0]))));
  m.name = 'sawn-face';
  m.raycast = () => {};
  obj.add(m);
  m.updateWorldMatrix(true, false);   // (a built scene's matrices stand still: nothing else would place it)
  return m;
}
