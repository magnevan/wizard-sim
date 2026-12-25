/**
 * What hangs in the Water source: a stream with no channel. Fifteen hundred bits of water with weight chase a course that wanders
 * and never repeats, fast downhill and slow uphill; it parts, crosses itself and joins again, and now and then a swell breaks
 * and flings some of it clear. The bits are never seen: before the frame they are melted into one small picture of how near
 * the water's surface is and how much of it there is, and a card facing the camera (which never turns) shows that picture as
 * water that bends the light of what stands behind it.
 *
 * Lengths in here are in the course's own measure, SIZE u to one. The sim reads none of it.
 * why: design/2026-12-25-five-sources-in-motion, code/2026-12-25-water-is-melted-small
 */
import * as THREE from 'three';
import { workAdd } from '@wizard-sim/sim';
import { PITCH } from './camera3d';
import { FX_U } from './fx/stage';
import { rng } from '../world/foliage';

/** u to one of the course's own measure. */
export const SIZE = 12.2;
/** Bits of water, and points along the course. */
const N = 1500, K = 150;
/** The picture: how much of the course's space it covers, and its size in pixels. */
const WIDE = 0.4, HIGH = 0.45, PW = 400, PH = 450;
/** How far out the water may fly before it is turned back: short of the arms. */
const OUT = 0.108;
/** What the picture's red adds to a depth, so that drops low at the back still count as there. */
const BACK = '0.24';
/** How far out from the middle the drops rise that hands call up, and s one takes to join the stream. */
const RISE = 0.095, JOINS = 1.3;
const TAU = Math.PI * 2;

const rnd = rng(7), some = (a: number, b: number): number => a + rnd() * (b - a);
const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
/** About normal, spread 1. */
const gauss = (): number => { let u = 0; for (let i = 0; i < 5; i++) u += rnd(); return (u - 2.5) * 1.55; };
/** Smooth noise along x, -1 to 1, another for each seed. */
const TABLE = Float32Array.from({ length: 4096 }, () => some(-1, 1));
function wander(seed: number, x: number): number {
  const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10), a = (i * 31 + seed * 977) & 4095, b = ((i + 1) * 31 + seed * 977) & 4095;
  return TABLE[a] + (TABLE[b] - TABLE[a]) * u;
}

/** Three crossings of waves whose phases drift apart, so the swirl has no period. */
const WAVES = Array.from({ length: 18 }, (_, i) => ({ at: some(0, TAU), pace: some(0.5, 1.4) * (1 + Math.floor(i / 6) * 0.7) })), PHASE = new Float64Array(18);
const swirl = { x: 0, y: 0, z: 0 };
function swirlAt(x: number, y: number, z: number): void {
  let vx = 0, vy = 0, vz = 0, k = 22, a = 0.5;
  for (let p = 0; p < 18; p += 6) {
    vx += a * (Math.sin(k * z + PHASE[p]) + Math.cos(k * 0.83 * y + PHASE[p + 1]));
    vy += a * (Math.sin(k * x + PHASE[p + 2]) + Math.cos(k * 0.91 * z + PHASE[p + 3]));
    vz += a * (Math.sin(k * 0.87 * y + PHASE[p + 4]) + Math.cos(k * 1.07 * x + PHASE[p + 5]));
    k *= 1.93; a *= 0.55;
  }
  swirl.x = vx; swirl.y = vy; swirl.z = vz;
}

const VIEW = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Each bit as a round lump, drawn out along its way. Red: the nearest surface; green: foam; blue: a grain that travels with it; alpha: how much water there is, summed. */
const lumps = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: `attribute vec3 aLook, aRun; varying vec3 vLook, vRun; varying float vZ;
    void main() {
      vLook = aLook; vec2 k = (modelViewMatrix * vec4(aRun, 0.0)).xy; float sp = length(k), st = 1.0 + min(sp * 8.0, 2.6);
      vRun = vec3(sp > 1e-4 ? k / sp : vec2(1.0, 0.0), st);
      vec4 p = modelMatrix * vec4(position, 1.0); vZ = p.z;
      gl_Position = aLook.x > 0.0 ? projectionMatrix * viewMatrix * p : vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = st * aLook.x * ${((2 * PH) / HIGH).toFixed(1)};
    }`,
  fragmentShader: `varying vec3 vLook, vRun; varying float vZ;
    void main() {
      vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y; q = vec2(dot(q, vRun.xy), dot(q, vec2(-vRun.y, vRun.x)) * vRun.z);
      float r = dot(q, q); if (r > 1.0) discard;
      float w = (1.0 - r) * (1.0 - r);
      gl_FragColor = vec4(${BACK} + vZ + vLook.x * sqrt(1.0 - r) * 0.9, vLook.y * w, vLook.z * w, w);
    }`,
});
/** One way of the melt (uD, a step in uv): the surface keeps its edges, and what is wide apart in depth doesn't run together. */
const melt = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: null }, uD: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, vertexShader: VIEW,
  fragmentShader: `uniform sampler2D uMap; uniform vec2 uD; varying vec2 v;
    void main() {
      vec4 c = texture2D(uMap, v), s = vec4(0.0); float near = c.r, w = 0.0, soft = 0.0;
      if (near < 0.004) for (int i = -4; i <= 4; i++) near = max(near, texture2D(uMap, v + uD * float(i)).r);
      if (near < 0.004) { gl_FragColor = vec4(0.0); return; }
      for (int i = -6; i <= 6; i++) {
        vec4 x = texture2D(uMap, v + uD * float(i)); float f = float(i), g = exp(-f * f * 0.22), z = (x.r - near) * 42.0;
        s.gba += x.gba * g; soft += g;
        if (x.r > 0.004) { float k = exp(-f * f * 0.12 - z * z); s.r += x.r * k; w += k; }
      }
      gl_FragColor = vec4(w > 0.0 ? s.r / w : near, s.gba / soft);
    }`,
});
/** The water itself. Colours are mixed as the screen shows them, so what is behind is read through about the tone map there is, and the result is taken back through it. */
const look = (map: THREE.Texture): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uMap: { value: map }, uT: { value: 0 }, uE: { value: 1 }, uScene: FX_U.uScene, uRes: FX_U.uRes },
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D uMap, uScene; uniform vec2 uRes; uniform float uT, uE; varying vec2 v;
    const vec2 PX = vec2(${(1 / PW).toFixed(6)}, ${(1 / PH).toFixed(6)});
    float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    vec3 shown(vec3 x) { x *= uE; return pow(clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0), vec3(1.0 / 2.2)); }
    vec3 light(vec3 c) { vec3 y = pow(clamp(c, 0.0, 0.985), vec3(2.2)), b = 0.59 * y - 0.03; return (b + sqrt(b * b + 4.0 * (2.51 - 2.43 * y) * 0.14 * y)) / (2.0 * (2.51 - 2.43 * y) * uE); }
    float up(vec2 q) { vec4 s = texture2D(uMap, q); return (s.r > 0.004 ? s.r : ${BACK}) + 0.02 * (1.0 - exp(-s.a * 0.55)) + 0.013 * (s.b - 0.4) * min(s.a, 1.0); }
    void main() {
      vec2 pix = max(vec2(dFdx(v.x), dFdy(v.y)), 1e-6);   // (before any pixel is given up)
      vec4 s = texture2D(uMap, v); float edge = smoothstep(0.3, 0.5, s.a);
      if (edge <= 0.0) discard;
      vec2 e = PX * 1.4;
      float here = up(v), l = up(v - vec2(e.x, 0.0)), r = up(v + vec2(e.x, 0.0)), d = up(v - vec2(0.0, e.y)), u = up(v + vec2(0.0, e.y));
      // (where one strand passes before another, the step between them is no slope)
      vec2 past = vec2(r, u) - here, from = here - vec2(l, d), even = 1.0 - smoothstep(0.003, 0.0075, max(abs(past), abs(from))), rise = 0.5 * (past + from) * mix(0.05, 1.0, even.x * even.y);
      vec3 n = normalize(vec3(-clamp(rise / (e * vec2(${WIDE.toFixed(3)}, ${HIGH.toFixed(3)})), -3.5, 3.5), 1.15));
      float thick = min(s.a * 0.3, 2.6);
      // through it: the place behind, bent, and coloured by the water the light went through
      vec2 bend = -n.xy * (0.02 + 0.03 * min(thick, 1.5)) / vec2(${WIDE.toFixed(3)}, ${HIGH.toFixed(3)}) / pix;
      vec3 through = shown(min(textureLod(uScene, (gl_FragCoord.xy + bend) / uRes, 0.0).rgb, 8.0)) * exp(-thick * vec3(1.15, 0.24, 0.13));
      vec3 inner = mix(vec3(0.0, 0.33, 0.44), vec3(0.22, 0.84, 0.88), n.y * 0.5 + 0.5) * (1.0 - exp(-thick * 1.7));
      vec3 c = mix(through, inner, 0.4) + inner * 0.24;
      // off it: pale sky above, warm stone below, and the sun
      vec3 ray = reflect(vec3(0.0, 0.0, -1.0), n);
      vec3 sky = mix(vec3(0.42, 0.36, 0.28), mix(vec3(0.62, 0.86, 0.95), vec3(1.0, 0.98, 0.92), smoothstep(0.45, 0.95, ray.y)), smoothstep(-0.25, 0.35, ray.y));
      c = mix(c, sky, min(0.04 + 0.96 * pow(1.0 - n.z, 3.4), 0.85));
      float sun = max(0.0, dot(ray, normalize(vec3(-0.42, 0.62, 0.66))));
      c += vec3(1.0, 0.97, 0.88) * (pow(sun, 130.0) * 2.4 + pow(sun, 14.0) * 0.08) + vec3(0.55, 0.9, 1.0) * pow(max(0.0, dot(ray, normalize(vec3(0.6, 0.25, 0.75)))), 36.0) * 0.35;
      // light gathered where the surface folds
      float fold = (l + r + u + d - 4.0 * here) * even.x * even.y;
      c += vec3(0.42, 0.95, 1.0) * clamp(-fold * 90.0, 0.0, 1.0) * 0.36 + vec3(0.75, 1.0, 1.0) * clamp(fold * 100.0, 0.0, 1.0) * 0.22;
      float foam = clamp(s.g / max(min(s.a, 1.0), 0.12), 0.0, 1.0);
      foam *= smoothstep(0.25, 0.75, n2(v * 150.0 + vec2(s.b * 7.0, -uT * 2.0)) * 0.6 + foam * 0.75);
      c = mix(c, vec3(0.93, 1.0, 1.0), foam * 0.85);
      float a = edge * min(0.8 + 0.2 * min(thick, 1.0) + foam * 0.3, 1.0);
      gl_FragColor = vec4(light(c) * a, a);
    }`,
});

const SIGHT = new THREE.Frustum(), PV = new THREE.Matrix4(), BALL = new THREE.Sphere();

export class WaterStream {
  /** In the effects' scene, its middle where the stream hangs. */
  readonly group = new THREE.Group();
  /** How much of the water is flying free, 0 to 1: the light it throws grows restless with it. */
  stir = 0;
  private readonly at = new Float32Array(N * 3);
  private readonly run = new Float32Array(N * 3);
  private readonly looks = new Float32Array(N * 3);
  private readonly go = new Float32Array(N * 3);
  private readonly bits = Array.from({ length: N }, () => ({
    along: rnd(), strand: rnd() < 0.46 ? 0 : rnd() < 0.5 ? 1 : 2, x: gauss() * 0.0056, y: gauss() * 0.0056, z: gauss() * 0.0056,
    pace: some(0.8, 1.2), r: rnd() < 0.8 ? some(0.0052, 0.008) : some(0.0034, 0.005), grain: rnd(), foam: 0, loose: 0,
    /** s since it was called up; under 0 it isn't there. */
    age: -1, falls: false,
  }));
  /** The three strands of the course, and at each of its points how fast the water runs and how thick it is. */
  private readonly strands = [0, 1, 2].map(() => new Float32Array(K * 3));
  private readonly speed = new Float32Array(K);
  private readonly fat = new Float32Array(K);
  private swell = 1.2;
  private last = -1;
  private live = 0;
  /** Was the card in the picture at the last frame: where nobody sees it, it stands still. */
  private seen = true;
  private readonly geo = new THREE.BufferGeometry();
  private readonly lumpMat = lumps();
  private readonly meltMat = melt();
  private readonly targets = [0, 1].map(() => new THREE.WebGLRenderTarget(PW, PH, { type: THREE.HalfFloatType, depthBuffer: false }));
  private readonly lookMat = look(this.targets[0].texture);
  private readonly inner = new THREE.Scene();
  private readonly quad = new THREE.Scene();
  private readonly eye = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, HIGH / 2, -HIGH / 2, -5, 5);
  private readonly card: THREE.Mesh;

  /** `low`: u from the stream's middle down to the ground the drops rise from and fall to. */
  constructor(private readonly low: number) {
    for (const [k, a] of [['position', this.at], ['aLook', this.looks], ['aRun', this.run]] as const) this.geo.setAttribute(k, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
    const drops = new THREE.Points(this.geo, this.lumpMat), turned = new THREE.Group(), sheet = new THREE.PlaneGeometry(2, 2), full = new THREE.Mesh(sheet, this.meltMat);
    drops.frustumCulled = full.frustumCulled = false;
    turned.rotation.x = PITCH; turned.add(drops); this.inner.add(turned); this.quad.add(full);
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(WIDE * SIZE, HIGH * SIZE), this.lookMat);
    this.card.rotation.x = -PITCH; this.card.renderOrder = 3;
    // the melt's two materials, never drawn here: what stands in the effects' scene is compiled behind the loading screen
    const warm = [new THREE.Points(this.geo, this.lumpMat), new THREE.Mesh(sheet, this.meltMat)];
    for (const m of warm) m.visible = false;
    this.group.add(this.card, ...warm);
    this.group.visible = false;
  }

  /** The course at t: it runs round twice, weaving over and under itself, in three strands that part and meet. */
  private lay(t: number): void {
    const w = (i: number, f: number): number => wander(i, t * f);
    const R = 0.09 + 0.007 * w(1, 0.23), inn = 0.29 + 0.13 * w(4, 0.19), tiltX = 0.42 * w(2, 0.19), tiltZ = 0.34 * w(3, 0.17), yaw = t * 0.13 + 1.8 * w(5, 0.1), lift = 0.034 + 0.016 * w(6, 0.22);
    const turn = 2.2 * w(7, 0.12), egg = 0.18 * w(8, 0.2), eggAt = 1.5 * w(9, 0.15), b1 = 0.016 * w(10, 0.31), b2 = 0.016 * w(11, 0.27), c = Math.cos(yaw), s = Math.sin(yaw);
    const parts = [0, 1, 2].map((k) => [2 * w(12 + k, 0.2), 0.3 * w(15 + k, 0.4), 1.4 * w(18 + k, 0.3)]), f1 = 2 * w(21, 0.3), f2 = w(22, 0.5), f3 = w(23, 0.4);
    for (let i = 0; i < K; i++) {
      const a = (i / K) * TAU, th = 2 * a, q = 3 * a + turn, r = R * (1 - inn + inn * Math.cos(q)) * (1 + egg * Math.cos(th * 2 + eggAt)), x = r * Math.cos(th), z = r * Math.sin(th);
      const y = lift * Math.sin(q) + b1 * Math.sin(a + t * 0.4) + b2 * Math.cos(5 * a - t * 0.5) + tiltX * x + tiltZ * z, X = x * c - z * s, Z = x * s + z * c, j = i * 3;
      for (let k = 0; k < 3; k++) {
        const [p0, p1, p2] = parts[k], part = clamp(0.5 + 0.62 * Math.sin(a * (1 + k) + t * (0.31 + k * 0.13) + p0) + p1) ** 1.5 * (k ? 0.03 : 0.008), an = (k * TAU) / 3 + a * 2 + t * (0.5 + k * 0.2) + p2, g = this.strands[k];
        g[j] = X + part * Math.cos(an) * c; g[j + 1] = y + part * Math.sin(an); g[j + 2] = Z + part * Math.cos(an) * s;
      }
    }
    const g = this.strands[0];
    for (let i = 0; i < K; i++) {
      const a = (i / K) * TAU, dy = ((g[((i + 1) % K) * 3 + 1] - g[i * 3 + 1]) * K) / TAU, v = clamp(0.27 - dy * 1.5, 0.15, 0.46);
      this.speed[i] = v;
      this.fat[i] = clamp(0.78 + 0.55 * Math.sin(a * 3 - t * 1.9 + f1) * f2 + 0.5 * Math.sin(a * 5 - t * 2.7) * f3, 0.28, 1.7) * clamp(0.27 / v, 0.7, 1.45);
    }
  }

  /** A swell breaks somewhere, and what it throws comes back by itself. */
  private breaks(): void {
    this.swell = rnd() < 0.35 ? some(0.12, 0.4) : some(0.4, 1.6);
    const s0 = rnd(), wide = rnd() < 0.5 ? some(0.004, 0.012) : some(0.012, 0.04), force = some(0.14, 0.36), g = this.strands[Math.floor(rnd() * 3)], i = Math.floor(s0 * K) * 3;
    const l = Math.hypot(g[i], g[i + 2]) || 1, dx = (g[i] / l) * some(0.2, 0.9), dy = some(0.45, 1.1), dz = (g[i + 2] / l) * some(0.2, 0.9);
    this.bits.forEach((b, n) => {
      let e = Math.abs(b.along - s0); e = Math.min(e, 1 - e);
      if (e > wide || b.age < JOINS || rnd() < 0.3) return;
      const k = force * (1 - (e / wide) * 0.6) * some(0.45, 1.15), j = n * 3;
      this.go[j] += (dx + gauss() * 0.16) * k; this.go[j + 1] += (dy + gauss() * 0.16) * k; this.go[j + 2] += (dz + gauss() * 0.16) * k;
      b.loose = some(0.25, 0.95); b.foam = Math.min(1, b.foam + some(0.25, 0.9));
    });
  }

  /** `much`: how much of the water hangs there, 0 to 1; more rises from the ground, and what is no longer held falls back to it. t: s. */
  sync(much: number, t: number): void {
    if (much <= 0 && !this.live) { this.group.visible = false; this.last = -1; return; }
    this.group.visible = true;
    if (!this.seen && this.last >= 0) { this.last = t; return; }
    const first = this.last < 0;
    // (found whole, as after a jump past its mending, it has been running all along)
    if (first && much >= 1) { for (const b of this.bits) b.age = JOINS; this.lay(t); this.move(1e-4, t, much, true); for (let i = 6; i > 0; i--) this.move(1 / 20, t - i / 20, much, false); }
    const dt = first ? 1 / 60 : clamp(t - this.last, 0, 0.05);
    this.last = t;
    if (dt > 0) this.move(dt, t, much, false);
    this.lookMat.uniforms.uT.value = t % 200;
    for (const k of ['position', 'aLook', 'aRun']) this.geo.getAttribute(k).needsUpdate = true;
  }

  private move(dt: number, t: number, much: number, set: boolean): void {
    const { at, go, run, looks, strands, speed, fat } = this, floor = -this.low / SIZE;
    for (let i = 0; i < 18; i++) PHASE[i] = WAVES[i].at + t * WAVES[i].pace;
    this.lay(t);
    if ((this.swell -= dt) < 0) this.breaks();
    let live = 0, free = 0;
    for (let n = 0; n < N; n++) {
      const b = this.bits[n], j = n * 3, held = n < much * N;
      if (b.age < 0) {
        looks[j] = 0;
        if (!held) continue;
        const a = some(0, TAU), r = RISE * some(0.35, 1);
        at[j] = Math.cos(a) * r; at[j + 1] = floor; at[j + 2] = Math.sin(a) * r;
        go[j] = -Math.sin(a) * 0.12; go[j + 1] = some(0.12, 0.3); go[j + 2] = Math.cos(a) * 0.12;
        b.age = 0; b.falls = false; b.loose = 0;
      }
      live++;
      b.age += dt;
      if (!held && !b.falls) { b.falls = true; b.foam = Math.max(b.foam, 0.3); }
      const f = b.along * K, i = Math.floor(f) % K, m = (i + 1) % K, k = f - Math.floor(f), g = strands[b.strand], w = fat[i];
      b.along = (b.along + (speed[i] * b.pace * dt) / 0.95) % 1;
      const X = g[i * 3] + (g[m * 3] - g[i * 3]) * k + b.x * w, Y = g[i * 3 + 1] + (g[m * 3 + 1] - g[i * 3 + 1]) * k + b.y * w, Z = g[i * 3 + 2] + (g[m * 3 + 2] - g[i * 3 + 2]) * k + b.z * w;
      if (set) { at[j] = X; at[j + 1] = Y; at[j + 2] = Z; go[j] = go[j + 1] = go[j + 2] = 0; }
      const loose = b.loose > 0, young = Math.min(1, b.age / JOINS);
      if (loose) { b.loose -= dt; free++; }
      const pull = b.falls ? 0 : loose ? 7 : 5 + 57 * young ** 3, damp = b.falls ? 0.6 : loose ? 1.1 : 2.2 + 7.3 * young ** 3, stray = loose || b.falls ? 0.1 : 0.07 + 0.25 * (1 - young);
      swirlAt(at[j], at[j + 1], at[j + 2]);
      go[j] += ((X - at[j]) * pull - go[j] * damp + swirl.x * stray) * dt;
      go[j + 1] += ((Y - at[j + 1]) * pull - go[j + 1] * damp + swirl.y * stray - (b.falls ? 1.6 : loose ? 0.95 : 0)) * dt;
      go[j + 2] += ((Z - at[j + 2]) * pull - go[j + 2] * damp + swirl.z * stray) * dt;
      // the arms are never touched: what flies too far is turned back
      const far = Math.hypot(at[j], at[j + 2]);
      if (far > OUT && young >= 1) { const q = ((far - OUT) * 60 * dt) / far; go[j] -= at[j] * q; go[j + 2] -= at[j + 2] * q; }
      for (let e = 0; e < 3; e++) { at[j + e] += go[j + e] * dt; run[j + e] = go[j + e] * (loose ? 0.12 : 1); }
      b.foam *= Math.exp(-dt * (loose ? 0.5 : 1.5));
      if (b.falls && at[j + 1] < floor) { b.age = -1; looks[j] = 0; continue; }
      looks[j] = b.r * (loose ? 0.86 : 1) * (0.35 + 0.65 * Math.min(1, b.age * 1.5));
      looks[j + 1] = b.foam + 0.1 * clamp((speed[i] - 0.36) / 0.1); looks[j + 2] = b.grain;
    }
    this.live = live;
    workAdd('water bits', live);
    this.stir += (clamp(free / (0.057 * N)) - this.stir) * (1 - Math.exp(-dt * 3));
  }

  /** Melt the bits into the card's picture: once a frame, before the world is drawn. */
  melt(renderer: THREE.WebGLRenderer, eye: THREE.Camera): void {
    if (!this.group.visible || !this.group.parent) return;
    this.seen = SIGHT.setFromProjectionMatrix(PV.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)).intersectsSphere(BALL.set(this.group.position, 0.3 * SIZE));
    if (!this.seen) return;
    this.lookMat.uniforms.uE.value = renderer.toneMappingExposure;
    const keep = renderer.getRenderTarget(), colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), auto = renderer.autoClear, [a, b] = this.targets, { uMap, uD } = this.meltMat.uniforms;
    renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(a); renderer.render(this.inner, this.eye);
    for (const wide of [0.9, 1.25]) {
      uMap.value = a.texture; uD.value.set(wide / PW, 0); renderer.setRenderTarget(b); renderer.render(this.quad, this.eye);
      uMap.value = b.texture; uD.value.set(0, wide / PH); renderer.setRenderTarget(a); renderer.render(this.quad, this.eye);
    }
    renderer.setRenderTarget(keep); renderer.setClearColor(colour, alpha); renderer.autoClear = auto;
  }
}
