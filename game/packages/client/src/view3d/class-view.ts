/**
 * The mine of "The evening class", drawn (sim class.ts): the Earth crystal he saws and its slices, his glass Shield on its brass ribs, the
 * class's rods, collars, satchels and books, what they throw, the bell and the timetable, his staff and his saw, the walls he raised and
 * the chalk that comes down. The bodies move by class-people.ts. All of it is read from the world.
 */
import * as THREE from 'three';
import { CLASS, CLASS_PHASE, EL, KNOWS, MAX_BODIES, MAX_SEATS, MAX_WALLS, ROW, TERRAIN, WALL, castNow, classNow, isVidar, markerOf, moment, rowOf, type ClassNow, type World } from '@wizard-sim/sim';
import bellUrl from '../../../../content/assets/class/class-bell.glb?url';
import booksUrl from '../../../../content/assets/class/class-books.glb?url';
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

type Ground = (x: number, y: number) => THREE.Vector3;
/** The Shield over him: u high, ribs; s its glass takes to stand, and to be gone. */
const DOME = { high: 4.5, ribs: 6, up: 0.6, gone: 0.28 } as const;
/** s into his last move that the staff snaps. */
const SNAPS = 0.9;
/** Beads in one stream. */
const ROPE = 26;
const MOST = 24, DROPS = 260, BLOCKS = 40, SHARDS = 46;
/** The village: u its green lies under the mine's floor, and s into the moment that the hill starts to go, and that it has gone. */
const BELOW = 10, SLIDES = [0.35, 2.6] as const;
/** Rods: how large, and the colour of each element's chip. */
const ROD = 1.45, CHIP: Readonly<Record<number, string>> = { [ROW.water]: '#2fc8b4', [ROW.cold]: '#b4dcff', [ROW.earth]: '#e08a2c', [ROW.bell]: '#7d746a', [ROW.late]: '#e08a2c' }, DARK = '#57514c';
const EL_COL: Readonly<Record<number, string>> = { [EL.water]: '#2fc8b4', [EL.cold]: '#b4dcff', [EL.earth]: '#e08a2c', [EL.fire]: '#ff8438', [EL.lightning]: '#ffe26a', [EL.ice]: '#b4dcff', [EL.arcane]: '#a66bff' };
/** u from the crystal to the picture's middle past which none of it is drawn. */
const SEEN = 70;
const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), C = new THREE.Color(), O = new THREE.Object3D();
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
  vec3 gold = vec3(1.0, 0.86, 0.56); float a = 0.05 + 0.34 * rim + 0.09 * uHit;
  vec3 col = gold * a + vec3(1.0, 0.97, 0.9) * (0.5 * sun + band + 0.62 * web + 0.6 * edge + 0.3 * uHit * rim);
  gl_FragColor = vec4(col, clamp(a * 0.62 + 0.35 * web + 0.4 * sun, 0.0, 0.85));
}`;
/** His Arcane let go: a shell of light that runs outward, torn at its edge. */
const SHELL_F = /* glsl */ `
varying vec3 vN, vW, vP; uniform float uT, uTime;
float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float no(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float rim = pow(1.0 - abs(dot(n, v)), 1.5), q = no(vP * 7.0 + uTime) * 0.6 + no(vP * 19.0 - uTime) * 0.4;
  float k = smoothstep(0.25 + 0.6 * uT, 0.9, q + 0.45 * rim) * (1.0 - uT) * smoothstep(0.0, 0.12, vP.y);
  gl_FragColor = vec4(mix(vec3(0.5, 0.2, 1.0), vec3(0.95, 0.85, 1.0), k) * k * 1.5, 0.35 * k);
}`;
const BLOB_F = /* glsl */ `varying vec2 v; varying vec4 c; void main() { float d = length(v) * 2.0, a = smoothstep(1.0, 0.25, d) * c.a; if (a < 0.004) discard; gl_FragColor = vec4(c.rgb * a, a); }`;

/** A block of quarried chalk, 1 u to a side: its edges worn, its faces not quite flat. */
function block(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4), p = g.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k < p.count; k++) {
    V.fromBufferAttribute(p, k); const n = (s: number): number => hash(Math.round(V.x * 4) * 12.9 + Math.round(V.y * 4) * 78.2 + Math.round(V.z * 4) * 37.7 + s) - 0.5, r = V.length() / 0.866;
    p.setXYZ(k, V.x * (1 - 0.1 * r ** 6) + n(1) * 0.055, V.y * (1 - 0.1 * r ** 6) + n(2) * 0.055, V.z * (1 - 0.1 * r ** 6) + n(3) * 0.055);
  }
  const out = g.toNonIndexed(); out.computeVertexNormals(); return out;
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
  const at: number[] = [], ends: number[] = [];
  const line = (x: number, z: number, a: number, long: number, w0: number, seed: number, forks: number): void => {
    // its middle line first, then two sides that meet at every corner, each jagged by itself
    const pts: [number, number][] = [[x, z]]; let turn = a;
    for (let s = 0, n = 0; s < long; n++) {
      const step = 0.22 + 0.4 * hash(seed + n * 3.1), way = turn + (hash(seed + n * 7.7) - 0.5) * 1.7, [px, pz] = pts[pts.length - 1], nx = px + Math.cos(way) * step, nz = pz + Math.sin(way) * step;
      if (!inside(nx, nz)) break;
      pts.push([nx, nz]); s += step; turn = a + (way - a) * 0.45;
      if (forks > 0 && n % 5 === 3) line(nx, nz, a + (hash(seed + n) > 0.5 ? 0.85 : -0.85), (long - s) * 0.55, w0 * (1 - s / long) * 0.65, seed + n * 13, forks - 1);
    }
    let l: [number, number] | null = null, r: [number, number] | null = null;
    pts.forEach(([px, pz], n) => {
      const [ax, az] = pts[Math.max(0, n - 1)], [bx, bz] = pts[Math.min(pts.length - 1, n + 1)], d = Math.hypot(bx - ax, bz - az) || 1, w = w0 * (1 - n / (pts.length - 1 || 1)) ** 0.8, side = (k: number): [number, number] => { const o = k * w * (0.55 + 0.9 * hash(seed + n * 5 + k)); return [px - ((bz - az) / d) * o, pz + ((bx - ax) / d) * o]; };
      const nl = side(1), nr = side(-1);
      if (l && r) at.push(l[0], 0, l[1], nl[0], 0, nl[1], r[0], 0, r[1], r[0], 0, r[1], nl[0], 0, nl[1], nr[0], 0, nr[1]);
      l = nl; r = nr;
    });
  };
  for (let k = 0; k < 4; k++) { for (let j = 0; j < 4; j++) { const a = (j + k / 4) * Math.PI / 2 + 0.4; line(Math.cos(a) * 0.9, Math.sin(a) * 0.9, a, (0.5 + 0.17 * k + 0.33 * hash(k * 5 + j)) * reach, wide * (0.8 + 0.25 * k), 100 * k + 17 * j, 2); } ends.push(at.length / 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); return { geo, ends };
}

export class ClassView {
  private readonly floor: THREE.Mesh; private readonly opens: number[]; private readonly gash: THREE.Mesh;
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly crystal = new THREE.Group(); private readonly states: THREE.Object3D[] = []; private readonly slabs: THREE.Object3D[] = [];
  private readonly dome = new THREE.Group(); private readonly glass: THREE.ShaderMaterial; private readonly ribs = new THREE.Group();
  private readonly shell: THREE.Mesh; private readonly shellMat: THREE.ShaderMaterial;
  private readonly staff = new THREE.Group(); private readonly halves = new THREE.Group(); private readonly saw = new THREE.Group();
  private readonly bell = new THREE.Group(); private readonly swings = new THREE.Group(); private readonly board = new THREE.Group();
  private rods: { haft: THREE.InstancedMesh; chip: THREE.InstancedMesh } | null = null; private books: { stack: THREE.InstancedMesh; loose: THREE.InstancedMesh } | null = null;
  private readonly collars: THREE.InstancedMesh; private readonly bags: THREE.InstancedMesh; private readonly flaps: THREE.InstancedMesh;
  private readonly blocks: THREE.InstancedMesh; private readonly drops: THREE.InstancedMesh; private readonly rope: THREE.InstancedMesh; private readonly ice: THREE.InstancedMesh; private readonly shards: THREE.InstancedMesh; private readonly blobs: THREE.InstancedMesh; private readonly alphas: THREE.InstancedBufferAttribute;
  private readonly places = new Map<number, [number, number]>();
  private def: World['def'] | null = null; private t = -1; private shut = false; private since = 0; private burst = -9; private pool = 1; private hit = 0;
  private counts = { drops: 0, blobs: 0 };

  constructor(private readonly parent: THREE.Object3D, private readonly glow: Glow) {
    this.group.name = 'class';
    const load = (url: string, use: (s: THREE.Group) => void): void => { void modelLoader().loadAsync(url).then(({ scene }) => { scene.traverse((o) => { o.raycast = () => {}; const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; moodLit(m.material as THREE.Material); } }); use(scene); }).catch((e) => console.warn(`no ${url} to draw`, e)); };
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow = true): THREE.InstancedMesh => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.frustumCulled = false; q.castShadow = q.receiveShadow = shadow; q.raycast = () => {}; this.group.add(q); return q; };
    const lit = (color: string, roughness = 0.9, metalness = 0): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness }); moodLit(m); return m; };
    load(crystalUrl, (s) => { for (let k = 0; k < 4; k++) { const o = s.getObjectByName(`state-${k}`)!; this.states.push(o); this.crystal.add(o); } const slab = s.getObjectByName('slice')!; for (let k = 0; k < 3; k++) { const o = slab.clone(); this.slabs.push(o); this.crystal.add(o); } });
    load(staffUrl, (s) => { const whole = s.getObjectByName('whole')!, top = s.getObjectByName('top')!, bottom = s.getObjectByName('bottom')!; this.staff.add(whole); this.halves.add(top, bottom); });
    load(sawUrl, (s) => this.saw.add(s)); load(timetableUrl, (s) => this.board.add(s)); load(bellUrl, (s) => this.swings.add(s));
    load(rodUrl, (s) => { const h = merged(s, 'haft')!, c = merged(s, 'chip')!; this.rods = { haft: many(h.geo, h.mat, MOST), chip: many(c.geo, new THREE.MeshBasicMaterial({ map: (c.mat as THREE.MeshStandardMaterial).map }), MOST, false) }; });
    load(booksUrl, (s) => { const a = merged(s, 'books')!, l = s.getObjectByName('loose')!; l.position.set(0, 0, 0); const b = merged(s, 'loose')!; this.books = { stack: many(a.geo, a.mat, 16), loose: many(b.geo, b.mat, 48) }; });
    const linen = lit('#efe6d2'), hide = lit('#8a5230'), dark = lit('#6e3f24'); linen.side = THREE.DoubleSide;
    this.collars = many(collar(), linen, MOST); this.bags = many(new THREE.BoxGeometry(0.46, 0.36, 0.2, 2, 2, 2), hide, MOST); this.flaps = many(new THREE.BoxGeometry(0.48, 0.2, 0.23), dark, MOST);
    this.blocks = many(block(), lit('#e6dccb', 0.98), BLOCKS);
    this.drops = many(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), DROPS, false);
    this.rope = many(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#48bcc6', emissive: '#1f8f9a', emissiveIntensity: 0.5, roughness: 0.08, transparent: true, opacity: 0.86 }), ROPE * 8, false);
    this.ice = many(new THREE.OctahedronGeometry(1), new THREE.MeshStandardMaterial({ color: '#d8efff', emissive: '#7fb8e6', emissiveIntensity: 0.45, roughness: 0.15, flatShading: true }), ROPE * 8, false);
    this.shards = many(new THREE.TetrahedronGeometry(0.3).scale(1, 1, 0.12), new THREE.MeshStandardMaterial({ color: '#ffe9bd', roughness: 0.1, transparent: true, opacity: 0.6, side: THREE.DoubleSide }), SHARDS, false);
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.alphas = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 1); flat.setAttribute('aA', this.alphas);
    this.blobs = many(flat, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'attribute float aA; varying vec2 v; varying vec4 c; void main() { v = position.xz; c = vec4(instanceColor, aA); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: BLOB_F }), MOST * 2, false);
    this.blobs.setColorAt(0, C.set('#000'));
    // the Shield: half an egg of glass, held in brass
    const half = new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), glassy = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide } as const;
    this.glass = new THREE.ShaderMaterial({ ...glassy, vertexShader: GLASS_V, fragmentShader: GLASS_F, uniforms: { uUp: { value: 1 }, uWorn: { value: 0 }, uHit: { value: 0 }, uTime: { value: 0 } } });
    const pane = new THREE.Mesh(half, this.glass), r = CLASS.dome.r; pane.scale.set(r, DOME.high, r); pane.renderOrder = 3; pane.raycast = () => {};
    const brass = lit('#c99a4a', 0.35, 0.75);
    for (let k = 0; k < DOME.ribs; k++) { const a = (k / DOME.ribs) * Math.PI * 2 + 0.26, rib = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 11 }, (_, n) => { const e = (n / 10) * Math.PI / 2; return new THREE.Vector3(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * DOME.high, Math.sin(a) * Math.cos(e) * r); })), 20, 0.045, 6), brass); rib.castShadow = true; rib.raycast = () => {}; this.ribs.add(rib); }
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.085, 8, 56).rotateX(Math.PI / 2), brass), knob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), brass); hoop.position.y = 0.07; hoop.receiveShadow = true; knob.position.y = DOME.high; for (const o of [hoop, knob]) o.raycast = () => {}; this.ribs.add(hoop, knob);
    this.dome.add(pane, this.ribs);
    this.shellMat = new THREE.ShaderMaterial({ ...glassy, vertexShader: GLASS_V, fragmentShader: SHELL_F, uniforms: { uT: { value: 0 }, uTime: { value: 0 } } });
    this.shell = new THREE.Mesh(half, this.shellMat); this.shell.visible = false; this.shell.renderOrder = 4; this.shell.raycast = () => {};
    const { geo, ends } = cracks((x, z) => z > -9.4 && z < 18 && Math.abs(x) < 17, 0.085, 13), dark2 = new THREE.MeshStandardMaterial({ color: '#3d352f', roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); moodLit(dark2);
    this.floor = new THREE.Mesh(geo, dark2); this.opens = ends; this.floor.receiveShadow = true; this.floor.raycast = () => {}; this.group.add(this.floor);
    this.gash = new THREE.Mesh(cracks((_, z) => Math.abs(z) < 7, 0.3, 26).geo, dark2); this.gash.receiveShadow = true; this.gash.raycast = () => {}; this.group.add(this.gash);
    // the bell hangs in a frame of two posts
    const wood = lit('#7a5636'), put = (w: number, h: number, x: number, y: number): void => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), wood); m.position.set(x, y, 0); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; this.bell.add(m); };
    put(0.16, 2.3, -0.55, 1.15); put(0.16, 2.3, 0.55, 1.15); put(1.5, 0.18, 0, 2.3); this.swings.position.y = 2.12; this.swings.scale.setScalar(1.5); this.bell.add(this.swings);
    this.group.add(this.crystal, this.dome, this.shell, this.staff, this.halves, this.saw, this.bell, this.board);
  }

  hide(): void { this.group.removeFromParent(); this.t = -1; }

  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, hands: Hands, eye: THREE.Vector3): void {
    const q = classNow(w)!, t = (w.clock[0] + alpha) / 60, m = moment(w), live = t + (m ? m.t : 0), dt = this.t < 0 || live < this.t ? 0 : Math.min(0.1, live - this.t);
    if (!this.group.parent) this.parent.add(this.group);
    if (this.def !== w.def) this.place(w, ground);
    const near = Math.hypot(eye.x - this.crystal.position.x, eye.z - this.crystal.position.z) < SEEN;
    this.group.visible = near;
    if (!near) { this.t = -1; return; }
    if (this.t < 0 || live < this.t || live > this.t + 1) { this.shut = q.shield; this.since = 9; }
    this.t = live; this.counts = { drops: 0, blobs: 0 }; this.rope.count = this.ice.count = 0;
    this.stone(q); this.shields(q, t, dt); this.pupils(w, q, alpha, t, drawnAt, ground, hands); this.his(w, q, alpha, t, drawnAt, ground, hands); this.chalk(w, q, t, ground);
    this.swings.rotation.z = q.rang < 2.4 ? 0.5 * Math.sin(q.rang * 11) * (1 - q.rang / 2.4) : 0;
    const { drops, blobs } = this.counts;
    this.rope.instanceMatrix.needsUpdate = this.ice.instanceMatrix.needsUpdate = true;
    this.drops.count = drops; this.drops.instanceMatrix.needsUpdate = true; if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
    this.blobs.count = blobs; this.blobs.instanceMatrix.needsUpdate = true; this.blobs.instanceColor!.needsUpdate = true; this.alphas.needsUpdate = true;
  }

  private place(w: World, ground: Ground): void {
    this.def = w.def; this.places.clear();
    const at = (o: THREE.Object3D, id: string): void => { const m = markerOf(w.def, id); o.visible = !!m; if (m) o.position.copy(ground(m.x, m.y)); };
    at(this.crystal, 'crystal-0'); at(this.floor, 'crystal-0'); this.floor.position.y += 0.025; at(this.gash, 'village-0'); this.gash.position.set(this.gash.position.x - 1, this.crystal.position.y - BELOW + 0.05, this.crystal.position.z + 36); at(this.bell, 'bell-0'); at(this.board, 'timetable-0'); this.bell.position.x += 1.1; this.board.rotation.y = -0.35; this.board.scale.setScalar(1.15);
    this.dome.position.copy(this.crystal.position); this.dome.position.x += CLASS.dome.x;
  }

  private drop(p: THREE.Vector3, s: number, color: THREE.ColorRepresentation): void { if (this.counts.drops >= DROPS) return; O.position.copy(p); O.quaternion.identity(); O.scale.setScalar(s); O.updateMatrix(); this.drops.setMatrixAt(this.counts.drops, O.matrix); this.drops.setColorAt(this.counts.drops++, C.set(color)); }
  private blob(p: THREE.Vector3, r: number, color: THREE.ColorRepresentation, a: number): void { const n = this.counts.blobs; if (n >= MOST * 2) return; O.position.copy(p); O.position.y += 0.04; O.quaternion.identity(); O.scale.set(r * 2, 1, r * 2); O.updateMatrix(); this.blobs.setMatrixAt(n, O.matrix); this.blobs.setColorAt(n, C.set(color)); this.alphas.setX(n, a); this.counts.blobs++; }

  /** One bead of a stream at p, r u thick and `long` u along `way`. */
  private strand(m: THREE.InstancedMesh, p: THREE.Vector3, way: THREE.Vector3, r: number, long: number): void { if (m.count >= ROPE * 8) return; O.position.copy(p); O.quaternion.setFromUnitVectors(UP, way.normalize()); O.scale.set(r, long, r); O.updateMatrix(); m.setMatrixAt(m.count++, O.matrix); }

  private stone(q: ClassNow): void {
    this.states.forEach((o, k) => { o.visible = k === q.slices; });
    this.slabs.forEach((o, k) => { o.visible = k < q.slices; o.position.set([2.1, 2.5, 2][k], 0.17 + 0.34 * (k === 2 ? 1 : 0), [0.9, -0.5, 0.8][k]); o.rotation.y = [0.3, 1.1, 0.7][k]; });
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
      const row = rowOf(w, i); if (!row) continue;
      const f = hands.fists(i); if (!f) continue;
      const c = castNow(w, i), yaw = Math.PI / 2 - w.bodies.face[i] * Math.PI * 2, winds = c ? Math.min(1, c.winds + alpha / 60) : 0, off = (row <= 3 && (q.closed & (1 << row)) !== 0) || flee, [x, y] = drawnAt(i);
      if (row <= 3 && Math.hypot(w.bodies.vx[i], w.bodies.vy[i]) < 0.1) this.places.set(row * 8 + w.klass!.place[i], [x, y]);
      const neck = hands.boneAt(i, 'neck'), spine = hands.boneAt(i, 'Spine01');
      if (neck) { neck.getWorldPosition(O.position); O.quaternion.setFromAxisAngle(UP, yaw); O.scale.setScalar(1); O.updateMatrix(); this.collars.setMatrixAt(worn, O.matrix); }
      if (spine) { spine.getWorldPosition(O.position); W.set(Math.sin(yaw), 0, Math.cos(yaw)); O.position.addScaledVector(W, -0.33); O.quaternion.setFromAxisAngle(UP, yaw); O.scale.setScalar(1); O.updateMatrix(); this.bags.setMatrixAt(worn, O.matrix); O.position.y += 0.1; O.updateMatrix(); this.flaps.setMatrixAt(worn, O.matrix); }
      worn++;
      if (row === ROW.bell || !this.rods) continue;
      // the rod: upright, back over the shoulder as it winds up, and down at the mark
      const tip = c ? (winds < 0.75 ? -0.7 * smooth(winds * 2) : -0.7 + 2.1 * smooth((winds - 0.75) * 5)) : 0.45;
      O.position.copy(f[1]); O.quaternion.setFromAxisAngle(UP, yaw).multiply(Q.setFromAxisAngle(V.set(1, 0, 0), tip)); O.scale.setScalar(ROD); O.updateMatrix(); this.rods.haft.setMatrixAt(n, O.matrix); this.rods.chip.setMatrixAt(n, O.matrix);
      const col = CHIP[row]; this.rods.chip.setColorAt(n++, off ? C.set(DARK) : C.set(col).multiplyScalar(0.75 + 1.3 * winds + 0.06 * Math.sin(t * 3 + i)));
      if (!c) continue;
      const end = V.set(0, 0.55, 0).applyMatrix4(O.matrix).clone(), to = ground(c.x, c.y).clone();
      if (winds > 0.3) this.glow(end, col, 5 * winds, 5, 1.6);
      this.blob(to, 0.5 + 1.1 * smooth(winds * 1.3), row === ROW.earth ? '#2c1f18' : row === ROW.cold ? '#dfeeff' : '#2c4a52', 0.24 * smooth(winds * 1.6));
      if (winds < 0.62) continue;
      // on its way: a string of water, or of snow
      if (row === ROW.earth || row === ROW.late) continue;
      const k = (winds - 0.62) / 0.38, h = 1.2 + 0.16 * end.distanceTo(to), way = (u: number, o: THREE.Vector3): THREE.Vector3 => { o.copy(end).lerp(to, u); o.y += 4 * h * u * (1 - u); return o; };
      const head = Math.min(1, k * 1.3), long = 0.42, step = long / ROPE;
      for (let j = 0; j < ROPE; j++) {
        const u = head - j * step; if (u < 0) break;
        const s = hash(j * 3.3 + i), thin = 1 - j / ROPE;
        way(u, W); way(Math.min(1, u + 0.02), V).sub(W);
        if (row === ROW.water) { this.strand(this.rope, W, V, (0.05 + 0.09 * thin) * (1 + 0.1 * Math.sin(j * 1.7 + t * 22)), (end.distanceTo(to) + h) * step * 1.7); if (j % 4 === 0) { W.add(V.set(s - 0.5, hash(j + i) - 0.3, hash(j * 7 + i) - 0.5).multiplyScalar(0.6)); this.drop(W, 0.04 + 0.05 * s, '#bdf0ee'); } }
        else if (j % 2 === 0) { const o = V.clone(); W.add(V.set(s - 0.5, hash(j + i) - 0.5, hash(j * 7 + i) - 0.5).multiplyScalar(0.75)); this.strand(this.ice, W, o, 0.05 + 0.07 * s, 0.16 + 0.22 * s); this.drop(W.add(V.set(s - 0.5, 0.2, hash(j + 2) - 0.5).multiplyScalar(0.7)), 0.04, '#f1f8ff'); }
      }
    }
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

  /** What Vidar holds, and the Arcane he draws in and lets go. */
  private his(w: World, q: ClassNow, alpha: number, t: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, hands: Hands): void {
    const i = q.vidar, f = i >= 0 ? hands.fists(i) : null, d = vidarDoes(w, q, alpha), m = moment(w), broken = q.phase === CLASS_PHASE.won && (!m || m.t >= SNAPS);
    this.staff.visible = !!f && !broken; this.halves.visible = !!f && broken; this.saw.visible = !!f && q.phase < CLASS_PHASE.all;
    this.shell.visible = false;
    if (!f) return;
    const [x, y] = drawnAt(i), here = ground(x, y).clone(), saws = d.move === 'saws' || d.move === 'looks';
    const on = (o: THREE.Object3D, bone: string): void => { hands.boneAt(i, bone)?.matrixWorld.decompose(o.position, o.quaternion, W); };
    if (saws) { on(this.saw, 'held'); this.staff.position.copy(ground(x - 1.1, y + 0.7)); this.staff.position.y += 1.05; this.staff.rotation.set(0, 0, 0.12); }
    else { on(this.staff, 'held'); this.saw.position.copy(ground(x + 0.4, y + 0.9)); this.saw.position.y += 0.08; this.saw.rotation.set(Math.PI / 2, 0, 0.9); }
    if (broken) this.halves.children.forEach((o) => on(o, o.name === 'top' ? 'held-top' : 'held'));
    this.staff.updateMatrixWorld(true);
    const top = V.set(0, 1.5, 0).applyMatrix4(this.staff.matrixWorld).clone();
    // what he is warded against goes round him, in splinters
    if (q.phase === CLASS_PHASE.all && q.ward && q.does !== KNOWS.spent) for (let k = 0; k < 5; k++) { const a = t * 1.6 + (k / 5) * Math.PI * 2; W.set(here.x + Math.cos(a) * 0.95, here.y + 1.15 + 0.25 * Math.sin(t * 2 + k * 2), here.z + Math.sin(a) * 0.95); this.drop(W, 0.1, EL_COL[q.ward] ?? '#fff'); }
    if (q.self && q.selfT < CLASS.himself.winds) this.glow(top, CHIP[q.self], 14 * smooth(q.selfT / CLASS.himself.winds), 7, 1.6);
    if (q.phase !== CLASS_PHASE.all) return;
    if (q.does === KNOWS.glow) {
      const k = clamp((q.doesT + alpha / 60) / CLASS.all.glow); this.glow(top, '#a66bff', 60 * k * k, 9 + 8 * k, 1.5);
      for (let j = 0; j < 60; j++) { const u = (hash(j * 1.7) + t * (0.7 + k)) % 1, a = hash(j * 9.1) * Math.PI * 2 + u * 2.6, r = (1 - u) ** 1.4 * (2.5 + 4 * hash(j + 3)); W.set(top.x + Math.cos(a) * r, top.y + (hash(j * 4.3) - 0.6) * 2.4 * (1 - u), top.z + Math.sin(a) * r); this.drop(W, (0.03 + 0.07 * hash(j)) * smooth(k * 3) * smooth(u * 5), j % 3 ? '#9a5cff' : '#eadcff'); }
      this.drop(top, 0.12 + 0.34 * k + 0.03 * Math.sin(t * 40), '#e9d8ff');
    }
    const s = q.does === KNOWS.spent ? q.doesT + alpha / 60 : 9;
    if (s < 0.55) { const k = smooth(s / 0.55); this.shell.visible = true; this.shell.position.copy(here); this.shell.scale.set(0.5 + CLASS.all.blast * k, 0.5 + 7 * k, 0.5 + CLASS.all.blast * k); this.shellMat.uniforms.uT.value = k; this.shellMat.uniforms.uTime.value = t * 3; this.glow(V.copy(here).setY(here.y + 1.5), '#b07bff', 120 * (1 - k), 22, 1.3); }
  }

  /** The walls he raised, and the chalk: on its way down, and where it lies. */
  private chalk(w: World, q: ClassNow, t: number, ground: Ground): void {
    const wl = w.walls, c = markerOf(w.def, 'crystal-0')!;
    let n = 0;
    const put = (x: number, y: number, up: number, sx: number, sy: number, sz: number, turn: number, tilt = 0): void => { if (n >= BLOCKS) return; O.position.copy(ground(x, y)); O.position.y += up + sy / 2 - 0.12; O.rotation.set(tilt, turn, tilt * 0.6); O.scale.set(sx, sy, sz); O.updateMatrix(); this.blocks.setMatrixAt(n++, O.matrix); };
    // the wall that shuts Gaute in, and what is left of it once he has walked out
    const shut = markerOf(w.def, 'gaute-0'), out = q.phase === CLASS_PHASE.won;
    if (shut) for (const [k, [x, up, size]] of ([[-1.5, 0, 1.6], [0.1, 0, 1.5], [1.6, 0, 1.4], [-0.8, 1.45, 1.35], [0.8, 1.4, 1.4], [0, 2.7, 1.1]] as const).entries()) if (!out) put(shut.x + 0.2 * up, shut.y + x, up, size, size * 0.96, size, 0.3 * hash(k) - 0.15); else put(shut.x + 1.6 + 1.7 * hash(k), shut.y + x * 2.1, 0, size * 0.8, size * 0.7, size * 0.8, k * 1.9);
    let run = 0;
    for (let k = 0; k < MAX_WALLS; k++) {
      if (wl.type[k] !== WALL.rock) { run = 0; continue; }
      const mx = (wl.x1[k] + wl.x2[k]) / 2, my = (wl.y1[k] + wl.y2[k]) / 2, dx = wl.x2[k] - wl.x1[k], dy = wl.y2[k] - wl.y1[k], long = Math.hypot(dx, dy), turn = -Math.atan2(dy, dx);
      if (wl.owner[k] === TERRAIN) { if (Math.hypot(mx - c.x, my - c.y) < 1.3) continue; const N = Math.max(1, Math.round(long / 1.2)); for (let j = 0; j < N; j++) { const u = (j + 0.5) / N; put(wl.x1[k] + dx * u, wl.y1[k] + dy * u, 0, long / N * 1.04, 1.25 + 0.3 * hash(k + j * 3), 0.85, turn + 0.06 * (hash(j + k) - 0.5)); if (j % 2) put(wl.x1[k] + dx * u, wl.y1[k] + dy * u, 1.2, long / N * 0.8, 0.65, 0.7, turn + 0.3 * (hash(j) - 0.5)); } continue; }
      if (!isVidar(w, wl.owner[k])) continue;
      // (each fallen block is four walls round a square: one drawing for the first of them that still stands)
      if (long < 1.7 && run++ % 4 === 0) { const inx = mx - dy / 2, iny = my + dx / 2; put(inx, iny, 0, 1.75, 1.9, 1.7, hash(k) * 0.5, 0.05); put(inx + 1.15, iny + 0.55, 0, 0.6, 0.5, 0.55, hash(k + 3) * 3); put(inx - 0.8, iny + 1, 0, 0.42, 0.36, 0.45, hash(k + 5) * 3); }
    }
    // the hill gives way over the village: the green tears open, and chalk comes rolling down between the houses
    const m = moment(w), gone = q.phase === CLASS_PHASE.waits || q.phase === CLASS_PHASE.lesson ? 0 : m?.name === 'slides' ? clamp((m.t - SLIDES[0]) / (SLIDES[1] - SLIDES[0])) : 1, base = this.crystal.position;
    this.gash.visible = gone > 0; this.gash.scale.set(0.15 + 0.85 * smooth(gone), 1, 0.3 + 0.7 * gone);
    if (gone > 0) for (let k = 0; k < 11; k++) {
      const u = clamp(gone * 1.7 - hash(k + 2) * 0.7), size = 0.7 + 1.5 * hash(k * 3 + 1), x = base.x - 13 + 26 * ((k + hash(k)) / 11), z = base.z + 22.5 + (4 + 11 * hash(k + 7)) * u, y = base.y - BELOW * Math.min(1, (u * 1.9) ** 2) + Math.abs(Math.sin(u * 9)) * 1.1 * (1 - u) + size * 0.4;
      if (u > 0 && n < BLOCKS) { O.position.set(x, y, z); O.rotation.set(u * 9 + k, k * 1.3, u * 3); O.scale.set(size, size * 0.8, size * 0.9); O.updateMatrix(); this.blocks.setMatrixAt(n++, O.matrix); }
      if (u > 0.05 && gone < 1) for (let j = 0; j < 7; j++) { const s = hash(j + k * 7), a = (t * 1.3 + s) % 1; W.set(x + (hash(j * 3 + k) - 0.5) * 2.4, y + a * 1.7, z - a * 1.5 + (s - 0.5) * 1.5); this.drop(W, (0.1 + 0.2 * s) * (1 - a), '#e9e1d2'); }
    }
    for (const [k, f] of q.chalk.entries()) {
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
    this.k += ((on ? 1 : 0) - this.k) * k; this.far += ((q.phase === CLASS_PHASE.all ? 0 : q.phase === CLASS_PHASE.place ? 0.5 : 1) - this.far) * k;
    return { x: (c.x - cx) * 0.3 * this.k, y: Math.max(-LOOK.most, (c.y - LOOK.north * this.far - cy) * LOOK.leans) * this.k, pull: 1 + (LOOK.last + (LOOK.pulls - LOOK.last) * this.far) * this.k };
  }
}
/** u from the crystal it holds within, u north of it that it aims at while the class sits there, the share of the way it leans and the most of it (u), and how much further out it is then and in the last round. */
const LOOK = { near: 26, north: 10, leans: 0.6, most: 9.5, pulls: 0.4, last: 0.12 } as const;
