/**
 * What hangs in the Life source: a seed of light with its roots in the air, and a whole life running out of it. Two or three vines
 * wind up together, branch and leaf; buds swell and open; butterflies come; petals fall and pods fill with light; the pods split and
 * let their seeds go; leaves turn gold and drop. Where a seed lands something new grows in the bed, and the next plant is already
 * climbing. No two plants have the same leaves, flowers, habit or pace.
 *
 * Choked by the thorns there is only the seed, dim, over what grows in the bed; the first plant climbs as the last of them draw back.
 *
 * Everything painted (life-parts.webp) is an instance of one bent card, every stem and root a ribbon of one mesh, and every light a
 * dot of one more: three draws. Lengths in here are in the plant's own measure, SIZE u to one, y up. The sim reads none of it.
 * why: design/2026-12-25-five-sources-in-motion
 */
import * as THREE from 'three';
import { workAdd } from '@wizard-sim/sim';
import { rng } from '../world/foliage';
import { PITCH } from './camera3d';
import { TAU, clamp, smooth, wander } from './source-kit';

/** u to one of the plant's own measure; how far under its middle the bed lies, and the bed's radius, in that measure. */
export const SIZE = 16.5, BED_LOW = 0.15;
/** How far the thorns must have drawn back before the plant climbs: past where they stand with one knot left. */
const FREED = 0.9;
const BED = 0.083, SEED_Y = -0.066, FL = -BED_LOW;
/** The most cards, stems, twigs and roots there are, the points in each, and the lights. */
const CARDS = 520, STEMS = 6, TWIGS = 20, ROOTS = 9, ALONG = 34, SHORT = 10, DOTS = 520, POLLEN = 260;

/** The painted pieces, by their place on the sheet (four to a row), and half the width of each for its length. */
const FERN = 2, WING = 7, BUD = 8, POD = 9, HUSK = 10, SHROOM = 11, CURL = 12, CLOVER = 13, BEADS = 14, SPROUT = 15, PETALS = [4, 5, 6] as const;
const WIDE = [0.447, 0.66, 0.36, 0.328, 0.488, 0.42, 0.48, 0.662, 0.437, 0.412, 0.661, 0.531, 0.427, 0.604, 0.639, 0.597] as const;
/** What can grow in the bed, and how tall. */
const BEDDING = [[FERN, 0.058], [FERN, 0.058], [SHROOM, 0.03], [CURL, 0.036], [CLOVER, 0.033], [CLOVER, 0.033], [BEADS, 0.03], [SPROUT, 0.026]] as const;
/** The flowers' tints. */
const TINTS: readonly P3[] = [[1.05, 1, 0.95], [1.1, 0.9, 0.62], [1.12, 0.8, 0.78], [0.9, 0.93, 1.12], [1.1, 0.98, 0.74], [1.02, 0.74, 0.92]], PLAIN: P3 = [1, 1, 1], STRAW: P3 = [1, 0.96, 0.9];
const DOT = { light: 0, eye: 1, seed: 2, halo: 3 } as const;

type P3 = [number, number, number];
const rnd = rng(31), some = (a: number, b: number): number => a + rnd() * (b - a), mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)], gauss = (): number => { let u = 0; for (let i = 0; i < 5; i++) u += rnd(); return (u - 2.5) * 1.55; };

/** Vectors that last one frame, handed out from a pool: whatever is kept is copied. */
const POOL: P3[] = Array.from({ length: 6000 }, () => [0, 0, 0]);
let used = 0;
const v3 = (x: number, y: number, z: number): P3 => { const v = POOL[used++ % POOL.length]; v[0] = x; v[1] = y; v[2] = z; return v; };
const add = (a: P3, b: P3, k: number): P3 => v3(a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k);
const norm = (v: P3): P3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return v3(v[0] / l, v[1] / l, v[2] / l); };
const cross = (a: P3, b: P3): P3 => v3(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
/** The way to the camera, and up. */
const EYE: P3 = [0, Math.sin(PITCH), Math.cos(PITCH)], UP: P3 = [0, 1, 0];

/** How a card looks. gold: turned, 0 to 1; lit: light in its veins, over 1 all through; gone: how much of it has worn away, 0 to 1. */
interface Look { tile: number; tint: P3; gold: number; lit: number; gone: number; seed: number }
interface Leaf { at: number; a: number; side: number; long: number; off: number; fold: number; tip: number; seed: number; gone: boolean }
/** A branch and its head: when it starts, buds, opens, sheds its first and last petal, and splits its pod, s of the plant's age. */
interface Branch {
  at: number; from: number; long: number; a: number; rise: number; droop: number; head: boolean; fruits: boolean; big: number;
  buds: number; opens: number; sheds: number; bare: number; splits: number; face: number; wob: number; split: boolean; lost: number; leaves: Leaf[];
}
/** A plant, all of it decided when it is born. `lasts`, `grown` and `turns`: s of its age. */
interface Plant {
  age: number; lasts: number; grown: number; turns: number; next: number; high: number; a0: number; twist: number; rad: number; lean: number; leanBy: number; strands: number; thick: number;
  leaf: number; green: P3; petal: number; petals: number; inner: number; petalLong: number; open: number; tint: P3; tint2: P3; seed: number; low: Leaf[]; branches: Branch[]; tops: P3[]; up: number; dies: number;
}
interface Loose { p: P3; v: P3; long: number; look: Look; a: number; b: number; wa: number; wb: number; age: number; down: number; tilt: number }
interface Mote { p: P3; v: P3; home: [number, number] | null; age: number; life: number; seed: number }
interface Bedded { x: number; z: number; tile: number; age: number; life: number; tall: number; seed: number; flip: number; n: number }
interface Open { p: P3; k: number }
interface Fly { p: P3; v: P3; to: Open | null; goal: P3; wait: number; ph: number; size: number; tint: P3; dir: P3; sit: number }

const leaf = (at: number, a: number, side: number, long: number, off: number): Leaf => ({ at, a, side, long, off, fold: some(0.12, 0.5), tip: some(-0.55, 0.3), seed: some(0, 9), gone: false });

function plant(age: number): Plant {
  const lasts = some(30, 42), a0 = some(0, TAU), n = Math.round(some(6, 9)), grown = lasts * some(0.2, 0.28), tint = pick(TINTS);
  const branches = Array.from({ length: n }, (_, i): Branch => {
    const top = i === n - 1, at = top ? 0.99 : mix(0.3, 0.93, (i + some(0.15, 0.85)) / n), from = grown * at * 0.92 + some(0, 0.3), nl = Math.round(some(3, 5));
    const buds = from + some(2, 3.4), opens = buds + some(1.6, 3.4), sheds = opens + some(4.5, 9.5), bare = sheds + some(1.2, 2.2);
    return {
      at, from, long: some(0.05, 0.098) * (top ? 0.6 : 1.12 - at * 0.42), a: a0 + i * 2.4 + some(-0.35, 0.35), rise: top ? 1.25 : some(0.25, 0.85), droop: some(0.1, 0.7), head: top || rnd() < 0.82, fruits: rnd() < 0.8, big: some(0.8, 1.2),
      buds, opens, sheds, bare, splits: bare + some(3.5, 6.5), face: some(0, TAU), wob: some(0, 99), split: false, lost: 0, leaves: Array.from({ length: nl }, (_, k) => leaf(mix(0.12, 0.66, (k + some(0.2, 0.8)) / nl), 0, k % 2 ? 1 : -1, some(0.022, 0.048), some(0, 5.5))),
    };
  });
  return {
    age, lasts, grown, turns: lasts * some(0.66, 0.72), next: some(0.52, 0.66), high: some(0.215, 0.285), a0, twist: (rnd() < 0.5 ? -1 : 1) * some(4, 8), rad: some(0.01, 0.02), lean: some(0, TAU), leanBy: some(0.01, 0.045), strands: rnd() < 0.5 ? 3 : 2, thick: some(0.0058, 0.0078),
    leaf: rnd() < 0.5 ? 0 : 1, green: [some(0.92, 1.18), some(0.98, 1.2), some(0.75, 1.05)], petal: pick(PETALS), petals: Math.round(some(5, 7)), inner: rnd() < 0.7 ? Math.round(some(3, 5)) : 0, petalLong: some(0.036, 0.05), open: some(0.95, 1.45),
    tint, tint2: [mix(tint[0], 1.1, 0.6), mix(tint[1], 0.95, 0.6), mix(tint[2], 0.7, 0.6)], seed: some(0, 9), branches,
    low: Array.from({ length: 9 }, (_, k) => leaf(mix(0.14, 0.9, (k + rnd()) / 9), a0 + k * 2.1 + some(-0.4, 0.4), 1, some(0.036, 0.058), some(0, 6))), tops: Array.from({ length: SHORT }, (): P3 => [0, 0, 0]), up: 0, dies: 0,
  };
}

const NOISE = `float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); } float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const LIGHT = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide } as const;

/** The cards: aP a foot and a length, aD the way it sets out and how far it bends, aS across and half its width, aE gold, light, seed, and its tile with its fold as the fraction. */
const cardMat = (map: THREE.Texture, uT: { value: number }): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uT, map: { value: map } }, side: THREE.DoubleSide,
  vertexShader: `attribute vec4 aP, aD, aS, aT, aE; varying vec4 q, c; varying vec3 e, nn; varying float near;
    void main() {
      float f = position.y, s = position.x, th = aD.w * f, tile = floor(aE.w), fold = fract(aE.w), b = abs(aD.w) < 1e-3 ? 1e-3 : aD.w; vec3 n = cross(aS.xyz, aD.xyz), T = aD.xyz * cos(th) + n * sin(th), N = cross(T, aS.xyz);
      vec3 p = aP.xyz + aP.w / b * (aD.xyz * sin(b * f) + n * (1.0 - cos(b * f))) + aS.xyz * aS.w * s + N * fold * aS.w * sin(3.14159 * min(1.0, f + 0.15)) * abs(s);
      nn = (modelViewMatrix * vec4(N - aS.xyz * s * fold * 0.8, 0.0)).xyz; q = vec4((mod(tile, 4.0) + 0.5 + s * 0.475) / 4.0, 1.0 - (floor(tile / 4.0) + 0.975 - f * 0.95) / 4.0, f, s);
      c = aT; e = aE.xyz; vec3 w = p - vec3(0.0, ${SEED_Y}, 0.0); near = exp(-dot(w, w) * 190.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `uniform float uT; uniform sampler2D map; varying vec4 q, c; varying vec3 e, nn; varying float near; ${NOISE}
    void main() {
      vec4 a = texture2D(map, q.xy); if (a.a < 0.42) discard;
      vec3 k = a.rgb; float l = dot(k, vec3(0.3, 0.5, 0.2)); k = mix(k, mix(vec3(0.42, 0.17, 0.04), vec3(1.0, 0.72, 0.2), clamp(l * 1.7, 0.0, 1.0)), e.x) * c.rgb;
      vec3 n = normalize(nn); if (n.z < 0.0) n = -n;
      k *= mix(vec3(0.5, 0.55, 0.68), vec3(1.16, 1.1, 0.96), smoothstep(-0.35, 0.85, dot(n, vec3(-0.479, 0.659, 0.579)))); k += k * vec3(0.35, 0.45, 0.1) * pow(1.0 - n.z, 2.0) * 0.6 + k * vec3(1.1, 1.2, 0.45) * near * 0.5;
      k += vec3(0.95, 1.0, 0.5) * smoothstep(0.36, 0.66, l) * pow(0.5 + 0.5 * sin(q.z * 4.0 - uT * 2.1 + e.z * 6.0), 10.0) * e.y * 0.35 + k * max(0.0, e.y - 1.0) * 1.1;   // light runs up its veins
      if (c.a > 0.0) { float m = vn(q.zw * vec2(9.0, 5.0) + e.z * 9.0); if (m < c.a * 1.08 - 0.04) discard; k += vec3(1.0, 0.95, 0.45) * smoothstep(c.a + 0.16, c.a, m) * 1.2; }
      gl_FragColor = vec4(k * k, 1.0);
    }`,
});

/** The stems and roots: ribbons that face the camera. aU: along it, across it, its half width; aL: how woody (under 0: a root), its seed, how far it has worn away. */
const stemMat = (uT: { value: number }): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uT }, ...LIGHT,
  vertexShader: `attribute vec3 aAlong, aU, aL; varying vec2 v; varying vec3 l; void main() { v = aU.xy; l = aL; vec3 s = cross(aAlong, vec3(${EYE.map((x) => x.toFixed(5)).join()})); gl_Position = projectionMatrix * modelViewMatrix * vec4(position + s / max(length(s), 1e-5) * aU.y * aU.z, 1.0); }`,
  fragmentShader: `uniform float uT; varying vec2 v; varying vec3 l; ${NOISE}
    void main() {
      float e = abs(v.y);
      if (l.x < 0.0) { vec3 c = mix(vec3(0.95, 0.93, 0.62), vec3(0.56, 0.84, 0.38), v.x) * (0.75 + 0.5 * pow(0.5 + 0.5 * sin(v.x * 14.0 + uT * 3.0), 5.0)); float a = smoothstep(1.0, 0.5, e) * (1.0 - v.x * 0.75); if (a < 0.1) discard; gl_FragColor = vec4(c * c * a, a * 0.8); return; }
      if (l.z > 0.0 && h1(floor(v.x * 70.0) + floor(v.y * 3.0) * 7.0) < l.z) discard;
      float r = sqrt(max(0.0, 1.0 - e * e)), tw = vn(vec2(v.x * 46.0 + v.y * 1.6, v.y * 2.6 + l.y)), old = clamp(l.x * (1.25 - v.x * 1.3), 0.0, 1.0);
      vec3 c = mix(mix(vec3(0.1, 0.25, 0.09), vec3(0.47, 0.64, 0.24), r * (0.55 + 0.45 * tw)), mix(vec3(0.17, 0.1, 0.07), vec3(0.55, 0.4, 0.24), r * (0.35 + 0.65 * tw)), old) * (0.7 + 0.42 * smoothstep(0.8, -0.8, v.y));
      c += vec3(0.95, 1.0, 0.45) * pow(0.5 + 0.5 * sin(v.x * 17.0 - uT * 2.6 + l.y), 14.0) * r * r * 0.62 + vec3(0.75, 0.85, 0.3) * exp(-v.x * 9.0) * 0.5;
      gl_FragColor = vec4(c * c, 1.0);
    }`,
});

/** The lights, each facing the camera: pollen and seeds, the eyes of the flowers, the seed all of it comes from, and the air round it. */
const dotMat = (uT: { value: number }): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uT }, depthWrite: false, ...LIGHT,
  vertexShader: `attribute vec4 aP, aC; attribute float aK; varying vec2 q; varying vec4 c; varying float kind; void main() { q = position.xy; c = aC; kind = aK; vec4 p = modelViewMatrix * vec4(aP.xyz, 1.0); p.xy += q * aP.w * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform float uT; varying vec2 q; varying vec4 c; varying float kind; ${NOISE}
    void main() {
      float d = length(q); if (d > 1.0) discard;
      if (kind < 0.5) { float g = (1.0 - d) * (1.0 - d); gl_FragColor = vec4(c.rgb * c.rgb * c.a * (g + pow(1.0 - d, 8.0)), c.a * g * 0.35); return; }
      if (kind < 1.5) { vec3 k = mix(vec3(0.72, 0.36, 0.07), vec3(1.0, 0.88, 0.38), clamp(0.5 + 0.5 * q.y - 0.35 * q.x, 0.0, 1.0)); float a = smoothstep(1.0, 0.7, d) * c.a; gl_FragColor = vec4(k * k * a, a); return; }
      if (kind > 2.5) { float a = exp(-d * d * 5.0) * smoothstep(1.0, 0.7, d); gl_FragColor = vec4(c.rgb * a * c.a, 0.0); return; }
      float n = vn(vec2(atan(q.y, q.x) * 2.0, uT * 0.8)) * 0.12, b = smoothstep(0.52 + n, 0.4 + n, d); vec3 k = mix(vec3(1.0, 1.0, 0.86), vec3(0.6, 0.9, 0.36), smoothstep(0.05, 0.5, d));
      gl_FragColor = vec4((k * k * b + vec3(0.56, 0.81, 0.16) * exp(-d * d * 5.0) * 0.7) * c.a * smoothstep(1.0, 0.7, d), b * 0.95 * c.a);
    }`,
});

let sheet: THREE.Texture | undefined;
const parts = (): THREE.Texture => { if (!sheet) { sheet = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}art/life-parts.webp`); sheet.anisotropy = 4; } return sheet; };

/** One mesh of many copies of a small shape, each with its own numbers, written afresh each frame. */
class Many<K extends string> {
  readonly mesh: THREE.Mesh; n = 0;
  readonly of = {} as Record<K, Float32Array>;
  private geo = new THREE.InstancedBufferGeometry();
  constructor(readonly most: number, shape: THREE.BufferGeometry, mat: THREE.Material, sizes: Record<K, number>, order: number) {
    this.geo.index = shape.index; this.geo.setAttribute('position', shape.getAttribute('position')); this.geo.instanceCount = 0;
    for (const k in sizes) { this.of[k] = new Float32Array(most * sizes[k]); this.geo.setAttribute(k, new THREE.InstancedBufferAttribute(this.of[k], sizes[k]).setUsage(THREE.DynamicDrawUsage)); }
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  done(): void {
    this.geo.instanceCount = this.n;
    for (const k in this.of) { const a = this.geo.getAttribute(k) as THREE.InstancedBufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
}

export class LifePlant {
  /** In the effects' scene, its middle where the source hangs. */
  readonly group = new THREE.Group();
  /** How much of it is in flower, 0 to 1. */
  bloom = 0;
  private uT = { value: 0 };
  // (a card is two quads across and six along)
  private cards = new Many(CARDS, new THREE.PlaneGeometry(2, 1, 2, 6).translate(0, 0.5, 0), cardMat(parts(), this.uT), { aP: 4, aD: 4, aS: 4, aT: 4, aE: 4 }, 2);
  private dots = new Many(DOTS, new THREE.PlaneGeometry(2, 2), dotMat(this.uT), { aP: 4, aC: 4, aK: 1 }, 4);
  private stems: THREE.Mesh; private sp: Float32Array; private st: Float32Array; private su: Float32Array; private sl: Float32Array;
  private plants: Plant[] = [];
  private loose: Loose[] = []; private motes: Mote[] = []; private bed: Bedded[] = [];
  private flowers: Open[] = []; private pods: { p: P3; k: number }[] = [];
  private flies: Fly[] = Array.from({ length: 3 }, (_, i) => ({ p: [some(-0.1, 0.1), some(0.05, 0.12), some(-0.1, 0.1)], v: [0, 0, 0], to: null, goal: [0, 0.1, 0], wait: some(1, 4), ph: some(0, 9), size: some(0.034, 0.044), tint: ([[1.2, 0.78, 0.36], [0.62, 0.92, 1.35], [1.25, 0.62, 0.42]] as P3[])[i], dir: [1, 0, 0], sit: 0 }));
  private pollen = Array.from({ length: POLLEN }, () => ({ p: [0, 0, 0] as P3, v: [0, 0, 0] as P3, age: 1, life: 0, w: 0, g: 0, seed: 0 }));
  private roots = Array.from({ length: ROOTS }, (_, i) => ({ a: (i / ROOTS) * TAU + some(0, 0.4), long: some(0.045, 0.085), w: some(0, TAU) }));
  private last = -1; private feed = 0; private stem = 0; private twig = 0; private burst: P3 | null = null; private quick = 1;
  private pts: P3[] = Array.from({ length: ALONG }, () => [0, 0, 0]);

  constructor() {
    const n = STEMS * ALONG + TWIGS * SHORT + ROOTS * SHORT, idx: number[] = [], g = new THREE.BufferGeometry();
    this.sp = new Float32Array(n * 6); this.st = new Float32Array(n * 6); this.su = new Float32Array(n * 6); this.sl = new Float32Array(n * 6);
    for (let r = 0, at = 0; r < STEMS + TWIGS + ROOTS; r++) { const m = r < STEMS ? ALONG : SHORT; for (let i = 0; i < m - 1; i++) { const a = (at + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } at += m; }
    g.setIndex(idx);
    for (const [k, a] of [['position', this.sp], ['aAlong', this.st], ['aU', this.su], ['aL', this.sl]] as const) g.setAttribute(k, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
    this.stems = new THREE.Mesh(g, stemMat(this.uT)); this.stems.frustumCulled = false; this.stems.renderOrder = 1;
    this.group.add(this.stems, this.cards.mesh, this.dots.mesh); this.group.scale.setScalar(SIZE); this.group.visible = false;
    for (let i = 0; i < 9; i++) { const [x, z] = this.spot(); this.sow(x, z, some(3, 12)); }
  }
  hide(): void { this.group.visible = false; this.last = -1; }

  /** `free`: how far the thorns have drawn back from it, 0 to 1; t: s. */
  sync(free: number, t: number): void {
    const back = this.last < 0 || t < this.last || t - this.last > 1, dt = back ? 1 / 60 : Math.min(0.05, t - this.last);
    this.last = t; this.group.visible = true; this.uT.value = t % 3600;
    if (dt <= 0) return;
    if (free < FREED) { if (this.plants.length) { this.plants.length = this.loose.length = this.motes.length = this.feed = 0; for (const p of this.pollen) p.age = p.life; } }
    // (whoever comes upon it free finds it in leaf; whoever frees it sees the first plant climb, faster than any after it)
    else if (!this.plants.length) { this.plants.push(plant(back ? 9 : 0)); this.quick = back ? 1 : 3; }
    used = 0; this.cards.n = this.dots.n = this.stem = this.twig = this.flowers.length = this.pods.length = 0; this.burst = null;
    const first = this.plants[0];
    if (first && this.quick > 1 && first.age > first.grown) this.quick = Math.max(1, this.quick - dt);
    for (const p of this.plants) this.grow(p, t, dt * this.quick);
    this.plants = this.plants.filter((p) => p.age < p.lasts);
    const newest = this.plants[this.plants.length - 1];
    if (free >= FREED && (!newest || (this.plants.length < 2 && newest.age > newest.lasts * newest.next))) this.plants.push(plant(0));
    while (this.stem < STEMS) this.ribbon(this.stem++, 0, 0, 0, 0, null);
    while (this.twig < TWIGS) this.ribbon(STEMS + this.twig++, 0, 0, 0, 0, null);
    this.falls(dt); this.bedding(t, dt);
    if (free >= FREED) for (const f of this.flies) this.fly(f, t, dt);
    this.lights(t, dt, free);
    this.cards.done(); this.dots.done();
    for (const k of ['position', 'aAlong', 'aU', 'aL']) this.stems.geometry.getAttribute(k).needsUpdate = true;
    workAdd('life source cards', this.cards.n);
  }

  private card(p: P3, d: P3, long: number, bend: number, side: P3, half: number, fold: number, o: Look): void {
    if (this.cards.n >= CARDS) return;
    const i = this.cards.n++ * 4, { aP, aD, aS, aT, aE } = this.cards.of;
    aP.set(p, i); aP[i + 3] = long; aD.set(d, i); aD[i + 3] = bend; aS.set(side, i); aS[i + 3] = half; aT.set(o.tint, i); aT[i + 3] = o.gone; aE[i] = o.gold; aE[i + 1] = o.lit; aE[i + 2] = o.seed; aE[i + 3] = o.tile + Math.min(0.99, Math.max(0, fold));
  }
  private dot(x: number, y: number, z: number, w: number, r: number, g: number, b: number, a: number, kind: number = DOT.light): void {
    if (this.dots.n >= DOTS) return;
    const i = this.dots.n++, { aP, aC, aK } = this.dots.of, j = i * 4;
    aP[j] = x; aP[j + 1] = y; aP[j + 2] = z; aP[j + 3] = w; aC[j] = r; aC[j + 1] = g; aC[j + 2] = b; aC[j + 3] = a; aK[i] = kind;
  }
  /** Ribbon r through this.pts; its half width at s along it is thick(s), and none of it shows without that. */
  private ribbon(r: number, wood: number, seed: number, gone: number, n: number, thick: ((s: number) => number) | null): void {
    const at = r < STEMS ? r * ALONG : STEMS * ALONG + (r - STEMS) * SHORT, m = r < STEMS ? ALONG : SHORT;
    if (!thick) { this.su.fill(0, at * 6, (at + m) * 6); this.sp.fill(0, at * 6, (at + m) * 6); return; }
    for (let i = 0; i < n; i++) {
      const p = this.pts[i], a = this.pts[Math.max(0, i - 1)], b = this.pts[Math.min(n - 1, i + 1)], s = i / (n - 1), w = thick(s);
      for (let k = 0; k < 2; k++) {
        const j = ((at + i) * 2 + k) * 3;
        for (let c = 0; c < 3; c++) { this.sp[j + c] = p[c]; this.st[j + c] = b[c] - a[c]; }
        this.su[j] = s; this.su[j + 1] = k * 2 - 1; this.su[j + 2] = w; this.sl[j] = wood; this.sl[j + 1] = seed; this.sl[j + 2] = gone;
      }
    }
  }
  private at(i: number, x: number, y: number, z: number): void { const p = this.pts[i]; p[0] = x; p[1] = y; p[2] = z; }

  /** Something comes off and falls. */
  private drop(p: P3, long: number, look: Look, x: number, y: number, z: number): void {
    if (this.loose.length < 60) this.loose.push({ p: [p[0], p[1], p[2]], v: [x, y, z], long, look: { ...look, tint: [...look.tint] }, a: some(0, TAU), b: some(0, TAU), wa: some(-2.5, 2.5), wb: some(2, 5), age: 0, down: 0, tilt: 0 });
  }

  private leaf(P: Plant, l: Leaf, p: P3, way: P3, born: number, t: number): void {
    const c = P.age, o = smooth(born, born + 2.2, c), off = P.turns + l.off;
    if (l.gone || o <= 0.02) return;
    const turn = smooth(off, off + 2.4, c), sway = 0.16 * wander(80, t * 0.8 + l.seed * 5), sx = Math.sin(l.seed * 7) * sway, sz = Math.cos(l.seed * 7) * sway;
    const d = norm(v3(way[0] + sx, way[1] + l.tip * (1 - turn) - 0.35 * turn + (1 - o) * 1.2, way[2] + sz)), side = norm(cross(d, v3(0.75 * Math.cos(l.seed * 11), EYE[1] + 0.5 + 0.4 * Math.sin(l.seed * 17), EYE[2] + 0.5 * Math.sin(l.seed * 23))));
    const long = l.long * (P.leaf ? 1.35 : 1) * (0.25 + 0.75 * o), deep = clamp(0.86 + p[2] * 5.5, 0.5, 1.14);   // (the far side of the plant is darker)
    const look: Look = { tile: P.leaf, tint: v3(P.green[0] * deep, P.green[1] * deep, P.green[2] * mix(1, deep, 0.7)), gold: turn, lit: 1, seed: l.seed, gone: 0 };
    if (c > off + 3.4) { l.gone = true; if (rnd() < 0.7) this.drop(add(p, d, long * 0.5), long * 0.72, { ...look, lit: 0 }, some(-0.02, 0.02), -0.01, some(-0.02, 0.02)); return; }
    this.card(p, d, long, -0.55 - 0.4 * turn + 0.2 * sway, side, long * WIDE[P.leaf] * (0.55 + 0.45 * o), l.fold + 0.35 * (1 - o) + 0.3 * turn, look);
  }

  private grow(P: Plant, t: number, dt: number): void {
    P.age += dt;
    const c = P.age, up = P.up = clamp(1.03 * smooth(-0.15 * P.grown, P.grown, c)), dies = P.dies = smooth(P.lasts - 3.5, P.lasts, c);
    if (c > P.lasts) return;
    const lx = P.leanBy * Math.cos(P.lean) + 0.012 * wander(50 + P.seed * 3 | 0, t * 0.35), lz = P.leanBy * Math.sin(P.lean) + 0.012 * wander(81 + P.seed * 3 | 0, t * 0.31);
    const axis = (s: number): P3 => v3(lx * s * s + 0.01 * Math.sin(s * 5 + P.seed), SEED_Y + s * P.high, lz * s * s + 0.01 * Math.cos(s * 4.3 + P.seed)), out = (s: number): number => P.rad * (0.35 + 1.1 * Math.sin(Math.PI * Math.min(1, s * 1.05)) ** 0.8) * (1 - 0.55 * s);
    for (let k = 0; k < P.strands && this.stem < STEMS; k++) {
      const long = clamp(up * (1 - k * 0.07));
      for (let i = 0; i < ALONG; i++) {
        const s = (i / (ALONG - 1)) * long, a = P.a0 + (k * TAU) / P.strands + s * P.twist, q = axis(s), r = out(s) + 0.016 * smooth(long - 0.16, long, s) * (1 - smooth(0.85, 1, up));
        this.at(i, q[0] + Math.cos(a) * r, q[1], q[2] + Math.sin(a) * r);
      }
      const fat = P.thick * (k ? 0.72 : 1) * (0.35 + 0.65 * smooth(0, P.grown * 1.3, c)) * smooth(0, 0.15, up);
      this.ribbon(this.stem++, smooth(P.grown * 0.6, P.grown * 2, c) * (k ? 0.75 : 1), P.seed + k * 2, dies, ALONG, (s) => fat * (1 - s * 0.66));
    }
    for (let i = 0; i < SHORT; i++) { const q = axis((i / (SHORT - 1)) * up); P.tops[i][0] = q[0]; P.tops[i][1] = q[1]; P.tops[i][2] = q[2]; }
    for (const l of P.low) if (up >= l.at) { const d = v3(Math.cos(l.a), 0.12, Math.sin(l.a)); this.leaf(P, l, add(axis(l.at), d, out(l.at)), d, P.grown * l.at + 0.5, t); }
    for (const B of P.branches) if (c >= B.from) this.branch(P, B, axis(Math.min(B.at, up)), out(B.at), t);
  }

  private branch(P: Plant, B: Branch, foot: P3, out: number, t: number): void {
    const c = P.age, g = smooth(B.from, B.from + 3, c), sway = 0.1 * wander(90, t * 0.5 + B.wob), ax = Math.cos(B.a + sway), az = Math.sin(B.a + sway), long = B.long * g, heavy = B.head && B.fruits ? 0.5 * smooth(B.bare, B.splits, c) : 0, n = SHORT - 1;
    let x = foot[0] + ax * out * 0.7, y = foot[1], z = foot[2] + az * out * 0.7;
    for (let i = 0; i <= n; i++) {
      this.at(i, x, y, z);
      const f = i / n, el = B.rise + (1 - f) * 0.1 + 0.55 * f * (1 - heavy * 2.4) * (B.droop < 0.4 ? 1 : 0.1) + sway * 0.4, h = (Math.cos(el) * long) / n;
      x += ax * h; y += (Math.sin(el) * long) / n; z += az * h;
    }
    if (this.twig < TWIGS && g > 0.03) { const fat = P.thick * 0.52 * (0.4 + 0.6 * g); this.ribbon(STEMS + this.twig++, 0.35 * smooth(P.grown, P.grown * 2.2, c), B.wob, P.dies, SHORT, (s) => fat * (1 - s * 0.55)); }
    for (const l of B.leaves) {
      const i = Math.floor(l.at * n), tan = norm(add(this.pts[i + 1], this.pts[Math.max(0, i - 1)], -1)), across = norm(cross(tan, UP));
      this.leaf(P, l, this.pts[i], norm(add(tan, across, l.side * 1.1)), B.from + 1.2 + l.at * 1.8, t);
    }
    if (B.head) this.head(P, B, v3(...this.pts[n]), norm(add(this.pts[n], this.pts[n - 1], -1)), t);
  }

  /** A bud, then a flower, then a pod, at the end of a branch that goes along `tan`. */
  private head(P: Plant, B: Branch, end: P3, tan: P3, t: number): void {
    const c = P.age, ax = norm(add(add(tan, EYE, 0.85), UP, 0.25)), s1 = norm(cross(ax, v3(0, 1, 0.3))), s2 = cross(s1, ax), bud = smooth(B.buds, B.buds + 2, c), open = smooth(B.opens, B.opens + 2.6, c), shed = smooth(B.sheds, B.bare, c);
    if (bud > 0.02 && open < 0.55) {
      const l = 0.026 * B.big * bud * (1 + 0.05 * Math.sin(t * 2 + B.wob)) * (1 - 0.5 * open), d = norm(add(tan, UP, 0.5));
      this.card(end, d, l, 0, norm(cross(d, EYE)), l * WIDE[BUD], 0.25, { tile: BUD, tint: v3(mix(1, P.tint[0], 0.5), mix(1, P.tint[1], 0.5), mix(1, P.tint[2], 0.5)), gold: 0, lit: 1.5, gone: Math.min(1, open * 1.6), seed: B.wob });
    }
    if (open > 0.02 && shed < 1) {
      this.petals(P, B, end, ax, s1, s2, open, t, P.petals, 0, P.petalLong * B.big, P.open, P.tint, 0);
      if (P.inner) this.petals(P, B, end, ax, s1, s2, open, t, P.inner, 0.6, P.petalLong * B.big * 0.66, P.open * 0.55, P.tint2, 8);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = 0.0022 * Math.sqrt(i) * B.big, h = 0.01 * B.big * open * (1.1 - i * 0.03), q = add(add(add(end, ax, h), s1, Math.cos(a) * r), s2, Math.sin(a) * r);
        this.dot(q[0], q[1], q[2] + 0.004, 0.0024 * B.big * open * (1 - shed), 1, 1, 1, 1, DOT.eye);
      }
      this.flowers.push({ p: add(end, ax, 0.012), k: open * (1 - shed) });
    }
    if (!B.fruits || c <= B.sheds + 0.6) return;
    const f = smooth(B.sheds + 0.6, B.bare + 2.6, c), late = smooth(P.turns + 3, P.turns + 7, c), d = norm(v3(tan[0] * 0.5 + Math.sin(t * 1.1 + B.wob) * 0.08, -0.9, tan[2] * 0.5));
    if (c <= B.splits) {
      const l = 0.036 * B.big * f, swells = 1 + 0.12 * smooth(B.splits - 1.2, B.splits, c) * Math.sin(t * 13);
      this.card(end, d, l, 0, norm(cross(d, EYE)), l * WIDE[POD] * swells, 0.3, { tile: POD, tint: PLAIN, gold: 0, lit: 1 + 0.9 * smooth(B.bare, B.splits, c) * (0.7 + 0.3 * Math.sin(t * 2.3 + B.wob)), gone: 0, seed: B.wob });
      this.pods.push({ p: add(end, d, l * 0.5), k: f * 0.5 });
      return;
    }
    if (!B.split) {
      B.split = true; this.feed += 26;
      const from = this.burst = add(end, d, 0.02);
      for (let i = Math.round(some(5, 9)); i > 0 && this.motes.length < 40; i--) this.motes.push({ p: [from[0], from[1], from[2]], v: [gauss() * 0.07, some(0.02, 0.12), gauss() * 0.07], home: i < 3 ? this.spot() : null, age: 0, life: some(4, 8), seed: some(0, 9) });
    }
    const l = 0.03 * B.big, dd = norm(add(tan, UP, -0.2));
    if (late < 1) this.card(end, dd, l, 0, norm(cross(dd, EYE)), l * WIDE[HUSK], 0.3, { tile: HUSK, tint: STRAW, gold: 0, lit: 1.5 * (1 - smooth(B.splits, B.splits + 5, c)), gone: late, seed: B.wob });
  }

  /** One ring of a flower's petals, each opening and falling in its own time. `id0`: the ring's first, for what has fallen. */
  private petals(P: Plant, B: Branch, end: P3, ax: P3, s1: P3, s2: P3, open: number, t: number, n: number, off: number, long: number, wide: number, tint: P3, id0: number): void {
    for (let i = 0; i < n; i++) {
      const id = id0 + i, lit: Look = { tile: P.petal, tint, gold: 0, lit: 0.55, gone: 0, seed: id * 0.7 + B.wob };
      if (P.age > B.sheds + (B.bare - B.sheds) * ((id * 0.618 + B.wob) % 1)) {
        if (!(B.lost & (1 << id))) { B.lost |= 1 << id; if (rnd() < 0.6) this.drop(end, long * 0.62, { ...lit, lit: 0 }, gauss() * 0.03, 0.015, gauss() * 0.03); }
        continue;
      }
      const o = smooth(0, 1, open * 1.35 - 0.35 * ((id * 0.37) % 1)), a = B.face + off + (i / n) * TAU + 0.06 * wander(100, t * 0.7 + id), far = wide * o + 0.06 * wander(110, t * 0.9 + id * 3), l = long * (0.35 + 0.65 * o);
      const rad = add(v3(s1[0] * Math.cos(a), s1[1] * Math.cos(a), s1[2] * Math.cos(a)), s2, Math.sin(a)), c = Math.cos(far * 0.45), s = Math.sin(far * 0.45);
      this.card(add(end, rad, 0.002), v3(ax[0] * c + rad[0] * s, ax[1] * c + rad[1] * s, ax[2] * c + rad[2] * s), l, far * 0.85, norm(cross(ax, rad)), l * WIDE[P.petal] * (0.5 + 0.5 * o), 0.34, lit);
    }
  }

  /** What fell rocks from side to side, settles in the bed, and the moss takes it in. */
  private falls(dt: number): void {
    for (const f of this.loose) {
      f.age += dt;
      const low = Math.hypot(f.p[0], f.p[2]) < 0.1 ? FL : FL - 0.1;
      if (f.p[1] > low) {
        const k = 1 - Math.exp(-dt * 3), rock = Math.sin(f.age * f.wb + f.b);
        f.v[0] += (Math.cos(f.a) * rock * 0.075 - f.v[0]) * k; f.v[2] += (Math.sin(f.a) * rock * 0.075 - f.v[2]) * k; f.v[1] += (-0.052 - 0.02 * rock * rock - f.v[1]) * k; f.a += f.wa * dt * 0.4; f.tilt = rock * 0.9;
        for (let j = 0; j < 3; j++) f.p[j] += f.v[j] * dt;
      } else { f.down += dt; f.tilt = mix(f.tilt, 0.1, 1 - Math.exp(-dt * 4)); }
      const d = norm(v3(Math.cos(f.a), Math.sin(f.tilt) * 0.8, Math.sin(f.a))), side = norm(cross(d, v3(Math.sin(f.b) * 0.3, 1, 0.5)));
      f.look.gone = smooth(0.8, 3.2, f.down);
      this.card(add(f.p, d, -f.long / 2), d, f.long, 0.5, side, f.long * WIDE[f.look.tile], 0.35, f.look);
    }
    this.loose = this.loose.filter((f) => f.down <= 3.2);
  }

  /** The emptiest of a few places in the bed. */
  private spot(): [number, number] {
    let best: [number, number] = [0, 0], far = -1;
    for (let i = 0; i < 9; i++) {
      const a = some(0, TAU), r = Math.sqrt(some(0.1, 1)) * BED, x = Math.cos(a) * r, z = Math.sin(a) * r;
      let d = 9;
      for (const o of this.bed) d = Math.min(d, Math.hypot(o.x - x, o.z - z));
      if (d > far) { far = d; best = [x, z]; }
    }
    return best;
  }
  private sow(x: number, z: number, age = 0): void {
    if (this.bed.length > 15) return;
    const [tile, tall] = pick(BEDDING);
    this.bed.push({ x, z, tile, age, life: some(16, 34), tall: tall * some(0.8, 1.25), seed: some(0, 9), flip: rnd() < 0.5 ? -1 : 1, n: tile === FERN ? Math.round(some(3, 5)) : 1 });
  }
  /** The bed: ferns uncurl, mushrooms push up, clover opens, and all of it goes back in time. */
  private bedding(t: number, dt: number): void {
    for (const q of this.bed) {
      q.age += dt;
      const o = smooth(0, 3.2, q.age) * (1 + 0.12 * Math.exp(-((q.age - 3) ** 2) * 2)), old = smooth(q.life - 4, q.life, q.age), limp = smooth(0.02, 0.95, o), fern = q.tile === FERN;
      for (let k = 0; k < q.n; k++) {
        const a = q.seed * 5 + (k / q.n) * TAU, l = q.tall * o * (fern ? 0.8 + 0.2 * Math.sin(k * 5 + q.seed) : 1), sway = 0.07 * wander(120, t * 0.6 + q.seed * 9 + k);
        const d = norm(fern ? v3(Math.cos(a) * 0.75, 0.95 + 0.8 * (1 - limp), Math.sin(a) * 0.75) : v3(sway + 0.05 * q.flip, 0.55 * EYE[2] + 0.5, -0.55 * EYE[1])), side = fern ? norm(cross(d, norm(v3(EYE[0], EYE[1] + 0.4, EYE[2])))) : v3(q.flip * 0.999, 0, 0.04);
        this.card(v3(q.x, FL - 0.002, q.z), d, l, fern ? -1.1 * limp + sway : 0, side, l * WIDE[q.tile] * (fern ? 0.9 : 1), fern ? 0.25 : 0.05, { tile: q.tile, tint: v3(mix(1, 0.8, old), 1, mix(1, 0.7, old)), gold: fern ? old : 0.5 * old, lit: 0.5 + this.bloom * 0.6, gone: smooth(0.3, 1, old), seed: q.seed });
      }
    }
    this.bed = this.bed.filter((q) => q.age <= q.life);
    if (this.bed.length < 6 && rnd() < dt * 0.5) { const [x, z] = this.spot(); this.sow(x, z); }   // (never bare, also while it is choked and no pod drops a seed)
  }

  /** A butterfly wanders, picks an open flower, sits a while with slow wings, and goes on. */
  private fly(b: Fly, t: number, dt: number): void {
    b.wait -= dt;
    if (b.wait < 0) {
      const open = this.flowers.filter((o) => o.k > 0.8);
      b.to = open.length && rnd() < 0.75 ? pick(open) : null; b.goal = [some(-0.14, 0.14), some(-0.02, 0.17), some(-0.1, 0.1)]; b.wait = b.to ? some(5, 9) : some(1.2, 3);
    }
    if (b.to) {
      const was = b.to.p, now = this.flowers.find((o) => o.k > 0.5 && Math.hypot(o.p[0] - was[0], o.p[1] - was[1], o.p[2] - was[2]) < 0.02);
      if (now) b.to = { p: [now.p[0], now.p[1], now.p[2]], k: now.k }; else { b.to = null; b.wait = 0; }
    }
    const T = b.to ? b.to.p : b.goal, d = add(T, b.p, -1), l = Math.hypot(d[0], d[1], d[2]), sits = !!b.to && l < 0.01;
    b.sit = mix(b.sit, sits ? 1 : 0, 1 - Math.exp(-dt * 5));
    const air = 1 - b.sit;
    for (let j = 0; j < 3; j++) {
      const want = (d[j] / (l + 0.03)) * 0.13 + (gauss() * 0.5 + wander(130 + j, t * 1.7 + b.ph * 9) * 0.13) * air * Math.min(1, l * 14) + (j === 1 ? Math.sin(t * 9 + b.ph) * 0.05 * air : 0);
      b.v[j] += (want - b.v[j]) * (1 - Math.exp(-dt * 4)); b.p[j] += b.v[j] * dt * (1 - 0.8 * b.sit);
    }
    if (Math.hypot(b.v[0], b.v[2]) > 0.02 && !sits) { const to = norm(add(b.dir, norm(v3(b.v[0], b.v[1] * 0.3 + 0.05, b.v[2])), dt * 5)); b.dir[0] = to[0]; b.dir[1] = to[1]; b.dir[2] = to[2]; }
    const across = norm(cross(b.dir, v3(0, 1, 0.2))), up = cross(across, b.dir), flap = mix(0.15 + 1.05 * Math.sin(t * 21 + b.ph), 0.85 + 0.45 * Math.sin(t * 1.7 + b.ph), b.sit);
    for (const s of [-1, 1]) { const c = s * Math.cos(flap), w = add(v3(across[0] * c, across[1] * c, across[2] * c), up, Math.sin(flap)); this.card(b.p, norm(w), b.size, 0, v3(-b.dir[0], -b.dir[1], -b.dir[2]), b.size * WIDE[WING] * 0.9, 0, { tile: WING, tint: b.tint, gold: 0, lit: 1.25, gone: 0, seed: b.ph }); }
  }

  /** The seed, its roots, the pods' glow, the seeds that drift off and come down in the bed, and the pollen. */
  private lights(t: number, dt: number, free: number): void {
    let open = 0;
    for (const f of this.flowers) open += f.k;
    const has = this.plants.length ? 0.15 : 0;
    this.bloom = mix(this.bloom, Math.max(has, Math.min(1, open / 5)), 1 - Math.exp(-dt * 1.2));
    const k = 0.45 + 0.55 * free, breath = 0.06 * wander(30, t * 1.4);
    this.dot(0, 0.02, 0, 0.2, 0.38, 0.62, 0.12, 0.2 * k * (0.7 + 0.6 * this.bloom), DOT.halo); this.dot(0, SEED_Y + 0.004, 0, 0.038 * (0.9 + breath + 0.06 * this.bloom) * (0.75 + 0.25 * free), 1, 1, 1, k, DOT.seed);
    this.roots.forEach((r, i) => {
      const sway = Math.sin(t * 0.9 + r.w) * 0.3;
      for (let j = 0; j < SHORT; j++) { const s = j / (SHORT - 1), a = r.a + s * (1.4 + sway), o = 0.008 + 0.03 * Math.sin(s * 2.2); this.at(j, Math.cos(a) * o, SEED_Y - 0.006 - s * r.long * 0.9 + 0.005 * Math.sin(s * 9 - t * 2 + r.w), Math.sin(a) * o); }
      this.ribbon(STEMS + TWIGS + i, -1, r.w, 0, SHORT, (s) => 0.003 * (1 - s * 0.7));
    });
    for (const p of this.pods) this.dot(p.p[0], p.p[1], p.p[2], 0.03, 1, 0.78, 0.3, p.k * (0.55 + 0.15 * Math.sin(t * 2.3 + p.p[0] * 200)));
    this.motes = this.motes.filter((m) => {
      m.age += dt;
      const e = 1 - Math.exp(-dt * 1.8), home = m.home && m.age > 1.6 ? v3(m.home[0], FL, m.home[1]) : null;
      for (let j = 0; j < 3; j++) { const w = wander(140 + j, t * 0.5 + m.seed * 9) * 0.05, v = home ? (home[j] - m.p[j]) * 0.9 + w * 0.4 : w + (j === 1 ? 0.03 : 0); m.v[j] += (v - m.v[j]) * e; m.p[j] += m.v[j] * dt; }
      if (m.home && m.p[1] < FL + 0.012) { this.sow(m.p[0], m.p[2]); return false; }
      this.dot(m.p[0], m.p[1], m.p[2], 0.0105 + 0.003 * Math.sin(t * 5 + m.seed), 1, 0.92, 0.5, m.home ? 1 : 1 - smooth(m.life * 0.6, m.life, m.age));
      return m.home || m.age <= m.life;
    });
    const dying = this.plants.find((p) => p.dies > 0);
    this.feed = Math.min(80, this.feed + dt * ((4 + 5 * free) + 5 * this.flowers.length + (dying ? 110 * (1 - dying.dies) : 0)));
    let made = 0;
    for (const p of this.pollen) {
      if (p.age >= p.life) {
        if (this.feed < 1 || made > 30) continue;
        this.feed--; made++;
        const from = this.burst && rnd() < 0.8 ? this.burst : dying && rnd() < 0.7 ? pick(dying.tops) : this.flowers.length && rnd() < 0.8 ? pick(this.flowers).p : v3(some(-0.02, 0.02), SEED_Y + some(-0.03, 0.03), some(-0.02, 0.02));
        for (let j = 0; j < 3; j++) { p.p[j] = from[j] + some(-0.012, 0.012); p.v[j] = j === 1 ? some(0.01, 0.05) : gauss() * 0.02; }
        p.age = 0; p.life = some(2.2, 5); p.w = rnd() < 0.1 ? some(0.0045, 0.0065) : some(0.0015, 0.0032); p.g = rnd(); p.seed = some(0, 99);
      }
      p.age += dt;
      for (let j = 0; j < 3; j++) { p.v[j] += (wander(150 + j, t * 0.6 + p.seed) * 0.045 + (j === 1 ? 0.032 : 0) - p.v[j]) * dt * 1.5; p.p[j] += p.v[j] * dt; }
      if (p.age < p.life) this.dot(p.p[0], p.p[1], p.p[2], p.w, mix(0.8, 1, p.g), mix(0.96, 0.88, p.g), 0.46, Math.sin(Math.PI * (p.age / p.life) ** 0.6) * (0.65 + 0.35 * Math.sin(t * 4 + p.seed)));
    }
  }
}
