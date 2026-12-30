/**
 * What is on the land of the long furrow that no model has as it is needed: the cart that goblins
 * pile a field up on, which burns when somebody sets fire to it (sim furrow-land.ts tickLoad); the list in their camp of who
 * carries the bell when: odd planks nailed over a rack, with a row of strokes for each of them. The village's power source overloads: green light
 * pours from its ring, and the ground round it is a thicket, till the ox is home. And beside the farm the ground has burst where the green
 * stone came up, with barley far too tall about it. Turid's halter hangs by the road where she waits. why: design/2026-12-29-the-long-furrow
 */
import * as THREE from 'three';
import { KIND, MAX_BODIES, MAX_SEATS, loadBurnt, markerOf, workAdd, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { LOAD_BURNS } from '../scene-times';
import { kitMat, kitModel } from '../world/kit-render';
import { smokeMesh, tintSmoke } from '../world/kit-smoke';
import { BROWN } from './furrow-ferns';
import { WELL, pullsAt } from './furrow-fx';
import type { Glow } from './fx/lights';
import { hash } from './fx/math';

type Ground = (x: number, y: number) => THREE.Vector3;
/** u from the picture's middle that they are drawn; s the load burns, and smokes after; and how dark it ends. */
const NEAR = 70, BURNS = LOAD_BURNS, SMOKES = 50, CHAR = new THREE.Color('#1d1815');
/** The sacks on the cart: u along it and across from its middle, u over the ground, size, and turned (radians). */
const SACKS = [[-1, -0.35, 1.05, 0.8, 0.3], [0.95, 0.3, 1.05, 0.85, 2.1], [0, 0, 1.15, 0.9, 1.2], [-0.45, 0.1, 2.0, 0.7, 4], [0.55, -0.1, 1.95, 0.66, 5.2]] as const;
/** Flames: u along, across and up, height, width. */
const FLAMES = [[0, 0.2, 1.9, 2.6, 1.1], [-1, 0.3, 1.2, 2, 0.9], [1, 0.4, 1.3, 2.2, 0.95], [0.4, 0.8, 0.8, 1.6, 0.8], [-0.6, 0.8, 0.7, 1.5, 0.75], [0, 0.3, 2.8, 1.7, 0.7]] as const;

/** The ring's height over the ground at the power source, u, and that of what fills it; the light's colour; and the ferns of the thicket: how many, and u from its middle they stand. */
const RING = 3.5, BOWL = 3.05, LIFE = 0x10ff36, THICKET = 150, FROM = 3.2, TO = 9.5;
/** At the most how many vines are drawn, from those who pull to the arm each has hold of; how thick, and how high over the ground they hold them, u. */
const VINES = 8, VINE = 0.1, HANDS = 1.5;
/** u from Turid that her ox's halter hangs on its post. */
const HALTER = [-2.7, 0.4] as const;
/** How many falls of light run over the ring's rim, and how many sparks rise from it. */
const FALLS = 9, SPARKS = 26;

/** Light that falls: ribbons out over the rim and down to the ground, bright at the top. `uv.y` runs along each, for its shader to send waves down. */
function fallsGeo(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], index: number[] = [], rows = 12;
  for (let k = 0; k < FALLS; k++) {
    const a = (k / FALLS) * Math.PI * 2 + hash(k) * 0.4, wide = 0.42 + hash(k + 5) * 0.4, out = 1.7 + hash(k + 9) * 0.9, c = Math.cos(a), s = Math.sin(a), first = pos.length / 3;
    for (let q = 0; q <= rows; q++) {
      const v = q / rows, r = 0.35 + out * v ** 0.75, y = RING + 0.9 * Math.sin(v * Math.PI * 0.55) - (RING + 0.85) * v * v, half = wide * (0.5 + 0.7 * v);
      for (const e of [-1, 1]) { pos.push(c * r - s * half * e, y, s * r + c * half * e); uv.push((e + 1) / 2, v + k * 7); }
      if (q < rows) { const o = first + q * 2; index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  return g;
}
const FALL_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FALL_FRAG = `varying vec2 vUv; uniform float uT, uK; uniform vec3 uC;
void main() {
  float k = floor(vUv.y / 7.0), v = vUv.y - k * 7.0, x = abs(vUv.x - 0.5) * 2.0;
  float wave = 0.6 + 0.4 * sin(v * 9.0 - uT * 3.2 + k * 2.1 + sin(vUv.x * 7.0 + k) * 0.9);
  float a = (1.0 - smoothstep(0.15, 1.0, x)) * wave * smoothstep(0.0, 0.08, v) * (1.0 - smoothstep(0.55, 1.0, v));
  gl_FragColor = vec4(mix(uC, vec3(0.25, 1.0, 0.25), 0.25 * (1.0 - v) * (1.0 - x)) * a * uK, 1.0);
}`;

/** The barley: how many stalks, and how high they stand (u: a wizard's hat is lost among them). */
const STALKS = 170, HIGH = [2.3, 3.7] as const;
/** One stalk, 1 high: a stem that bends over under its ear, two long leaves, and the ear with its beard. Every face is seen from both sides. */
function stalkGeo(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], stem = (t: number): [number, number] => [0.2 * t ** 3, t - 0.1 * t ** 6];
  const face = (c: THREE.Color, ...p: number[][]): void => { for (const [x, y, z] of p) { pos.push(x, y, z); col.push(c.r, c.g, c.b); } };
  const green = new THREE.Color('#7f9a3c'), ripe = new THREE.Color('#c9ab4a'), beard = new THREE.Color('#e6cf7c'), foot = new THREE.Color('#5d7430');
  // (crossed, so that it has a width from every side)
  for (const [ax, az] of [[1, 0], [0, 1]]) for (let k = 0; k < 6; k++) {
    const [x0, y0] = stem(k / 6 * 0.86), [x1, y1] = stem((k + 1) / 6 * 0.86), w = 0.012, c = foot.clone().lerp(ripe, (k + 0.5) / 6);
    face(c, [x0 - w * ax, y0, -w * az], [x0 + w * ax, y0, w * az], [x1 + w * ax, y1, w * az], [x0 - w * ax, y0, -w * az], [x1 + w * ax, y1, w * az], [x1 - w * ax, y1, -w * az]);
  }
  for (const [at, a] of [[0.22, 0.6], [0.42, 3.5]]) {
    const [x, y] = stem(at), dx = Math.cos(a), dz = Math.sin(a);
    face(green, [x - dz * 0.02, y, dx * 0.02], [x + dz * 0.02, y, -dx * 0.02], [x + dx * 0.13, y + 0.16, dz * 0.13], [x + dx * 0.13 - dz * 0.02, y + 0.16, dz * 0.13 + dx * 0.02], [x + dx * 0.13 + dz * 0.02, y + 0.16, dz * 0.13 - dx * 0.02], [x + dx * 0.3, y + 0.06, dz * 0.3]);
  }
  // the ear hangs on from the stem's end, thickest a third along
  const [ex, ey] = stem(0.86), along = (t: number): [number, number] => [ex + 0.2 * t, ey + 0.1 * t - 0.2 * t * t], thick = [0.012, 0.036, 0.032, 0.004];
  for (let k = 0; k < 3; k++) for (let q = 0; q < 5; q++) {
    const ring = (n: number, u: number): number[] => { const [x, y] = along(n / 3), a = (u / 5) * Math.PI * 2; return [x + Math.sin(a) * thick[n] * 0.5, y + Math.cos(a) * thick[n], Math.sin(a) * thick[n]]; };
    face(ripe, ring(k, q), ring(k + 1, q), ring(k + 1, q + 1), ring(k, q), ring(k + 1, q + 1), ring(k, q + 1));
  }
  for (let k = 0; k < 7; k++) { const [x, y] = along(0.25 + k * 0.1), z = (k % 2 ? 1 : -1) * (0.02 + 0.006 * k); face(beard, [x, y - 0.006, z * 0.5], [x, y + 0.006, z * 0.5], [x + 0.17, y - 0.02, z * 2.4]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
/** It stands thick behind the burst ground and to its sides, and open towards the camera. */
function barley(): THREE.InstancedMesh {
  const all = new THREE.InstancedMesh(stalkGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), STALKS), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  for (let k = 0; k < STALKS; k++) {
    const a = -Math.PI / 2 + (hash(k + 40) * 2 - 1) * 2.15, back = Math.cos((a + Math.PI / 2) / 1.45), r = 1.7 + hash(k + 41) ** 1.3 * (0.7 + 1.4 * back), high = (HIGH[0] + (HIGH[1] - HIGH[0]) * hash(k + 42)) * (0.62 + 0.38 * back);
    q.setFromEuler(new THREE.Euler((hash(k + 43) - 0.5) * 0.22, hash(k + 44) * Math.PI * 2, (hash(k + 45) - 0.5) * 0.22));
    all.setMatrixAt(k, m.compose(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), q, new THREE.Vector3(high, high, high)));
    all.setColorAt(k, c.setScalar(0.78 + 0.34 * hash(k + 46)));
  }
  return all;
}
/** Burst ground: tongues of dark earth out from a middle, each wide at its root and split to a point. */
function burstGeo(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], n = 11;
  for (let k = 0; k < n; k++) {
    const a = ((k + hash(k + 40) * 0.6) / n) * Math.PI * 2, long = 1.7 + hash(k + 50) * 1.7, w = 0.34, bend = (hash(k + 60) - 0.5) * 0.5, p = (u: number, t: number): number[] => [Math.cos(t) * u, 0.05, Math.sin(t) * u];
    const mid = p(long * 0.55, a + bend * 0.5), l = p(0.75, a - w), r = p(0.75, a + w), tip = p(long, a + bend), ml = [mid[0] - Math.sin(a) * 0.14, 0.05, mid[2] + Math.cos(a) * 0.14], mr = [mid[0] + Math.sin(a) * 0.14, 0.05, mid[2] - Math.cos(a) * 0.14];
    for (const [q, d] of [[[0, 0.05, 0], 0.4], [r, 0.8], [l, 0.8], [l, 0.8], [r, 0.8], [ml, 0.7], [r, 0.8], [mr, 0.7], [ml, 0.7], [ml, 0.7], [mr, 0.7], [tip, 1]] as [number[], number][]) { pos.push(...q); col.push(0.05 * d, 0.038 * d, 0.026 * d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}

/** A flame: a crossed pair of leaf shapes, hot below and thin above. */
function flameGeo(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], index: number[] = [], rows = 6;
  for (let c = 0; c < 2; c++) for (let q = 0; q <= rows; q++) {
    const v = q / rows, wide = 0.5 * Math.sin(Math.PI * (0.18 + 0.82 * v)) ** 0.8, a = (c * Math.PI) / 2;
    for (const s of [-1, 0, 1]) { pos.push(Math.cos(a) * s * wide, v, Math.sin(a) * s * wide); const hot = (1 - v) * (s ? 0 : 1); col.push(1.6, 0.35 + 0.75 * hot, 0.06 + 0.3 * hot * hot, s ? 0 : 0.85 * (1 - v ** 3)); }
    if (q < rows) { const o = (c * (rows + 1) + q) * 3; for (const e of [0, 1]) index.push(o + e, o + e + 1, o + e + 3, o + e + 1, o + e + 4, o + e + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(index);
  return g;
}

export class FurrowThings {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly load = new THREE.Group();
  private readonly sacks: THREE.Object3D[] = [];
  private readonly flames: THREE.Mesh[] = [];
  private readonly board = new THREE.Group();
  /** The load's own skins, so that the land's other carts and sacks stay as they are. */
  private readonly skins: { m: THREE.MeshStandardMaterial; c: THREE.Color }[] = [];
  private readonly smoke = smokeMesh({ z: 0, r: 0.7, puffs: 12, life: 6, rise: 7, drift: 2.4, grow: 3 }, 1, 53);

  /** The power source: what pours, what rises, and the thicket. */
  private readonly source = new THREE.Group();
  private readonly pours = new THREE.ShaderMaterial({ vertexShader: FALL_VERT, fragmentShader: FALL_FRAG, uniforms: { uT: { value: 0 }, uK: { value: 1 }, uC: { value: new THREE.Color(0.05, 0.82, 0.13) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  private readonly fills = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.08, 0.85, 0.16), transparent: true, depthWrite: false });
  private readonly sparks: THREE.InstancedMesh;
  private readonly vines: THREE.InstancedMesh;
  private readonly stone = new THREE.Group();
  private readonly halter = new THREE.Group();
  private ferns: THREE.InstancedMesh | null = null;
  private wilted = -1;
  private readonly lightAt = new THREE.Vector3();
  private def: World['def'] | null = null;

  constructor(parent: THREE.Object3D, private readonly glow: Glow) {
    const pours = new THREE.Mesh(fallsGeo(), this.pours); pours.raycast = () => {}; pours.renderOrder = 2;
    this.sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.075), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2, 0.35), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), SPARKS);
    this.sparks.frustumCulled = false; this.sparks.raycast = () => {};
    this.vines = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6f7c34, roughness: 0.9 }), VINES);
    this.vines.frustumCulled = false; this.vines.castShadow = true; this.vines.raycast = () => {};
    // (what fills the ring: the light itself, green, over the pale stone)
    const full = new THREE.Mesh(new THREE.CircleGeometry(1.75, 28).rotateX(-Math.PI / 2), this.fills); full.position.y = BOWL; full.raycast = () => {}; full.renderOrder = 1;
    this.source.add(full, pours, this.sparks); this.group.add(this.source, this.vines, this.stone, this.halter);
    this.group.name = 'the furrow\'s things'; parent.add(this.group);
    const fire = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), leaf = flameGeo();
    for (let k = 0; k < FLAMES.length; k++) { const m = new THREE.Mesh(leaf, fire); m.raycast = () => {}; this.flames.push(m); this.load.add(m); }
    tintSmoke(this.smoke, new THREE.Color('#8f867e'), new THREE.Color('#4a4347'), 0.3);
    this.group.add(this.load, this.smoke, this.board);
  }

  hide(): void { this.group.visible = false; }

  /** A copy of a kit model with skins of its own, or null until it has come. */
  private own(name: string): THREE.Object3D | null {
    const from = kitModel(name);
    if (!from) return null;
    const o = from.clone(true), had = new Map<THREE.Material, THREE.Material>();
    const mine = (s: THREE.Material): THREE.Material => {
      let k = had.get(s) as THREE.MeshStandardMaterial | undefined;
      if (!k) { k = s.clone() as THREE.MeshStandardMaterial; k.onBeforeCompile = s.onBeforeCompile; k.customProgramCacheKey = s.customProgramCacheKey; had.set(s, k); if (k.color) this.skins.push({ m: k, c: k.color.clone() }); }
      return k;
    };
    o.traverse((q) => { const m = q as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.raycast = () => {}; m.material = Array.isArray(m.material) ? m.material.map(mine) : mine(m.material); });
    return o;
  }

  private pile(): void {
    const cart = this.sacks.length ? null : this.own('cart'), sack = cart && kitModel('stolen-sacks');
    if (!cart || !sack) return;
    this.load.add(cart);
    for (const [x, z, y, size, turn] of SACKS) { const s = this.own('stolen-sacks')!; s.position.set(x, y, z); s.rotation.y = turn; s.scale.multiplyScalar(size); s.userData.tall = s.scale.y; this.sacks.push(s); this.load.add(s); }
  }

  /** Two posts, five odd planks across them, and on each plank the strokes of whoever has that shift: a full hand of them is crossed through. */
  private nail(): void {
    if (this.board.children.length) return;
    const wood = (kitMat('deck-weathered') as THREE.MeshStandardMaterial | undefined) ?? new THREE.MeshStandardMaterial({ color: 0x8b6a45, roughness: 1 }), chalk = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 1 }), iron = new THREE.MeshStandardMaterial({ color: 0x2c2724, roughness: 0.7 });
    const bit = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, lean = 0): void => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.rotation.z = lean; q.castShadow = m === wood; q.receiveShadow = true; q.raycast = () => {}; this.board.add(q); };
    bit(0.3, 3.7, 0.3, wood, -1.75, 1.85, 0, 0.05); bit(0.27, 3.4, 0.27, wood, 1.7, 1.7, 0, -0.06);
    // (over them what the list is about: a bell, scratched on a board of its own)
    bit(1.25, 1.15, 0.13, wood, 0.1, 3.95, 0.24, -0.05);
    for (const [x, y, long, lean] of [[-0.19, 4, 0.52, -0.22], [0.39, 4, 0.52, 0.22], [0.1, 3.72, 0.86, 0], [0.1, 4.28, 0.34, 0], [0.1, 4.37, 0.14, 0], [0.1, 3.6, 0.13, 0]]) bit(lean ? 0.075 : long, lean ? long : 0.075, 0.03, chalk, x, y, 0.32, lean);
    for (let k = 0; k < 5; k++) {
      const y = 0.95 + k * 0.55, lean = (hash(k + 3) - 0.5) * 0.13, long = 4 + hash(k + 11) * 1.1, x = (hash(k + 7) - 0.5) * 0.5, cos = Math.cos(lean), sin = Math.sin(lean), on = (u: number, v: number): [number, number] => [x + u * cos - v * sin, y + u * sin + v * cos];
      bit(long, 0.47, 0.13, wood, x, y, 0.2, lean);
      for (const u of [-1.75, 1.7]) bit(0.1, 0.1, 0.05, iron, ...on(u - x, 0.02), 0.29);
      const n = 3 + Math.floor(hash(k + 19) * 6);
      for (let q = 0; q < n; q++) { const u = -1.35 + q * 0.27 + Math.floor(q / 5) * 0.2; if (q % 5 === 4) bit(1.05, 0.06, 0.03, chalk, ...on(u - 0.68, 0), 0.28, lean + 0.32); else bit(0.065, 0.3, 0.03, chalk, ...on(u, 0), 0.28, lean + (hash(k * 9 + q) - 0.5) * 0.3); }
    }
  }

  /** A small post with an ox's halter on it: the loop over his head, the noseband, and the rope he is led by, down to the grass. Nobody is in it. */
  private hangHalter(): void {
    if (this.halter.children.length) return;
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5b3c, roughness: 1 }), rope = new THREE.MeshStandardMaterial({ color: 0xd9bd84, roughness: 1 }), iron = new THREE.MeshStandardMaterial({ color: 0x4b4642, roughness: 0.6 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; q.raycast = () => {}; this.halter.add(q); return q; };
    const cord = (thick: number, closed: boolean, ...pts: [number, number, number][]): void => { add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), 40, thick, 6, closed), rope); };
    add(new THREE.CylinderGeometry(0.11, 0.14, 2.2, 7), wood, 0, 1.1, 0).rotation.z = 0.04;
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6).rotateX(Math.PI / 2), wood, 0, 2, 0.25);
    cord(0.065, true, [0, 2.07, 0.36], [-0.42, 1.6, 0.4], [-0.36, 1.02, 0.42], [0, 0.88, 0.46], [0.38, 1.04, 0.42], [0.44, 1.6, 0.4]);
    cord(0.065, true, [-0.38, 1.12, 0.36], [0, 1.2, 0.66], [0.4, 1.12, 0.36], [0, 1.04, 0.3]);
    cord(0.05, false, [0, 0.88, 0.46], [0.1, 0.45, 0.6], [0.34, 0.1, 0.8], [0.9, 0.08, 0.95], [1.15, 0.08, 0.55], [0.75, 0.09, 0.35], [0.5, 0.1, 0.7], [0.95, 0.1, 1.25]);
    for (const x of [-0.38, 0.4]) add(new THREE.TorusGeometry(0.1, 0.035, 6, 12), iron, x, 1.1, 0.42);
  }

  /** A taut vine from everyone who pulls to the arm it has hold of. */
  private pulls(w: World, on: boolean, t: number, ground: Ground): void {
    const o = new THREE.Object3D(), b = w.bodies;
    let n = 0;
    if (on) for (let i = MAX_SEATS; i < MAX_BODIES && n < VINES; i++) {
      const tip = b.kind[i] === KIND.enemy ? pullsAt(w, i) : null;
      if (!tip) continue;
      const from = ground(b.x[i], b.y[i]).clone(), to = ground(...tip).clone(), shakes = Math.sin(t * 31 + i * 2) * 0.03;
      from.y += HANDS; to.y += WELL.high;
      o.position.copy(from).add(to).multiplyScalar(0.5); o.position.y += shakes; o.lookAt(to); o.scale.set(VINE, VINE, from.distanceTo(to)); o.updateMatrix();
      this.vines.setMatrixAt(n++, o.matrix);
    }
    this.vines.count = n; this.vines.visible = n > 0; this.vines.instanceMatrix.needsUpdate = true;
    workAdd('vines pulled', n);
  }

  /** The thicket: low by the keeper and those who pull at the arms, over their heads behind it. */
  private thicket(w: World, m: { x: number; y: number }, ground: Ground, sunk: number): void {
    if (!this.ferns) {
      let own: THREE.Mesh | null = null;
      kitModel('fern')?.traverse((o) => { if (!own && (o as THREE.Mesh).isMesh) own = o as THREE.Mesh; });
      if (!own) return;
      const { geometry, material } = own as THREE.Mesh;
      this.ferns = new THREE.InstancedMesh(geometry, material, THICKET); this.ferns.castShadow = this.ferns.receiveShadow = true; this.ferns.frustumCulled = false; this.ferns.raycast = () => {}; this.ferns.setColorAt(0, new THREE.Color(1, 1, 1));
      this.source.add(this.ferns); this.wilted = -1;
    }
    if (Math.abs(this.wilted - sunk) < 0.01) return;
    this.wilted = sunk; workAdd('thicket laid', THICKET);
    const at = ground(m.x, m.y).clone(), m4 = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tint = new THREE.Color(), feet = ['eivind-0', ...[0, 1, 2, 3].map((n) => `springwell-${n}`)].map((id) => markerOf(w.def, id)).filter((q) => !!q);
    for (let k = 0; k < THICKET; k++) {
      const a = k * 2.39996, r = FROM + (TO - FROM) * ((k + 0.5) / THICKET) ** 0.7 + hash(k + 70) * 0.6, x = m.x + Math.cos(a) * r, y = m.y + Math.sin(a) * r, behind = y < m.y - 1.6 && Math.abs(x - m.x) > 0.8, stands = feet.some((q) => Math.hypot(q!.x - x, q!.y - y) < 1.2);
      const high = (stands ? 0 : behind ? 1.7 + 2.2 * hash(k + 80) : 0.5 + 0.55 * hash(k + 80)) * (1 - 0.45 * (r / TO) ** 2) * (1 - 0.72 * sunk), g = ground(x, y);
      m4.compose(this.lightAt.set(g.x - at.x, g.y - at.y, g.z - at.z), turn.setFromAxisAngle(up, hash(k + 90) * 6.28), new THREE.Vector3(high * 0.95, high, high * 0.95));
      this.ferns.setMatrixAt(k, m4); this.ferns.setColorAt(k, tint.setScalar(0.85 + 0.3 * hash(k + 100)).lerp(BROWN, sunk));
    }
    this.ferns.instanceMatrix.needsUpdate = true; this.ferns.instanceColor!.needsUpdate = true;
  }

  /** The burst ground, its clods, and the barley. */
  private burst(): void {
    if (this.stone.children.length) return;
    const split = new THREE.Mesh(burstGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); split.receiveShadow = true;
    const clod = new THREE.DodecahedronGeometry(1), earth = new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: 1, flatShading: true });
    this.stone.add(split);
    for (let k = 0; k < 14; k++) { const a = k * 2.4 + hash(k + 20), r = 0.95 + hash(k + 21) * 0.8, s = 0.13 + hash(k + 22) * 0.24, q = new THREE.Mesh(clod, earth); q.position.set(Math.cos(a) * r, s * 0.4, Math.sin(a) * r); q.rotation.set(k, k * 2, 0); q.scale.set(s, s * 0.75, s * 1.2); this.stone.add(q); }
    this.stone.add(barley());
    this.stone.traverse((o) => { o.raycast = () => {}; if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
  }

  /** `sunk`: how far the ferns of the land have gone brown and down since the ox came home, 0 to 1. */
  sync(w: World, t: number, eye: THREE.Vector3, ground: Ground, sunk: number): void {
    this.group.visible = true;
    if (this.def !== w.def) { this.def = w.def; this.wilted = -1; }
    const load = markerOf(w.def, 'loading-load'), a = markerOf(w.def, 'loading-0'), b = markerOf(w.def, 'loading-1'), list = markerOf(w.def, 'shifts-0'), spring = markerOf(w.def, 'springwell-at-0'), came = markerOf(w.def, 'stone-came'), turid = markerOf(w.def, 'turid-0');
    const close = (m: { x: number; y: number } | undefined): THREE.Vector3 | null => { if (!m) return null; const g = ground(m.x, m.y).clone(); return Math.hypot(g.x - eye.x, g.z - eye.z) < NEAR ? g : null; };
    const at = close(load), by = close(list), burnt = loadBurnt(w), s = burnt < 0 ? -1 : t - burnt / 60;
    this.load.visible = !!at; this.smoke.visible = !!at && s >= 0 && s < BURNS + SMOKES;
    if (at) {
      this.pile();
      this.load.position.copy(at);
      // (along the road, as its two archers stand)
      if (a && b) this.load.rotation.y = Math.atan2(-(b.y - a.y), b.x - a.x);
      const gone = s < 0 ? 0 : Math.min(1, s / BURNS), hot = s >= 0 && s < BURNS ? Math.min(1, s * 3, (BURNS - s) / 4) : 0;
      for (const { m, c } of this.skins) m.color.copy(c).lerp(CHAR, Math.min(1, gone * 1.7));
      this.sacks.forEach((q, k) => { const [, , y] = SACKS[k]; q.position.y = y - gone * (y - 0.95) * 0.9; q.scale.y = (q.userData.tall as number) * (1 - 0.72 * gone); });
      this.flames.forEach((f, k) => {
        const [x, z, y, high, wide] = FLAMES[k], beat = Math.sin(t * (7 + k) + k * 2.1) * 0.18 + Math.sin(t * 13 + k) * 0.08;
        f.visible = hot > 0; f.position.set(x, y * (1 - 0.5 * gone), z); f.scale.set(wide * hot * (1 - beat * 0.4), high * hot * (1 + beat), wide * hot); f.rotation.set(beat * 0.3, k * 1.3 + t * 0.4, beat * 0.4);
      });
      this.smoke.position.set(at.x, at.y + 1.8, at.z);
    }
    const waits = close(turid);
    this.halter.visible = !!waits;
    if (waits && turid) { this.hangHalter(); this.halter.position.copy(ground(turid.x + HALTER[0], turid.y + HALTER[1])); }
    const pour = close(spring), split = close(came), k = 1 - sunk;
    this.pulls(w, !!pour, t, ground);
    this.source.visible = !!pour; this.stone.visible = !!split;
    if (pour) {
      this.source.position.copy(pour); this.thicket(w, spring!, ground, sunk);
      const beat = 0.85 + 0.15 * Math.sin(t * 2.3) * Math.sin(t * 0.9), m4 = new THREE.Matrix4();
      this.fills.opacity = 0.85 * k * beat; this.pours.uniforms.uT.value = t; this.pours.uniforms.uK.value = 1.1 * k * beat;
      for (let q = 0; q < SPARKS; q++) { const v = (t * (0.13 + 0.09 * hash(q + 30)) + hash(q + 31)) % 1, a = q * 2.4 + t * 0.35, r = 0.3 + 2.4 * v * hash(q + 32), s = k * Math.sin(Math.PI * v); this.sparks.setMatrixAt(q, m4.makeScale(s, s, s).setPosition(Math.cos(a) * r, RING + v * 4.5, Math.sin(a) * r)); }
      this.sparks.instanceMatrix.needsUpdate = true; workAdd('furrow sparks', SPARKS);
      this.glow(this.lightAt.set(pour.x, pour.y + RING + 2, pour.z), LIFE, 24 * k * beat, 15, 1.4);
    }
    if (split) { this.burst(); this.stone.position.copy(split); }
    this.board.visible = !!by;
    if (by) { this.nail(); this.board.position.copy(by); }
  }
}
