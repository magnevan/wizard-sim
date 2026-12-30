/**
 * The mine of "The evening class", drawn (sim class.ts): the Earth crystal he saws and its slices, his glass Shield on its brass ribs, the
 * class's rods, collars, satchels and books, what they throw, the bell and the timetable, his staff and his saw, the walls he raised and
 * the chalk that comes down. The bodies move by class-people.ts. All of it is read from the world.
 */
import * as THREE from 'three';
import { CLASS, CLASS_PHASE, EL, KNOWS, MAX_BODIES, MAX_SEATS, MAX_WALLS, ROW, TERRAIN, WALL, castNow, classNow, crystalsNow, isVidar, markerOf, moment, roadChalk, rodNow, rowOf, taleEnded, type ClassNow, type World } from '@wizard-sim/sim';
import bellUrl from '../../../../content/assets/class/class-bell.glb?url';
import booksUrl from '../../../../content/assets/class/class-books.glb?url';
import standUrl from '../../../../content/assets/class/class-crystal-stand.glb?url';
import crystalUrl from '../../../../content/assets/class/class-earth-crystal.glb?url';
import rodUrl from '../../../../content/assets/class/class-rod.glb?url';
import sawUrl from '../../../../content/assets/class/class-saw.glb?url';
import staffUrl from '../../../../content/assets/class/class-staff.glb?url';
import timetableUrl from '../../../../content/assets/class/class-timetable.glb?url';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import { vidarDoes } from './class-people';
import type { Glow } from './fx/lights';
import { hash } from './fx/math';
import type { Hands } from './war-wagon';
import { SLIDES, SNAPS } from '../scene-times';

type Ground = (x: number, y: number) => THREE.Vector3;
/** The Shield over him: u high, ribs; s its glass takes to stand, and to be gone. */
const DOME = { high: 4.5, ribs: 6, up: 0.6, gone: 0.28 } as const;
/** Beads in one stream; s that one goes on falling after the last of it left the rod. */
const ROPE = 40, FALLS = 0.3;
const MOST = 24, DROPS = 320, BLOCKS = 200, SHARDS = 46, SPLINTERS = 200, PUFFS = 90;
/** Ways his Arcane runs out along the floor, each as far as the first thing that stands in it. */
const WAYS = 120, RINGS = 7;
/** Rods: how large, and the colour of each element's chip. */
const ROD = 1.65, CHIP: Readonly<Record<number, string>> = { [ROW.water]: '#2fc8b4', [ROW.cold]: '#b4dcff', [ROW.earth]: '#e08a2c', [ROW.bell]: '#7d746a', [ROW.late]: '#e08a2c' }, DARK = '#57514c';
/** The crystals the road's classes were cut from, deeper than the rods' chips, for so much of them shows. */
const CRYSTAL: Readonly<Record<number, string>> = { [ROW.water]: '#22b3a6', [ROW.cold]: '#8fc6ff' };
const EL_COL: Readonly<Record<number, string>> = { [EL.water]: '#2fc8b4', [EL.cold]: '#b4dcff', [EL.earth]: '#e08a2c', [EL.fire]: '#ff8438', [EL.lightning]: '#ffe26a', [EL.ice]: '#b4dcff', [EL.arcane]: '#a66bff' };
/** u from the crystal to the picture's middle past which none of it is drawn. */
const SEEN = 70;
const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), C = new THREE.Color(), CC = new THREE.Color(), O = new THREE.Object3D();
const clamp = (k: number): number => Math.max(0, Math.min(1, k)), smooth = (k: number): number => { const c = clamp(k); return c * c * (3 - 2 * c); };
const GLASS_V = /* glsl */ `varying vec3 vN, vW, vP; void main() { vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
/** Clear glass that shows at its rim and where the sun lies on it, with cracks that spread as it wears. Its colours are premultiplied. */
const GLASS_F = /* glsl */ `
varying vec3 vN, vW, vP; uniform float uUp, uWorn, uHit, uTime;
vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float crack(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), r = g + h2(i + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else b = min(b, d); } return sqrt(b) - sqrt(a); }
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float rim = pow(1.0 - abs(dot(n, v)), 2.6), high = vP.y;
  if (high > uUp * 1.02) discard;
  float sun = pow(max(0.0, dot(reflect(-normalize(vec3(-0.55, 0.7, 0.35)), n), v)), 160.0);
  float band = smoothstep(0.018, 0.0, abs(fract(atan(vP.z, vP.x) * 1.9 + high * 0.55) - 0.5) - 0.05) * smoothstep(0.1, 0.7, high) * smoothstep(1.0, 0.6, high) * 0.12;
  float edge = smoothstep(0.1, 0.0, uUp - high) * step(uUp, 0.999);
  vec2 q = vec2(atan(vP.z, vP.x) * 2.3, high * 3.2); float c = crack(q), web = smoothstep(0.045, 0.0, c) * smoothstep(1.0 - uWorn, 1.15 - uWorn, h2(floor(q * 0.6)).x + 0.25 * uWorn) * step(0.02, uWorn);
  vec3 gold = vec3(1.0, 0.86, 0.56); float a = 0.02 + 0.36 * rim + 0.09 * uHit;
  vec3 col = gold * a + vec3(1.0, 0.97, 0.9) * (0.1 * sun + band + 0.62 * web + 0.6 * edge + 0.3 * uHit * rim);
  gl_FragColor = vec4(col, clamp(a * 0.62 + 0.35 * web + 0.08 * sun, 0.0, 0.85));
}`;
/** His Arcane let go: it runs out along the floor in tongues, white-hot at the front and dark violet behind, and stops at whatever stands there. v: the way (turns) and the share of it. */
const FRONT_V = /* glsl */ `attribute vec2 aV; varying vec2 v; varying vec3 vW; void main() { v = aV; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRONT_F = /* glsl */ `
varying vec2 v; varying vec3 vW; uniform float uT, uTime;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float no(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
void main() {
  float a = v.x * 6.2832, n = no(vW.xz * 1.1 + uTime) * 0.55 + no(vW.xz * 3.1 - uTime * 1.6) * 0.45, tongue = no(vec2(cos(a), sin(a)) * 9.0 + vec2(0.0, v.y * 2.0 - uTime));
  float front = smoothstep(0.62, 0.98, v.y + 0.3 * (tongue - 0.5)) * smoothstep(1.0, 0.94, v.y), body = smoothstep(0.05, 0.5, v.y) * smoothstep(1.0, 0.8, v.y) * smoothstep(0.3, 0.75, n + 0.25 * v.y);
  float k = (1.0 - uT) * (0.4 + 0.6 * uT + 0.6 * (1.0 - uT));
  vec3 c = mix(vec3(0.26, 0.05, 0.5), vec3(0.95, 0.22, 0.85), smoothstep(0.2, 0.8, body * n + 0.7 * front)); c = mix(c, vec3(1.0, 0.86, 1.0), smoothstep(0.55, 1.0, front * (0.4 + n)));
  float al = clamp(0.62 * body + 0.95 * front, 0.0, 1.0) * k; if (al < 0.01) discard;
  gl_FragColor = vec4(c * al, al * 0.9);
}`;
const BLOB_F = /* glsl */ `varying vec2 v; varying vec4 c; void main() { float d = length(v) * 2.0, a = smoothstep(1.0, 0.25, d) * c.a; if (a < 0.004) discard; gl_FragColor = vec4(c.rgb * a, a); }`;

/** A block of quarried chalk, 1 u to a side: its edges worn round, its faces broken by hand, stained at its foot and pale along its edges. */
function block(): THREE.BufferGeometry {
  const N = 9, g = new THREE.BoxGeometry(1, 1, 1, N, N, N), p = g.attributes.position as THREE.BufferAttribute, tone = new Float32Array(p.count * 3);
  const n = (x: number, y: number, z: number, s: number): number => { const f = (v: number): [number, number] => { const i = Math.floor(v), u = v - i; return [i, u * u * (3 - 2 * u)]; }, [i, u] = f(x), [j, v] = f(y), [k, t] = f(z), h = (a: number, b: number, c: number): number => hash((i + a) * 12.9 + (j + b) * 78.2 + (k + c) * 37.7 + s), m = (a: number, b: number, q: number): number => a + (b - a) * q; return m(m(m(h(0, 0, 0), h(1, 0, 0), u), m(h(0, 1, 0), h(1, 1, 0), u), v), m(m(h(0, 0, 1), h(1, 0, 1), u), m(h(0, 1, 1), h(1, 1, 1), u), v), t) - 0.5; };
  for (let k = 0; k < p.count; k++) {
    V.fromBufferAttribute(p, k);
    const a = [Math.abs(V.x), Math.abs(V.y), Math.abs(V.z)].sort((q, r) => r - q), edge = clamp((a[1] - 0.36) / 0.14), at = V.clone(), big = 0.1, chip = edge * Math.max(0, n(at.x * 4 + 9, at.y * 4, at.z * 4, 5)) * 0.24;
    V.multiplyScalar(1 - 0.07 * edge ** 2 - 0.05 * clamp((a[2] - 0.36) / 0.14) - chip);
    p.setXYZ(k, V.x + big * n(at.x * 2.6 + 5, at.y * 2.6, at.z * 2.6, 1), V.y + big * n(at.x * 2.6, at.y * 2.6 + 5, at.z * 2.6, 2), V.z + big * n(at.x * 2.6, at.y * 2.6, at.z * 2.6 + 5, 3));
    const l = (0.86 + 0.3 * n(at.x * 5, at.y * 9, at.z * 5, 4) + 0.12 * edge) * (0.66 + 0.34 * smooth((at.y + 0.5) / 0.55));
    tone.set([l, l * (0.965 + 0.02 * at.y), l * (0.9 + 0.05 * at.y)], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(tone, 3)); g.computeVertexNormals(); return g;
}
/** How far down, as a share, the fallen hill has run at `u` across it. */
const lobe = (u: number): number => 0.62 + 0.24 * Math.sin(u * 9 + 1) + 0.16 * Math.sin(u * 23);
/** The hill on its way over the green: a tongue of broken chalk and torn turf, 1 u long (z) before it goes, thick at its front, u wide. */
function tongue(wide: number, long: number): THREE.BufferGeometry {
  const NX = 54, NZ = 34, g = new THREE.PlaneGeometry(wide, long, NX, NZ).rotateX(-Math.PI / 2).translate(0, 0, long / 2), p = g.attributes.position as THREE.BufferAttribute, tone = new Float32Array(p.count * 3); const chalk = new THREE.Color('#e2d9c8'), dust = new THREE.Color('#b9ab95'), soil = new THREE.Color('#6a5442');
  for (let k = 0; k < p.count; k++) {
    const u = (p.getX(k) / wide + 0.5), v = p.getZ(k) / long, r = hash(k * 1.37), r2 = hash(k * 2.91 + 7), in2 = clamp((lobe(u) - v) / 0.2) * clamp(Math.min(u, 1 - u) / 0.1), high = Math.sqrt(in2) * (0.55 + 0.75 * r * r + 0.55 * Math.max(0, Math.sin(u * 31 + v * 17)));
    p.setXYZ(k, p.getX(k) + (r - 0.5) * 0.5, in2 > 0 ? high : -0.6, p.getZ(k) + (r2 - 0.5) * 0.7);
    C.copy(r2 > 0.7 ? dust : r2 < 0.1 ? soil : chalk).multiplyScalar(0.72 + 0.4 * r); if (in2 < 0.35) C.lerp(soil, 0.45); tone.set([C.r, C.g, C.b], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(tone, 3)); const out = g.toNonIndexed(); out.computeVertexNormals(); return out;
}
/** What stands up out of a cut crystal: thin points of Cold, or rounded swells of Water. */
function grows(cold: boolean, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group(), N = cold ? 9 : 5;
  for (let k = 0; k < N; k++) {
    const a = k * 2.4, off = k ? 0.16 + 0.26 * hash(k + 4) : 0, high = (cold ? 1.5 : 1.15) * (k ? 0.45 + 0.4 * hash(k * 3) : 1), wide = cold ? 0.13 + 0.06 * hash(k) : 0.3 - 0.03 * k;
    const geo = cold ? new THREE.ConeGeometry(wide, high, 5) : new THREE.LatheGeometry([[0.02, 0], [1, 0.04], [0.92, 0.35], [0.62, 0.68], [0.24, 0.92], [0.01, 1]].map(([r, y]) => new THREE.Vector2(r * wide, (y - 0.5) * high)), 14);
    const m = new THREE.Mesh(geo, mat); m.position.set(Math.cos(a) * off, 1.45 + high / 2, Math.sin(a) * off); m.rotation.set(Math.sin(a) * off * 0.9, k, -Math.cos(a) * off * 0.9); m.castShadow = true; m.raycast = () => {}; g.add(m);
  }
  return g;
}
/** Where the crystal comes up out of the floor: points of it that nobody has sawn yet, leaning away from it on the sides he doesn't stand at. */
function foot(mat: THREE.MeshStandardMaterial, chalk: THREE.Material, block0: THREE.BufferGeometry): THREE.Group {
  const g = new THREE.Group(), N = 11, lump = block(), flat0 = block0.toNonIndexed().attributes.uv;
  // (they wear a piece of the block's own picture, whose sheet is empty between its sides: its largest triangle)
  let big = 0, most = 0; const uv = (n: number): THREE.Vector2 => new THREE.Vector2(flat0.getX(n), flat0.getY(n));
  for (let n = 0; n < flat0.count; n += 3) { const area = Math.abs(uv(n + 1).sub(uv(n)).cross(uv(n + 2).sub(uv(n)))); if (area > most) { most = area; big = n; } }
  const o = uv(big), e1 = uv(big + 1).sub(o), e2 = uv(big + 2).sub(o);
  for (let k = 0; k < N; k++) {
    const a = -2.1 + 4.2 * (k / (N - 1)) + 0.25 * (hash(k) - 0.5), off = 0.98 + 0.26 * hash(k + 4), high = 0.75 + 1.3 * hash(k * 3 + 1), wide = 0.15 + 0.13 * hash(k + 9), lean = 0.22 + 0.3 * hash(k + 2);
    const m = new THREE.Mesh(new THREE.LatheGeometry([[wide * 0.9, -0.9], [wide * 0.95, 0], [wide, high * 0.72], [0.01, high]].map(([r, y]) => new THREE.Vector2(r, y)), 6), mat), p = m.geometry.attributes.position;
    const t = m.geometry.attributes.uv; for (let n = 0; n < t.count; n++) { const a1 = 0.1 + 0.35 * t.getX(n), a2 = 0.1 + 0.35 * t.getY(n); t.setXY(n, o.x + e1.x * a1 + e2.x * a2, o.y + e1.y * a1 + e2.y * a2); }
    // (dark where it comes out of the floor, clear at the point)
    m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count * 3 }, (_, n) => 0.45 + 0.75 * Math.max(0, p.getY(Math.floor(n / 3)) / high)), 3));
    m.position.set(Math.cos(a) * off, 0, Math.sin(a) * off); m.rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean); m.castShadow = true; m.raycast = () => {}; g.add(m);
    const c = new THREE.Mesh(lump, chalk), size = 0.16 + 0.2 * hash(k + 6); c.position.set(Math.cos(a + 0.19) * (off + 0.28), size * 0.3, Math.sin(a + 0.19) * (off + 0.28)); c.rotation.set(0, k * 1.9, 0); c.scale.setScalar(size); c.castShadow = c.receiveShadow = true; c.raycast = () => {}; g.add(c);
  }
  return g;
}
/** A schoolchild's white collar: a wide flat ring that falls over the shoulders, open in front. */
function collar(): THREE.BufferGeometry {
  const N = 20, at: number[] = [], index: number[] = [];
  for (let k = 0; k <= N; k++) { const u = k / N, a = (u - 0.5) * (Math.PI * 2 - 0.42) - Math.PI / 2, tip = Math.exp(-((Math.min(u, 1 - u) / 0.06) ** 2)); for (const [r, y] of [[0.17, 0.1], [0.3, 0.05], [0.42 + 0.08 * tip, -0.07 - 0.1 * tip]] as const) at.push(Math.cos(a) * r, y, Math.sin(a) * r); if (k) for (const q of [0, 1]) { const b = k * 3 + q, c = b - 3; index.push(c, b, c + 1, b, b + 1, c + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
const merged = (root: THREE.Object3D, name: string): { geo: THREE.BufferGeometry; mat: THREE.Material } | null => { root.updateMatrixWorld(true); const m = root.getObjectByName(name) as THREE.Mesh | undefined; return m?.isMesh ? { geo: m.geometry.clone().applyMatrix4(m.matrixWorld), mat: m.material as THREE.Material } : null; };

/** The floor breaking up round the crystal: lines that wander out from it and fork, flat, in the order they open; `ends`: how many corners are drawn at each slice taken. */
function cracks(inside: (x: number, z: number) => boolean, wide: number, reach: number): { geo: THREE.BufferGeometry; ends: number[] } {
  const at: number[] = [], tone: number[] = [], ends: number[] = [], LIP = [0.92, 0.88, 0.8], LITWALL = [0.42, 0.34, 0.27], DEEP = [0.045, 0.034, 0.03];
  const line = (x: number, z: number, a: number, long: number, w0: number, seed: number, forks: number): void => {
    // its middle line first, then two sides that meet at every corner, each jagged by itself
    const pts: [number, number][] = [[x, z]]; let turn = a;
    for (let s = 0, n = 0; s < long; n++) {
      const step = 0.22 + 0.4 * hash(seed + n * 3.1), way = turn + (hash(seed + n * 7.7) - 0.5) * 1.7, [px, pz] = pts[pts.length - 1], nx = px + Math.cos(way) * step, nz = pz + Math.sin(way) * step;
      if (!inside(nx, nz)) break;
      pts.push([nx, nz]); s += step; turn = a + (way - a) * 0.45;
      if (forks > 0 && n % 5 === 3) line(nx, nz, a + (hash(seed + n) > 0.5 ? 0.85 : -0.85), (long - s) * 0.55, w0 * (1 - s / long) * 0.65, seed + n * 13, forks - 1);
    }
    // across it, from its north side: a chipped pale lip, the wall the sun gets down to, the dark, and the wall in shade
    let was: [number, number][] | null = null;
    pts.forEach(([px, pz], n) => {
      const [ax, az] = pts[Math.max(0, n - 1)], [bx, bz] = pts[Math.min(pts.length - 1, n + 1)], d = Math.hypot(bx - ax, bz - az) || 1, w = w0 * (1 - n / (pts.length - 1 || 1)) ** 0.8, up = bx - ax >= 0 ? -1 : 1, nx = (-(bz - az) / d) * up, nz = ((bx - ax) / d) * up;
      const j = (q: number): number => 0.6 + 0.8 * hash(seed + n * 5 + q), now = [-1.5 * j(1), -0.95 * j(2), -0.25, 0.95 * j(3)].map((o): [number, number] => [px - nx * o * w * -1, pz - nz * o * w * -1]);
      if (was) for (let q = 0; q < 3; q++) for (const [c, k] of [[was, q], [now, q], [was, q + 1], [was, q + 1], [now, q], [now, q + 1]] as const) { at.push(c[k][0], 0, c[k][1]); tone.push(...(q === 0 ? LIP : q === 1 ? (k === 1 ? LITWALL : DEEP) : DEEP)); }
      was = now;
    });
  };
  for (let k = 0; k < 4; k++) { for (let j = 0; j < 3; j++) { const a = (j + k / 4) * Math.PI / 1.5 + 0.4; line(Math.cos(a) * 0.5, Math.sin(a) * 0.5, a, (0.5 + 0.17 * k + 0.33 * hash(k * 5 + j)) * reach, wide * (0.8 + 0.2 * k), 100 * k + 17 * j, 1); } ends.push(at.length / 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); return { geo, ends };
}

/** s his Arcane takes to run out. */
const LETS = 0.6;
/** u from (x, y) along `a` (radians) to the first wall there of rock, but for the crystal at his back. */
function clearTo(w: World, vidar: number, x: number, y: number, a: number): number {
  const wl = w.walls, dx = Math.cos(a), dy = Math.sin(a), c = markerOf(w.def, 'crystal-0')!; let best = 99;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (wl.type[k] !== WALL.rock || (wl.owner[k] !== TERRAIN && !isVidar(w, wl.owner[k]) && wl.owner[k] >= MAX_SEATS) || Math.hypot((wl.x1[k] + wl.x2[k]) / 2 - c.x, (wl.y1[k] + wl.y2[k]) / 2 - c.y) < 1.3 || vidar < 0) continue;
    const ex = wl.x2[k] - wl.x1[k], ey = wl.y2[k] - wl.y1[k], d = dx * ey - dy * ex; if (Math.abs(d) < 1e-6) continue;
    const px = wl.x1[k] - x, py = wl.y1[k] - y, r = (px * ey - py * ex) / d, u = (px * dy - py * dx) / d;
    if (r > 0 && u >= 0 && u <= 1) best = Math.min(best, r);
  }
  return best;
}

export class ClassView {
  private readonly floor: THREE.Mesh; private readonly opens: number[]; private readonly gash: THREE.Mesh;
  private readonly group = tag(new THREE.Group(), 'props');
  /** What is only drawn near the mine; the class itself is wherever its pupils are. */
  private readonly mine = new THREE.Group();
  /** The crystals before the classes along the roads (sim lessons.ts), by their row. */
  private readonly stands = new Map<number, THREE.Group>();
  private readonly crystal = new THREE.Group(); private readonly states: THREE.Object3D[] = []; private readonly slabs: THREE.Object3D[] = [];
  private readonly dome = new THREE.Group(); private readonly glass: THREE.ShaderMaterial; private readonly ribs = new THREE.Group();
  private readonly front: THREE.Mesh; private readonly frontMat: THREE.ShaderMaterial; private readonly ways = new Float32Array(WAYS + 1); private let0 = -1; private readonly kerf: THREE.Mesh; private readonly hill: THREE.Mesh;
  private readonly staff = new THREE.Group(); private readonly halves = new THREE.Group(); private readonly saw = new THREE.Group();
  private readonly bell = new THREE.Group(); private readonly swings = new THREE.Group(); private readonly board = new THREE.Group();
  private rods: { haft: THREE.InstancedMesh; chip: THREE.InstancedMesh } | null = null; private books: { stack: THREE.InstancedMesh; loose: THREE.InstancedMesh } | null = null;
  private readonly collars: THREE.InstancedMesh; private readonly bags: THREE.InstancedMesh; private readonly flaps: THREE.InstancedMesh;
  private readonly blocks: THREE.InstancedMesh; private readonly drops: THREE.InstancedMesh; private readonly rope: THREE.InstancedMesh; private readonly ice: THREE.InstancedMesh; private readonly shards: THREE.InstancedMesh; private readonly splinters: THREE.InstancedMesh; private readonly blobs: THREE.InstancedMesh; private readonly alphas: THREE.InstancedBufferAttribute;
  /** The last throw of each of the class: from where, to where, of which row, and when it left the rod. */
  private readonly flung = new Map<number, { from: THREE.Vector3; to: THREE.Vector3; row: number; at: number }>();
  private readonly places = new Map<number, [number, number]>();
  /** u the village's green lies under the mine's floor. */
  private below = 10;
  private def: World['def'] | null = null; private t = -1; private shut = false; private since = 0; private burst = -9; private pool = 1; private hit = 0;
  private counts = { drops: 0, blobs: 0 };

  constructor(private readonly parent: THREE.Object3D, private readonly glow: Glow) {
    this.group.name = 'class';
    const load = (url: string, use: (s: THREE.Group) => void): void => { void modelLoader().loadAsync(url).then(({ scene }) => { scene.traverse((o) => { o.raycast = () => {}; const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; moodLit(m.material as THREE.Material); } }); use(scene); }).catch((e) => console.warn(`no ${url} to draw`, e)); };
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow = true): THREE.InstancedMesh => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.frustumCulled = false; q.castShadow = q.receiveShadow = shadow; q.raycast = () => {}; this.group.add(q); return q; };
    const lit = (color: string, roughness = 0.9, metalness = 0): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness }); moodLit(m); return m; };
    load(crystalUrl, (s) => { for (let k = 0; k < 4; k++) { const o = s.getObjectByName(`state-${k}`)!; this.states.push(o); this.crystal.add(o); } const slab = s.getObjectByName('slice')!; for (let k = 0; k < 3; k++) { const o = slab.clone(); this.slabs.push(o); this.crystal.add(o); }  const mat = new Set<THREE.MeshStandardMaterial>(); this.crystal.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m) mat.add(m); }); for (const m of mat) { m.emissiveMap = m.map; m.emissive.set('#ffb655'); m.emissiveIntensity = 0.6; m.color.set('#f2e6b8'); m.roughness = 0.25; } const raw = ([...mat][0]).clone(); raw.flatShading = true; raw.vertexColors = true; raw.emissiveIntensity = 0.4; moodLit(raw); const chalk = lit('#efe5d3', 0.98); chalk.vertexColors = true; this.crystal.add(foot(raw, chalk, (this.states[0] as THREE.Mesh).geometry)); });
    load(staffUrl, (s) => { const whole = s.getObjectByName('whole')!, top = s.getObjectByName('top')!, bottom = s.getObjectByName('bottom')!; this.staff.add(whole); this.halves.add(top, bottom); });
    load(sawUrl, (s) => this.saw.add(s)); load(timetableUrl, (s) => this.board.add(s)); load(bellUrl, (s) => this.swings.add(s));
    // (one stand and one cut block for both; what still grows out of it is its element's: smooth swells for Water, thin points for Cold)
    load(standUrl, (s) => { for (const row of [ROW.water, ROW.cold]) { const o = new THREE.Group(), c = s.clone(); let of: THREE.MeshStandardMaterial | null = null; c.getObjectByName('crystal')!.traverse((q) => { const g = q as THREE.Mesh; if (!g.isMesh) return; of = (g.material as THREE.MeshStandardMaterial).clone(); of.color.set(CRYSTAL[row]); of.emissive.set(CRYSTAL[row]); of.emissiveIntensity = 0.3; of.roughness = 0.2; moodLit(of); g.material = of; g.scale.y = 0.62; g.position.y += 0.05; }); o.add(c, grows(row === ROW.cold, of!)); o.visible = false; this.stands.set(row, o); this.group.add(o); } });
    load(rodUrl, (s) => { const h = merged(s, 'haft')!, c = merged(s, 'chip')!; this.rods = { haft: many(h.geo, h.mat, MOST), chip: many(c.geo, new THREE.MeshBasicMaterial({ map: (c.mat as THREE.MeshStandardMaterial).map }), MOST, false) }; });
    load(booksUrl, (s) => { const a = merged(s, 'books')!, l = s.getObjectByName('loose')!; l.position.set(0, 0, 0); const b = merged(s, 'loose')!; this.books = { stack: many(a.geo, a.mat, 16), loose: many(b.geo, b.mat, 48) }; });
    const linen = lit('#ffffff'), hide = lit('#8a5230'), dark = lit('#6e3f24'); linen.side = THREE.DoubleSide;
    this.collars = many(collar(), linen, MOST); this.bags = many(new THREE.BoxGeometry(0.46, 0.36, 0.2, 2, 2, 2), hide, MOST); this.flaps = many(new THREE.BoxGeometry(0.48, 0.2, 0.23), dark, MOST);
    const stone = lit('#efe5d3', 0.98); stone.vertexColors = true; this.blocks = many(block(), stone, BLOCKS);
    const rubble = lit('#ffffff', 1); rubble.vertexColors = true; this.hill = new THREE.Mesh(tongue(34, 17), rubble); this.hill.castShadow = this.hill.receiveShadow = true; this.hill.raycast = () => {}; this.hill.visible = false; this.mine.add(this.hill);
    this.splinters = many(new THREE.OctahedronGeometry(1).scale(0.34, 1, 0.34), new THREE.MeshBasicMaterial(), SPLINTERS, false); this.splinters.setColorAt(0, C.set('#fff'));
    this.kerf = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 1.64), lit('#4a2a12')); this.kerf.raycast = () => {}; this.mine.add(this.kerf);
    this.drops = many(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), DROPS, false);
    this.rope = many(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#48bcc6', emissive: '#1f8f9a', emissiveIntensity: 0.5, roughness: 0.08, transparent: true, opacity: 0.86 }), ROPE * 8, false);
    this.ice = many(new THREE.OctahedronGeometry(1), new THREE.MeshStandardMaterial({ color: '#d8efff', emissive: '#7fb8e6', emissiveIntensity: 0.45, roughness: 0.15, flatShading: true }), ROPE * 8, false);
    this.shards = many(new THREE.TetrahedronGeometry(0.3).scale(1, 1, 0.12), new THREE.MeshStandardMaterial({ color: '#ffe9bd', roughness: 0.1, transparent: true, opacity: 0.6, side: THREE.DoubleSide }), SHARDS, false);
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.alphas = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS), 1); flat.setAttribute('aA', this.alphas);
    this.blobs = many(flat, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'attribute float aA; varying vec2 v; varying vec4 c; void main() { v = position.xz; c = vec4(instanceColor, aA); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: BLOB_F }), PUFFS, false);
    this.blobs.setColorAt(0, C.set('#000'));
    // the Shield: half an egg of glass, held in brass
    const half = new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), glassy = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide } as const;
    this.glass = new THREE.ShaderMaterial({ ...glassy, vertexShader: GLASS_V, fragmentShader: GLASS_F, uniforms: { uUp: { value: 1 }, uWorn: { value: 0 }, uHit: { value: 0 }, uTime: { value: 0 } } });
    const pane = new THREE.Mesh(half, this.glass), r = CLASS.dome.r; pane.scale.set(r, DOME.high, r); pane.renderOrder = 3; pane.raycast = () => {};
    const brass = lit('#c99a4a', 0.35, 0.75);
    // (none of them between him and the camera)
    for (let k = 0; k < DOME.ribs; k++) { const a = (k / DOME.ribs) * Math.PI * 2, rib = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 11 }, (_, n) => { const e = (n / 10) * Math.PI / 2; return new THREE.Vector3(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * DOME.high, Math.sin(a) * Math.cos(e) * r); })), 20, 0.045, 6), brass); rib.castShadow = true; rib.raycast = () => {}; this.ribs.add(rib); }
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.085, 8, 56).rotateX(Math.PI / 2), brass), knob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), brass); hoop.position.y = 0.07; hoop.receiveShadow = true; knob.position.y = DOME.high; for (const o of [hoop, knob]) o.raycast = () => {}; this.ribs.add(hoop, knob);
    this.dome.add(pane, this.ribs);
    this.frontMat = new THREE.ShaderMaterial({ ...glassy, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: FRONT_V, fragmentShader: FRONT_F, uniforms: { uT: { value: 0 }, uTime: { value: 0 } } });
    const fan = new THREE.BufferGeometry(), rim: number[] = [], idx: number[] = [];
    for (let k = 0; k <= WAYS; k++) for (let r = 0; r < RINGS; r++) { rim.push(k / WAYS, r / (RINGS - 1)); if (k && r) { const a = k * RINGS + r, b = a - RINGS; idx.push(b, a, b - 1, a, a - 1, b - 1); } }
    fan.setAttribute('position', new THREE.BufferAttribute(new Float32Array((WAYS + 1) * RINGS * 3), 3)); fan.setAttribute('aV', new THREE.Float32BufferAttribute(rim, 2)); fan.setIndex(idx);
    this.front = new THREE.Mesh(fan, this.frontMat); this.front.visible = false; this.front.renderOrder = 4; this.front.frustumCulled = false; this.front.raycast = () => {};
    const { geo, ends } = cracks((x, z) => z > -9.4 && z < 18 && Math.abs(x) < 17, 0.12, 14), dark2 = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); moodLit(dark2);
    this.floor = new THREE.Mesh(geo, dark2); this.opens = ends; this.floor.receiveShadow = true; this.floor.raycast = () => {}; this.mine.add(this.floor);
    this.gash = new THREE.Mesh(cracks((_, z) => Math.abs(z) < 9, 0.24, 15).geo, dark2); this.gash.receiveShadow = true; this.gash.raycast = () => {}; this.mine.add(this.gash);
    // the bell hangs in a frame of two posts
    const wood = lit('#7a5636'), put = (w: number, h: number, x: number, y: number): void => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), wood); m.position.set(x, y, 0); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; this.bell.add(m); };
    put(0.16, 2.3, -0.55, 1.15); put(0.16, 2.3, 0.55, 1.15); put(1.5, 0.18, 0, 2.3); this.swings.position.y = 2.12; this.swings.scale.setScalar(1.5); this.bell.add(this.swings);
    this.mine.add(this.crystal, this.dome, this.front, this.staff, this.halves, this.saw, this.bell, this.board); this.group.add(this.mine);
  }

  hide(): void { this.group.removeFromParent(); this.t = -1; }

  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, hands: Hands, eye: THREE.Vector3): void {
    const q = classNow(w)!, t = (w.clock[0] + alpha) / 60, m = moment(w), live = t + (m ? m.t : 0), dt = this.t < 0 || live < this.t ? 0 : Math.min(0.1, live - this.t);
    if (!this.group.parent) this.parent.add(this.group);
    if (this.def !== w.def) this.place(w, ground);
    const near = Math.hypot(eye.x - this.crystal.position.x, eye.z - this.crystal.position.z) < SEEN;
    this.mine.visible = near;
    if (this.t < 0 || live < this.t || live > this.t + 1) { this.shut = q.shield; this.since = 9; }
    this.t = live; this.counts = { drops: 0, blobs: 0 }; this.splinters.count = 0; this.rope.count = this.ice.count = 0;
    this.pupils(w, q, alpha, t, drawnAt, ground, hands); this.crystals(w, t, ground, eye);
    if (near) { this.stone(q); this.shields(q, t, dt); this.his(w, q, alpha, t, drawnAt, ground, hands); } else { this.shards.count = 0; this.shut = q.shield; this.since = 9; }
    this.chalk(w, q, t, ground, near);
    this.swings.rotation.z = q.rang < 2.4 ? 0.5 * Math.sin(q.rang * 11) * (1 - q.rang / 2.4) : 0;
    const { drops, blobs } = this.counts;
    if (this.splinters.count) this.splinters.instanceColor!.needsUpdate = this.splinters.instanceMatrix.needsUpdate = true;
    this.rope.instanceMatrix.needsUpdate = this.ice.instanceMatrix.needsUpdate = true;
    this.drops.count = drops; this.drops.instanceMatrix.needsUpdate = true; if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
    this.blobs.count = blobs; this.blobs.instanceMatrix.needsUpdate = true; this.blobs.instanceColor!.needsUpdate = true; this.alphas.needsUpdate = true;
  }

  private place(w: World, ground: Ground): void {
    this.def = w.def; this.places.clear(); this.flung.clear(); this.stood.clear();
    const at = (o: THREE.Object3D, id: string): void => { const m = markerOf(w.def, id); o.visible = !!m; if (m) o.position.copy(ground(m.x, m.y)); };
    at(this.crystal, 'crystal-0'); const v = markerOf(w.def, 'village-0'); if (v) this.below = this.crystal.position.y - ground(v.x, v.y).y;
    at(this.floor, 'crystal-0'); this.floor.position.y += 0.025; at(this.gash, 'village-0'); this.gash.position.set(this.gash.position.x - 1, this.crystal.position.y - this.below + 0.05, this.crystal.position.z + 36); at(this.bell, 'bell-0'); at(this.board, 'timetable-0'); this.bell.position.x += 1.1; this.board.rotation.y = -0.35; this.board.scale.setScalar(1.15);
    this.dome.position.copy(this.crystal.position); this.dome.position.x += CLASS.dome.x;
  }

  private drop(p: THREE.Vector3, s: number, color: THREE.ColorRepresentation): void { if (this.counts.drops >= DROPS) return; O.position.copy(p); O.quaternion.identity(); O.scale.setScalar(s); O.updateMatrix(); this.drops.setMatrixAt(this.counts.drops, O.matrix); this.drops.setColorAt(this.counts.drops++, C.set(color)); }
  private blob(p: THREE.Vector3, r: number, color: THREE.ColorRepresentation, a: number): void { const n = this.counts.blobs; if (n >= PUFFS) return; O.position.copy(p); O.position.y += 0.04; O.quaternion.identity(); O.scale.set(r * 2, 1, r * 2); O.updateMatrix(); this.blobs.setMatrixAt(n, O.matrix); this.blobs.setColorAt(n, C.set(color)); this.alphas.setX(n, a); this.counts.blobs++; }

  /** A splinter of light at p, `long` u along `way`. */
  private splinter(p: THREE.Vector3, way: THREE.Vector3, long: number, color: THREE.ColorRepresentation): void { const n = this.splinters.count; if (n >= SPLINTERS || long < 0.01) return; O.position.copy(p); O.quaternion.setFromUnitVectors(UP, way.normalize()); O.scale.setScalar(long); O.updateMatrix(); this.splinters.setMatrixAt(n, O.matrix); this.splinters.setColorAt(n, C.set(color)); this.splinters.count++; }

  /** One bead of a stream at p, r u thick and `long` u along `way`. */
  private strand(m: THREE.InstancedMesh, p: THREE.Vector3, way: THREE.Vector3, r: number, long: number): void { if (m.count >= ROPE * 8) return; O.position.copy(p); O.quaternion.setFromUnitVectors(UP, way.normalize()); O.scale.set(r, long, r); O.updateMatrix(); m.setMatrixAt(m.count++, O.matrix); }

  /** Where each class's crystal was last seen standing. */
  private readonly stood = new Map<number, { row: number; x: number; y: number }>();

  /** Each class's own crystal on its stand, brighter while somebody fills a rod at it. Once its class is beaten it goes back where it came from, but not while anybody looks. */
  private crystals(w: World, t: number, ground: Ground, eye: THREE.Vector3): void {
    const seen = (c: { x: number; y: number }): boolean => { const g = ground(c.x, c.y); return Math.hypot(g.x - eye.x, g.z - eye.z) < SEEN; }, now = crystalsNow(w).filter(seen);
    for (const [row, c] of this.stood) if (!seen(c)) this.stood.delete(row);
    for (const c of now) this.stood.set(c.row, c);
    const out = [...this.stood.values()];
    for (const [row, o] of this.stands) o.visible = out.some((c) => c.row === row);
    for (const c of out) {
      const o = this.stands.get(c.row); if (!o) continue;
      o.position.copy(ground(c.x, c.y));
      let fills = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) { const r = rodNow(w, i); if (r?.row === c.row) fills = Math.max(fills, r.fills); }
      this.glow(V.copy(o.position).setY(o.position.y + 1.7), CHIP[c.row], 7 + 1.2 * Math.sin(t * 1.7) + 8 * fills, 6, 1.6);
    }
  }

  private stone(q: ClassNow): void {
    this.states.forEach((o, k) => { o.visible = k === q.slices; });
    this.slabs.forEach((o, k) => { o.visible = k < q.slices; o.position.set([4.5, 5.3, 4.6][k], 0.17 + 0.34 * (k === 2 ? 1 : 0), [-1.6, 0.4, -1.5][k]); o.rotation.y = [0.3, 1.1, 0.7][k]; });
    this.floor.geometry.setDrawRange(0, this.opens[Math.min(3, q.slices)]);
  }

  private shields(q: ClassNow, t: number, dt: number): void {
    if (q.shield !== this.shut) { this.shut = q.shield; this.since = 0; if (!q.shield && q.phase === CLASS_PHASE.place && q.pool <= 0) this.burst = t; }
    this.since += dt;
    if (q.pool < this.pool - 1e-4) this.hit = 1; this.pool = q.pool; this.hit = Math.max(0, this.hit - dt * 4);
    const up = q.shield ? smooth(this.since / DOME.up) : 1 - smooth(this.since / DOME.gone);
    this.dome.visible = up > 0.01; this.ribs.scale.set(1, 1, 1); this.ribs.children.forEach((o, k) => { o.scale.y = k < DOME.ribs ? Math.max(0.02, up) : 1; if (k === DOME.ribs + 1) o.position.y = DOME.high * up; });
    const u = this.glass.uniforms; u.uUp.value = q.shield ? up : up * 0.98; u.uWorn.value = q.phase === CLASS_PHASE.place ? 1 - q.pool : 0; u.uHit.value = this.hit; u.uTime.value = t;
    // broken, it goes in pieces
    const s = t - this.burst; this.shards.count = s >= 0 && s < 1.1 ? SHARDS : 0;
    for (let k = 0; k < this.shards.count; k++) { const a = k * 2.4, e = 0.15 + 1.2 * hash(k), c = Math.cos(e), out = 1 + s * (0.5 + 0.8 * hash(k + 9)); O.position.set(Math.cos(a) * c * CLASS.dome.r * out, Math.max(0.05, Math.sin(e) * DOME.high + s * 1.5 - 6 * s * s), Math.sin(a) * c * CLASS.dome.r * out).add(this.dome.position); O.rotation.set(s * 7 * hash(k), a, s * 6 * hash(k + 3)); O.scale.setScalar((0.6 + 0.9 * hash(k + 5)) * (1 - smooth((s - 0.7) / 0.4))); O.updateMatrix(); this.shards.setMatrixAt(k, O.matrix); }
    this.shards.instanceMatrix.needsUpdate = true;
  }

  /** The class: what each wears, holds and throws, and their books. */
  private pupils(w: World, q: ClassNow, alpha: number, t: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, hands: Hands): void {
    let n = 0, worn = 0;
    const flee = q.phase === CLASS_PHASE.all || q.phase === CLASS_PHASE.won;
    for (let i = MAX_SEATS; i < MAX_BODIES && n < MOST; i++) {
      const rod = rodNow(w, i), row = rod?.row ?? rowOf(w, i); if (!row) continue;
      const f = hands.fists(i); if (!f) continue;
      const c = castNow(w, i), yaw = Math.PI / 2 - w.bodies.face[i] * Math.PI * 2, winds = c ? Math.min(1, c.winds + alpha / 60) : 0, off = rod ? !rod.left || taleEnded(w) : (row <= 3 && (q.closed & (1 << row)) !== 0) || flee, [x, y] = drawnAt(i);
      if (!rod && row <= 3 && Math.hypot(w.bodies.vx[i], w.bodies.vy[i]) < 0.1) this.places.set(row * 8 + w.klass!.place[i], [x, y]);
      const neck = hands.boneAt(i, 'neck'), spine = hands.boneAt(i, 'Spine01');
      if (neck) { neck.getWorldPosition(O.position); O.quaternion.setFromAxisAngle(UP, yaw); O.scale.setScalar(1); O.updateMatrix(); this.collars.setMatrixAt(worn, O.matrix); this.collars.setColorAt(worn, C.set('#efe6d2').lerp(CC.set(off || row > 3 ? '#efe6d2' : CHIP[row]), 0.8)); }
      if (spine) { spine.getWorldPosition(O.position); W.set(Math.sin(yaw), 0, Math.cos(yaw)); O.position.addScaledVector(W, -0.33); O.quaternion.setFromAxisAngle(UP, yaw); O.scale.setScalar(1); O.updateMatrix(); this.bags.setMatrixAt(worn, O.matrix); O.position.y += 0.1; O.updateMatrix(); this.flaps.setMatrixAt(worn, O.matrix); }
      worn++;
      if (row === ROW.bell || !this.rods) continue;
      // the rod: upright, back over the shoulder as it winds up, and down at the mark
      const tip = c ? (winds < 0.75 ? -0.7 * smooth(winds * 2) : -0.7 + 2.1 * smooth((winds - 0.75) * 5)) : 0.45;
      O.position.copy(f[1]); O.quaternion.setFromAxisAngle(UP, yaw).multiply(Q.setFromAxisAngle(V.set(1, 0, 0), tip)); O.scale.setScalar(ROD); O.updateMatrix(); this.rods.haft.setMatrixAt(n, O.matrix); this.rods.chip.setMatrixAt(n, O.matrix);
      const col = CHIP[row]; this.rods.chip.setColorAt(n++, off ? C.set(DARK).lerp(CC.set(col), rod?.fills ?? 0) : C.set(col).multiplyScalar((rod || q.turn === row ? 1 : 0.6) + 1.6 * winds + 0.06 * Math.sin(t * 3 + i)));
      if (!c) continue;
      const end = V.set(0, 0.55, 0).applyMatrix4(O.matrix).clone(), to = ground(c.x, c.y).clone();
      if (winds > 0.3) this.glow(end, col, 5 * winds, 5, 1.6);
      this.blob(to, 0.5 + 1.1 * smooth(winds * 1.3), row === ROW.earth ? '#2c1f18' : row === ROW.cold ? '#dfeeff' : '#2c4a52', 0.24 * smooth(winds * 1.6));
      if (row === ROW.earth || row === ROW.late || winds < 0.55) continue;
      this.flung.set(i, { from: end, to, row, at: t }); this.stream(i, end, to, row, 0, smooth((winds - 0.55) / 0.4), t);
    }
    // what has left the rod goes on till it is down
    for (const [i, g] of this.flung) { const s = (t - g.at) / FALLS; if (s <= 0) continue; if (s > 1.6) { this.flung.delete(i); continue; } this.stream(i, g.from, g.to, g.row, Math.min(1, s), 1, t); this.lands(g.to, g.row, i, s / 1.6); }
    if (worn) this.collars.instanceColor!.needsUpdate = true;
    for (const m of [this.collars, this.bags, this.flaps]) { m.count = worn; m.instanceMatrix.needsUpdate = true; }
    if (this.rods) for (const m of [this.rods.haft, this.rods.chip]) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    if (!this.books) return;
    let a = 0, b = 0;
    for (const [key, [x, y]] of this.places) {
      const g = ground(x + 0.85, y + 0.25); O.position.copy(g); O.quaternion.setFromAxisAngle(UP, key * 1.3); O.scale.setScalar(0.9); O.updateMatrix();
      if (!flee && a < 16) this.books.stack.setMatrixAt(a++, O.matrix);
      else for (let j = 0; j < 3 && b < 48; j++) { const s = hash(key * 7 + j), p = ground(x + 0.4 + (s - 0.5) * 2.2, y + (hash(key + j * 5) - 0.5) * 1.3); O.position.copy(p); O.quaternion.setFromAxisAngle(UP, s * 6); O.updateMatrix(); this.books.loose.setMatrixAt(b++, O.matrix); }
    }
    this.books.stack.count = a; this.books.loose.count = b; this.books.stack.instanceMatrix.needsUpdate = this.books.loose.instanceMatrix.needsUpdate = true;
  }

  /** A rope of water or a flight of ice from a rod's end over to its mark, bowed out to its own side past the Shield: the stretch of it from `tail` to `head` (0 to 1). */
  private stream(i: number, from: THREE.Vector3, to: THREE.Vector3, row: number, tail: number, head: number, t: number): void {
    const far = from.distanceTo(to), high = 1.6 + 0.2 * far, side = Math.sign(to.x + from.x - 2 * this.dome.position.x) || 1, on = (u: number, o: THREE.Vector3): THREE.Vector3 => { o.copy(from).lerp(to, u); o.y += 4 * high * u * (1 - u); o.x += side * 0.12 * far * 4 * u * (1 - u); return o; };
    const step = 1 / ROPE, long = (far + 1.6 * high) * step;
    for (let j = 0; j < ROPE; j++) {
      const u = (j + 0.5) * step; if (u < tail || u > head) continue;
      const s = hash(j * 3.3 + i), lead = clamp((head - u) * 6), end = tail > 0 ? clamp((u - tail) * 5) : 1, run = t * 9 - j * 0.9;
      on(u, W); on(Math.min(1, u + 0.02), V).sub(W);
      if (row === ROW.water) {
        this.strand(this.rope, W, V, (0.13 + 0.1 * u) * (0.45 + 0.55 * lead) * (0.3 + 0.7 * end) * (1 + 0.16 * Math.sin(run)), long * 0.85);
        for (let q = 0; q < 2; q++) { const a = run * 0.8 + q * 3 + s; V.set(Math.cos(a), Math.sin(a * 1.3), Math.sin(a)).multiplyScalar(0.17 + 0.2 * u * hash(j + q * 9)); this.drop(V.add(W), 0.035 + 0.06 * hash(j * 5 + q), '#e8fbf8'); }
      } else if (j % 2 === 0 || u > 0.6) { const o = V.clone(); W.add(V.set(s - 0.5, hash(j + i) - 0.5, hash(j * 7 + i) - 0.5).multiplyScalar(0.8)); this.strand(this.ice, W, o, (0.06 + 0.08 * s) * end, 0.2 + 0.26 * s); this.drop(W.add(V.set(s - 0.5, 0.2, hash(j + 2) - 0.5).multiplyScalar(0.8)), 0.05, '#f1f8ff'); }
    }
  }
  /** It comes down at its mark: a crown of spray, or of splinters. k: 0 to 1. */
  private lands(at: THREE.Vector3, row: number, i: number, k: number): void {
    for (let j = 0; j < 14; j++) { const a = j * 2.4 + i, v = 0.6 + 0.8 * hash(j + i * 3), r = 0.25 + 1.5 * v * k; W.set(at.x + Math.cos(a) * r, at.y + 0.08 + 2.6 * v * k * (1 - k) * 1.6, at.z + Math.sin(a) * r); if (row === ROW.water) this.drop(W, 0.1 * (1 - k) * (0.6 + 0.8 * hash(j * 3)), j % 3 ? '#8fe0dd' : '#f0fdfb'); else this.strand(this.ice, W, V.set(Math.cos(a), 1.2 - 2 * k, Math.sin(a)), 0.06 * (1 - k), 0.26 * (1 - k)); }
  }

  /** What Vidar holds, and the Arcane he draws in and lets go. */
  private his(w: World, q: ClassNow, alpha: number, t: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, hands: Hands): void {
    const i = q.vidar, f = i >= 0 ? hands.fists(i) : null, d = vidarDoes(w, q, alpha), m = moment(w), broken = q.phase === CLASS_PHASE.won && (!m || m.t >= SNAPS);
    this.staff.visible = !!f && !broken; this.halves.visible = !!f && broken; this.saw.visible = !!f && q.phase < CLASS_PHASE.all;
    this.front.visible = this.kerf.visible = false;
    if (!f) return;
    const [x, y] = drawnAt(i), here = ground(x, y).clone(), saws = d.move === 'saws' || d.move === 'looks';
    const on = (o: THREE.Object3D, bone: string): void => { hands.boneAt(i, bone)?.matrixWorld.decompose(o.position, o.quaternion, W); };
    if (saws) { on(this.saw, 'held'); this.staff.position.copy(ground(x - 1.1, y + 0.7)); this.staff.position.y += 1.05; this.staff.rotation.set(0, 0, 0.12); const c = this.crystal.position; this.kerf.visible = this.crystal.visible; this.kerf.position.set(c.x - 0.44, this.saw.position.y + 0.34, c.z); for (let j = 0; j < 8; j++) { const u = (t * 1.4 + hash(j)) % 1; W.set(c.x - 0.85 - 0.5 * hash(j + 4) * u, this.saw.position.y - 2.4 * u * u * 0.5, c.z + (hash(j * 3) - 0.3) * 0.9); if (W.y > c.y) this.drop(W, 0.03 + 0.02 * hash(j), '#e9b663'); } }
    else { on(this.staff, 'held'); this.saw.position.copy(ground(x + 0.4, y + 0.9)); this.saw.position.y += 0.08; this.saw.rotation.set(Math.PI / 2, 0, 0.9); }
    if (broken) this.halves.children.forEach((o) => on(o, o.name === 'top' ? 'held-top' : 'held'));
    this.staff.updateMatrixWorld(true);
    const top = V.set(0, 1.5, 0).applyMatrix4(this.staff.matrixWorld).clone();
    if (q.does === KNOWS.glow && q.phase === CLASS_PHASE.all) { top.setFromMatrixPosition(this.staff.matrixWorld); top.y += 0.75; }   // (he holds the staff level over him: it gathers above it)
    // what he is warded against goes round him, in splinters
    if (q.phase === CLASS_PHASE.all && q.ward && q.does !== KNOWS.spent) for (let k = 0; k < 5; k++) { const a = t * 1.6 + (k / 5) * Math.PI * 2; W.set(here.x + Math.cos(a) * 0.95, here.y + 1.15 + 0.25 * Math.sin(t * 2 + k * 2), here.z + Math.sin(a) * 0.95); this.drop(W, 0.1, EL_COL[q.ward] ?? '#fff'); }
    if (q.self && q.selfT < CLASS.himself.winds) this.glow(top, CHIP[q.self], 14 * smooth(q.selfT / CLASS.himself.winds), 7, 1.6);
    if (q.phase !== CLASS_PHASE.all) return;
    if (q.does === KNOWS.glow) {
      const k = clamp((q.doesT + alpha / 60) / CLASS.all.glow); this.glow(top, '#a66bff', 60 * k * k, 9 + 8 * k, 1.5);
      // splinters of it come in along the floor and up to the staff's head, faster and faster, and the ground goes dark under them
      this.blob(here, 2 + 5 * k, '#2a0f45', 0.5 * smooth(k * 1.4));
      for (let j = 0; j < 90; j++) { const u = (hash(j * 1.7) + t * (0.5 + 0.9 * k)) % 1, a = hash(j * 9.1) * Math.PI * 2 + u * 2.8, r = (1 - u) ** 1.3 * (3 + 4.5 * hash(j + 3)), up = 0.2 + (top.y - here.y - 0.2) * u ** 1.6; W.set(top.x + Math.cos(a) * r, here.y + up + 0.5 * hash(j * 4.3) * (1 - u), top.z + Math.sin(a) * r); V.set(-Math.cos(a) - 0.6 * Math.sin(a), 0.4 + 1.4 * u, -Math.sin(a) + 0.6 * Math.cos(a)); this.splinter(W, V, (0.1 + 0.2 * hash(j)) * smooth(k * 3) * smooth(u * 5) * (1.2 - 0.6 * u), j % 4 === 0 ? '#ffd9ff' : j % 4 === 1 ? '#7a2bd6' : '#e04be0'); }
      for (let j = 0; j < 9; j++) { const a = j * 2.4 + t * 5, e = j * 1.1 + t * 3; V.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); this.splinter(W.copy(top).addScaledVector(V, 0.12 + 0.16 * k), V, (0.16 + 0.36 * k) * (0.7 + 0.5 * hash(j + Math.floor(t * 20))), j % 3 ? '#ff9bf5' : '#fff2ff'); }
    }
    const s = q.does === KNOWS.spent ? q.doesT + alpha / 60 : 9;
    if (s >= LETS) { this.let0 = -1; return; }
    const k = 1 - (1 - s / LETS) ** 2, R = CLASS.all.blast, p = (this.front.geometry.attributes.position as THREE.BufferAttribute);
    if (this.let0 < 0) { this.let0 = t; for (let n = 0; n <= WAYS; n++) this.ways[n] = Math.min(R, clearTo(w, i, x, y, (n / WAYS) * Math.PI * 2)); }
    this.front.visible = true; this.front.position.copy(here); this.front.position.y += 0.06; this.frontMat.uniforms.uT.value = smooth((s - 0.12) / (LETS - 0.12)); this.frontMat.uniforms.uTime.value = t * 3;
    for (let n = 0; n <= WAYS; n++) { const a = (n / WAYS) * Math.PI * 2, r = Math.min(this.ways[n], 0.6 + R * k); for (let q2 = 0; q2 < RINGS; q2++) { const u = q2 / (RINGS - 1); p.setXYZ(n * RINGS + q2, Math.cos(a) * r * u, 0.5 * u * u * (1 - k), Math.sin(a) * r * u); } }
    p.needsUpdate = true;
    // its splinters fly before it, and burst up where something stops them
    for (let j = 0; j < SPLINTERS; j++) { const n = Math.floor(hash(j * 3.1) * WAYS), a = (n / WAYS) * Math.PI * 2, r = 0.5 + R * k * (0.72 + 0.32 * hash(j)), stop = this.ways[n] < r, d = Math.min(this.ways[n] - 0.15, r), past = stop ? clamp((r - this.ways[n]) / 4) : 0; if (past >= 1) continue; W.set(here.x + Math.cos(a) * d, here.y + 0.15 + 1.1 * hash(j + 5) * (1 - 0.4 * k) + past * 2.2, here.z + Math.sin(a) * d); V.set(Math.cos(a), stop ? 2 : 0.15, Math.sin(a)); this.splinter(W, V, (0.16 + 0.34 * hash(j + 2)) * (1 - k * 0.55) * (1 - past), j % 4 === 0 ? '#fff0ff' : j % 4 === 1 ? '#6a1fc4' : '#ee4fe0'); }
    this.glow(V.copy(here).setY(here.y + 1.5), '#d45bff', 130 * (1 - k), 22, 1.3);
  }

  /** The walls he raised, and the chalk: on its way down, and where it lies. */
  private chalk(w: World, q: ClassNow, t: number, ground: Ground, near: boolean): void {
    const wl = w.walls, c = markerOf(w.def, 'crystal-0')!;
    let n = 0;
    const put = (x: number, y: number, up: number, sx: number, sy: number, sz: number, turn: number, tilt = 0): void => { if (n >= BLOCKS) return; O.position.copy(ground(x, y)); O.position.y += up + sy / 2 - 0.12; O.rotation.set(tilt, turn, tilt * 0.6); O.scale.set(sx, sy, sz); O.updateMatrix(); this.blocks.setMatrixAt(n++, O.matrix); };
    // the wall that shuts Gaute in, and what is left of it once he has walked out
    const shut = markerOf(w.def, 'gaute-0'), out = q.phase === CLASS_PHASE.won;
    if (shut && near) for (const [k, [x, up, size]] of ([[-1.5, 0, 1.6], [0.1, 0, 1.5], [1.6, 0, 1.4], [-0.8, 1.45, 1.35], [0.8, 1.4, 1.4], [0, 2.7, 1.1]] as const).entries()) if (!out) put(shut.x + 0.2 * up, shut.y + x, up, size, size * 0.96, size, 0.3 * hash(k) - 0.15); else {
        // (clear of where he and Solfrid stand then)
        const at = markerOf(w.def, 'gaute-1'), py = shut.y + x * 2.1; let px = shut.x + 1.6 + 1.7 * hash(k); if (at && Math.hypot(px - at.x, py - at.y) < 1.5) px = at.x + 1.7; put(px, py, 0, size * 0.8, size * 0.7, size * 0.8, k * 1.9); }
    let run = 0;
    for (let k = 0; k < MAX_WALLS && near; k++) {
      if (wl.type[k] !== WALL.rock) { run = 0; continue; }
      const mx = (wl.x1[k] + wl.x2[k]) / 2, my = (wl.y1[k] + wl.y2[k]) / 2, dx = wl.x2[k] - wl.x1[k], dy = wl.y2[k] - wl.y1[k], long = Math.hypot(dx, dy), turn = -Math.atan2(dy, dx);
      if (wl.owner[k] === TERRAIN) { if (Math.hypot(mx - c.x, my - c.y) < 1.3) continue; const N = Math.max(1, Math.round(long / 1.2)); for (let j = 0; j < N; j++) { const u = (j + 0.5) / N; put(wl.x1[k] + dx * u, wl.y1[k] + dy * u, 0, long / N * 1.04, 1.25 + 0.3 * hash(k + j * 3), 0.85, turn + 0.06 * (hash(j + k) - 0.5)); if (j % 2) put(wl.x1[k] + dx * u, wl.y1[k] + dy * u, 1.2, long / N * 0.8, 0.65, 0.7, turn + 0.3 * (hash(j) - 0.5)); } continue; }
      if (!isVidar(w, wl.owner[k])) continue;
      // (each fallen block is four walls round a square: one drawing for the first of them that still stands)
      if (long < 1.7 && run++ % 4 === 0) { const inx = mx - dy / 2, iny = my + dx / 2; put(inx, iny, 0, 1.75, 1.9, 1.7, hash(k) * 0.5, 0.05); put(inx + 1.15, iny + 0.55, 0, 0.6, 0.5, 0.55, hash(k + 3) * 3); put(inx - 0.8, iny + 1, 0, 0.42, 0.36, 0.45, hash(k + 5) * 3); }
    }
    // the hill gives way over the village: the green tears open, and chalk comes rolling down between the houses
    const m = moment(w), gone = q.slices < 1 ? 0 : m?.name === 'slides' ? clamp((m.t - SLIDES[0]) / (SLIDES[1] - SLIDES[0])) : 1, base = this.crystal.position;
    this.gash.visible = this.hill.visible = gone > 0; this.gash.scale.set(0.15 + 0.85 * smooth(gone), 1, 0.3 + 0.7 * gone);
    this.hill.position.set(base.x - 1, base.y - this.below - 0.5 * (1 - gone), base.z + 23.5); this.hill.scale.set(0.75 + 0.25 * gone, 0.5 + 0.5 * gone, Math.max(0.02, smooth(gone)));
    if (gone > 0 && near) for (let k = 0; k < 17; k++) {
      const u = clamp(gone * 1.6 - hash(k + 2) * 0.6), size = 0.8 + 1.7 * hash(k * 3 + 1) ** 2, x = base.x - 16 + 31 * ((k + hash(k)) / 17), z = base.z + 22.5 + (5 + 9 * hash(k + 7)) * u, y = base.y - this.below * Math.min(1, (u * 1.9) ** 2) + Math.abs(Math.sin(u * 9)) * 1.1 * (1 - u) + size * 0.3 + 0.25;
      if (u > 0 && n < BLOCKS) { O.position.set(x, y, z); O.rotation.set(u * 9 + k, k * 1.3, u * 3); O.scale.set(size, size * 0.8, size * 0.9); O.updateMatrix(); this.blocks.setMatrixAt(n++, O.matrix); }
      if (u > 0.05 && gone < 1) for (let j = 0; j < 4; j++) { const s = hash(j + k * 7), a = (t * 0.9 + s) % 1; W.set(x + (hash(j * 3 + k) - 0.5) * 2.6, y + 0.3 + a * 1.8, z + 0.6 - a * 1.2); this.blob(W, 0.7 + 1.5 * a, '#efe8da', 0.5 * (1 - a) * smooth(a * 5)); }
    }
    // and stones lie thick along its lip and over its sides
    if (gone > 0 && near) for (let k = 0; k < 130 && n < BLOCKS; k++) {
      const u = 0.03 + 0.94 * hash(k * 1.9 + 3), side = k % 4 === 0, across = side ? (k % 8 ? 0.98 : 0.02) + (hash(k) - 0.5) * 0.06 : u, v = side ? hash(k + 31) * lobe(across) : lobe(u) * (k % 3 ? 0.88 + 0.13 * hash(k + 11) : 0.5 + 0.4 * hash(k + 11)), size = 0.35 + 0.95 * hash(k * 5 + 2) ** 1.6, wide = 34 * (0.75 + 0.25 * gone);
      O.position.set(base.x - 1 + (across - 0.5) * wide, base.y - this.below + size * 0.22, base.z + 23.5 + 17 * v * smooth(gone)); O.rotation.set(hash(k + 5) * 0.7, k * 1.7 + gone * 2, hash(k + 9) * 0.7); O.scale.set(size, size * 0.75, size * 0.85); O.updateMatrix(); this.blocks.setMatrixAt(n++, O.matrix);
    }
    for (const [k, f] of [...q.chalk, ...roadChalk(w)].entries()) {
      const g = ground(f.x, f.y).clone(), down = clamp(1 - f.t / CLASS.all.chalk);
      this.blob(g, 0.6 + 1.3 * down, '#231a22', 0.4 * smooth(down * 1.3));
      if (f.t < 0.55) put(f.x, f.y, 26 * f.t * f.t * 2, 1.75, 1.9, 1.7, k + f.t * 3, f.t * 2);
      else for (let j = 0; j < 5; j++) { const u = (t * 1.5 + hash(j + k * 5)) % 1; W.set(g.x + (hash(j * 3 + k) - 0.5) * 1.6, g.y + 5 * (1 - u * u), g.z + (hash(j * 5 + k) - 0.5) * 1.6); this.drop(W, 0.05, '#e6dccb'); }
    }
    this.blocks.count = n; this.blocks.instanceMatrix.needsUpdate = true;
  }
}

/** The view of the fight: pulled out and leant north, so that the rows on the benches are in it while you stand by the crystal. */
export class ClassLook {
  private k = 0; private far = 0; private fresh = true;
  frame(w: World, cx: number, cy: number, dt: number): { x: number; y: number; pull: number } {
    const q = classNow(w), c = q && markerOf(w.def, 'crystal-0'), e = 1 - Math.exp(-Math.min(0.1, dt) * 1.4);
    if (!q || !c) { this.k = 0; this.fresh = true; return { x: 0, y: 0, pull: 1 }; }
    const on = q.phase !== CLASS_PHASE.waits && q.phase !== CLASS_PHASE.won && Math.hypot(cx - c.x, cy - c.y) < LOOK.near;
    // (a room's first frame starts settled, as the camera jumps there)
    const k = this.fresh ? 1 : e; this.fresh = false;
    this.k += ((on ? 1 : 0) - this.k) * k; this.far += ((q.phase === CLASS_PHASE.all ? 0 : q.phase === CLASS_PHASE.place ? 0.8 : 1) - this.far) * k;
    return { x: (c.x - cx) * 0.3 * this.k, y: Math.max(-LOOK.most, (c.y - LOOK.north * this.far - cy) * LOOK.leans) * this.k, pull: 1 + (LOOK.last + (LOOK.pulls - LOOK.last) * this.far) * this.k };
  }
}
/** u from the crystal it holds within, u north of it that it aims at while the class sits there, the share of the way it leans and the most of it (u), and how much further out it is then and in the last round. */
const LOOK = { near: 26, north: 10, leans: 0.6, most: 9.5, pulls: 0.4, last: 0.12 } as const;
