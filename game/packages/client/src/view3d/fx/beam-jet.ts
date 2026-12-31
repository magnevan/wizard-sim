/**
 * The Fire beam as a furnace jet: a white-hot thread under pressure, flames swept back along it by its own speed, bursts
 * racing down it at uneven distances, and a splash of fire where it strikes.
 *
 * - **The thread and its sheath** (one strip, STREAM): crisp bands from white through amber and orange to a deep red rim.
 *   The sheath's outline is cut from noise sheared along the beam, so its teeth lean the way the fire flies.
 * - **The tongues** (one instanced draw, TONGUES): ribbons of flame leaving the jet on every side, not only in the
 *   picture's plane, each bending out and downstream, reddening and burning through as it goes. More and larger where a
 *   burst passes. The same ribbons make the splash at the hit.
 * - **The bursts** (BURST): shared by all of it, so a burst seen in the thread throws flames off the sheath as it passes
 *   and makes the splash flare when it lands.
 * - **The live fire** (`air`, for fluid.ts): only where it strikes, blown on past the body's sides or thrown back by a
 *   wall, and in the air it was swung out of. why: code/2026-12-31-fire-beam-fluid-at-the-hit
 */
import * as THREE from 'three';
import { beamGirth, type BeamFrame } from './beam-core';
import { BeamStrip } from './beam-strip';
import type { Emit, Ground } from './fluid';
import { DEPTH, HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

/** How fast the jet's front travels out (u/s). */
export const FRONT = 34;
/** Seconds the beam's `after` phase runs over (arcane.ts LIFE.linger), and those the jet takes to run out of it. */
const LINGER = 1.6, RUN_OUT = 0.3;

/** u between bursts, on the whole. */
const SP = 3.4;
const pcg = (v: number): number => { const s = (Math.imul(v, 747796405) + 2891336453) >>> 0, w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0; return ((w >>> 22) ^ w) >>> 0; };
/** glsl.ts HASH's rnd, so the air is fed the very bursts the shaders draw. */
const rnd = (seed: number, k: number, salt: number): number => pcg((k ^ pcg((salt + pcg(seed)) >>> 0)) >>> 0) / 4294967296;

/** The bursts at u along the beam: x how strong here (0..1), a sharp front with a long tail; needs HASH. */
const BURST = /* glsl */ `
uniform float uT, uV;
float burstAt(float u, float t) {
  const float SP = ${SP.toFixed(1)};
  float ph = (u - t * uV) / SP, i = floor(ph) + 4096.0, best = 0.0;
  for (int k = 0; k < 2; k++) {
    float c = i + float(k), at = c - 4096.0 + 0.1 + 0.8 * rnd(c, 71.0), back = (at - ph) * SP;
    float s = 0.25 + 0.75 * rnd(c, 72.0), len = 0.9 + 1.5 * rnd(c, 73.0);
    best = max(best, s * smoothstep(0.0, 0.22, back) * (1.0 - smoothstep(0.22, len, back)));
  }
  return best;
}`;

/** Fire's colours by heat: 0 the going-out rim .. 1 white. Bands rather than a blend, so the shapes stay crisp. */
const HEAT = /* glsl */ `
vec3 heatCol(float h) {
  vec3 c = vec3(0.42, 0.018, 0.004);
  c = mix(c, vec3(1.25, 0.17, 0.012), smoothstep(0.10, 0.24, h));
  c = mix(c, vec3(1.9, 0.62, 0.045), smoothstep(0.30, 0.46, h));
  c = mix(c, vec3(2.3, 1.45, 0.28), smoothstep(0.54, 0.70, h));
  return mix(c, vec3(3.2, 2.9, 1.9), smoothstep(0.80, 0.95, h));
}`;

const STREAM = /* glsl */ `
${BURST}
${HEAT}
uniform float uR, uFront, uCut, uK;
vec4 look(float along, float across, float len) {
  float x = abs(across), b = burstAt(along, uT), sd = across < 0.0 ? 40.0 : 0.0;
  float on = smoothstep(uFront + 0.05, uFront - 0.5, along) * smoothstep(uCut - 0.05, uCut + 0.7, along) * smoothstep(-0.12, 0.05, along) * smoothstep(len + 0.12, len - 0.02, along);
  float open = 0.3 + 0.7 * smoothstep(0.0, 1.6, along), R = uR * open * (1.0 + 0.55 * b);
  // the outline: teeth that lean downstream, since what is farther out left the thread farther back
  float s = along - 3.2 * x;
  float n = vnoise3(vec3((s - uT * uV * 0.8) * 1.15, sd, uT * 2.0)) * 0.62 + vnoise3(vec3((s - uT * uV * 0.95) * 2.9, sd + 9.0, uT * 5.0)) * 0.38;
  float edge = R * (0.26 + 1.35 * n * n) * on;
  float d = 1.0 - x / max(edge, 1e-3);
  // streaks drawn out along the flow, inside the flame
  float st = vnoise3(vec3((along - uT * uV) * 0.55, across / uR * 3.4 + sd, uT * 1.5));
  float fine = vnoise3(vec3((along - uT * uV * 1.1) * 1.3 - x * 2.0, across / uR * 7.0 + sd, uT * 3.0));
  float heat = clamp(d, 0.0, 1.0) * 0.66 + (st - 0.5) * 0.6 + (fine - 0.5) * 0.5 + 0.12 * b;
  float aa = fwidth(d) + 0.02, body = smoothstep(0.0, aa, d) * step(1e-3, on);
  // the thread, fattest at a burst's head
  float cw = uR * (0.10 + 0.04 * uK + 0.20 * b) * (0.75 + 0.25 * open) * on;
  float core = smoothstep(1.0, 0.72, x / max(cw, 1e-3)) * step(1e-3, on);
  vec3 c = heatCol(max(heat, 0.02)) * body;
  c = mix(c, vec3(3.6, 3.3, 2.4), core);
  float a = max(body * 0.96, core);
  float glow = exp(-x * x / (R * R * 3.2)) * (1.0 - smoothstep(1.4, 3.1, x / uR)) * on * (1.0 - a);
  return vec4(c + vec3(0.75, 0.16, 0.01) * glow * 0.55, a + glow * 0.22);
}`;

/** Ribbons along the jet and, after them, at the hit; segments along each ribbon. */
const ALONG = 560, SPLASH = 60, SEGS = 9;

const TONGUE_VERT = /* glsl */ `
${HASH}
${BURST}
in float iId;
uniform vec3 uA, uDir, uSide;
uniform float uAge, uEnd, uLen, uHit, uR, uK, uFrontV, uFloor, uPer, uWalled;
out vec2 vSv; out float vAge, vSeed, vHot, vViewZ;
void main() {
  float s = position.x, v = position.y;
  bool splash = iId >= ${ALONG}.0;
  float T = splash ? mix(0.16, 0.30, rnd(iId, 1.0)) : mix(0.24, 0.46, rnd(iId, 1.0));
  float ph = uAge / T + rnd(iId, 2.0), c = floor(ph), a = ph - c, born = (c - rnd(iId, 2.0)) * T;
  float k = iId * 613.0 + c;
  vSv = vec2(s, v); vAge = a; vSeed = rnd(k, 3.0) * 50.0; vViewZ = 0.0; vHot = 0.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (born < 0.0 || born > uEnd) return;
  vec3 up = vec3(0.0, 1.0, 0.0), p0, p1, p2; float w;
  float t0 = uT - (uAge - born);
  if (!splash) {
    if (iId >= uPer * uLen) return;
    float d0 = 0.25 + rnd(k, 4.0) * uLen;
    if (d0 > born * uFrontV) return;
    float b = burstAt(d0, t0), big = (0.45 + 0.35 * rnd(k, 5.0) + 0.95 * b) * smoothstep(0.0, 1.8, d0);
    if (big < 0.1) return;
    float d = d0 + (0.42 * uV) * T * a * (1.0 - 0.3 * a), grow = smoothstep(0.0, 0.45, a);
    if (d > uLen - 0.15) return;
    // out on any side, less often straight down
    float th = mix(-0.75, 3.89, rnd(k, 6.0));
    vec3 out3 = uSide * cos(th) + up * sin(th);
    float L = (0.35 + uR * 3.6) * big * (0.5 + 0.5 * grow), H = (0.12 + uR * 1.25) * big * (0.2 + 0.8 * a);
    vec3 at = uA + uDir * d;
    if (uWalled > 0.5) L = min(L, max(0.15, uLen - d));   // (nothing sticks out on the far side of a wall)
    p0 = at + out3 * uR * 0.24; p1 = at + uDir * L * 0.6 + out3 * (uR * 0.42 + H * 0.1); p2 = at + uDir * L + out3 * (uR * 0.5 + H) + up * uR * 0.8 * a * a;
    w = (0.03 + uR * 0.36) * (0.4 + 0.6 * big) * mix(0.6, 1.0, grow);
    vHot = 0.1 + 0.35 * b;
  } else {
    if (uHit <= 0.0 || iId >= ${ALONG}.0 + 16.0 + 8.0 * uK * 5.0) return;
    float b = burstAt(uLen, t0), big = (0.55 + 0.45 * rnd(k, 5.0) + 0.75 * b) * uHit;
    float th = mix(-0.5, 3.64, rnd(k, 6.0)), ln = uWalled > 0.5 ? mix(-1.1, -0.15, rnd(k, 7.0)) : mix(-0.55, 0.75, rnd(k, 7.0));
    vec3 o = normalize(uSide * cos(th) + up * sin(th) + uDir * ln);
    float L = (0.42 + uR * 1.35) * big * mix(0.55, 1.15, rnd(k, 8.0)) * smoothstep(-0.25, 0.6, a);
    vec3 at = uA + uDir * (uLen - (uWalled > 0.5 ? 0.2 : 0.05));
    p0 = at + o * L * 0.45 * a; p1 = at + o * L * (0.55 + 0.4 * a); p2 = p1 + o * L * 0.35 + uDir * L * (uWalled > 0.5 ? -0.25 : 0.55) + up * L * 0.2;
    w = (0.07 + uR * 0.2) * (0.5 + 0.5 * big) * mix(0.6, 1.2, rnd(k, 9.0));
    vHot = 0.45 + 0.4 * b;
  }
  vec3 p = mix(mix(p0, p1, s), mix(p1, p2, s), s), tan3 = mix(p1 - p0, p2 - p1, s);
  p.y = max(p.y, uFloor + 0.04);
  vec3 side = cross(tan3, cameraPosition - p); float sl = length(side);
  p += (sl > 1e-4 ? side / sl : up) * v * w;
  vec4 mv = viewMatrix * vec4(p, 1.0); vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const TONGUE_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
${DEPTH}
${HEAT}
in vec2 vSv; in float vAge, vSeed, vHot, vViewZ;
out vec4 fxColor;
void main() {
  float s = vSv.x, v = vSv.y, run = s * 2.2 - vAge * 2.6;
  // a knife: fat near its root, drawn out to a point, its sides bitten by noise running up it
  float prof = smoothstep(0.0, 0.2, s) * pow(max(1.0 - s, 0.0), 0.8);
  float bite = vnoise3(vec3(run * 1.6, v * 0.8 + vSeed, vSeed)) * 0.6 + vnoise3(vec3(run * 4.2 - abs(v) * 1.8, sign(v) * 3.0 + vSeed, vSeed + 9.0)) * 0.4 - 0.5;
  float e = prof * (0.8 + 1.5 * bite), mid = 0.9 * (vnoise3(vec3(run, vSeed * 3.0, 1.0)) - 0.5) * s;
  float d = 1.0 - abs(v - mid) / max(e, 1e-3);
  // burning through: holes open in it and spread as it goes out, so it ends as bright-edged rags
  float hole = vnoise3(vec3(run * 1.9, v * 2.1 + vSeed, vSeed + vAge * 1.5)), gone = smoothstep(0.35, 1.0, vAge) * 0.95;
  float left = hole - gone + 0.12;
  float m = min(d, left * 3.0), aa = fwidth(m) + 0.03;
  float cover = smoothstep(0.0, aa, m);
  if (cover <= 0.003) discard;
  float heat = clamp(d, 0.0, 1.0) * 0.75 * (1.0 - 0.45 * s) + vHot * (1.0 - s) * 0.6 - 0.45 * vAge + 0.12;
  float soft = clamp((sceneZ() + vViewZ) / 0.12, 0.0, 1.0);
  fxColor = vec4(heatCol(max(heat, 0.02)), 0.96) * cover * soft;
}`;

/** The most of a swing's speed the fire at the hit is thrown with (u/s). */
const SWING = 14;
/** Swung faster than this (u/s) it leaves fire in the air. */
const TRAIL = 1.5;

/** The jet: its strip and its ribbons, two draws. */
export class FireJet {
  readonly group = new THREE.Group();
  private readonly s = { uT: { value: 0 }, uV: { value: 24 }, uR: { value: 0.3 }, uK: { value: 0 } };
  private readonly line = { ...this.s, uFront: { value: 0 }, uCut: { value: -1 } };
  private readonly t = {
    ...FX_U, ...this.s, uSeed: { value: 0 }, uA: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3() }, uSide: { value: new THREE.Vector3() },
    uAge: { value: 0 }, uEnd: { value: 1e9 }, uLen: { value: 0 }, uHit: { value: 0 }, uFrontV: { value: FRONT }, uFloor: { value: 0 }, uWalled: { value: 0 }, uPer: { value: 12 },
  };
  private readonly strip = new BeamStrip({ look: STREAM, uniforms: this.line, order: 4, soft: 0.12 });
  private readonly tongues: THREE.Mesh;

  constructor(private readonly seed: number) {
    this.strip.u.uSeed.value = seed; this.t.uSeed.value = seed;
    this.strip.mesh.name = 'arcane.fire.stream';
    const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= SEGS; i++) pos.push(i / SEGS, -1, 0, i / SEGS, 1, 0);
    for (let i = 0; i < SEGS; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g.setAttribute('iId', new THREE.InstancedBufferAttribute(Float32Array.from({ length: ALONG + SPLASH }, (_, i) => i), 1));
    g.instanceCount = ALONG + SPLASH;
    this.tongues = new THREE.Mesh(g, premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.t, vertexShader: TONGUE_VERT, fragmentShader: TONGUE_FRAG, side: THREE.DoubleSide })));
    this.tongues.frustumCulled = false; this.tongues.renderOrder = 5; this.tongues.name = 'arcane.fire.tongues';
    this.group.add(this.strip.mesh, this.tongues);
  }

  /** What it feeds the live fluid this frame. */
  air: Ground[] = [];

  update(f: BeamFrame): void {
    const { s, line, t } = this, R = (0.15 + 0.03 * f.n) * beamGirth(f.n), stopped = f.after > 0 ? f.after * LINGER : -1;
    s.uT.value = f.t; s.uV.value = 21 + 1.6 * f.n; s.uR.value = R; s.uK.value = f.n / 5;
    const front = Math.max(0, f.age) * FRONT;
    line.uFront.value = front > f.len ? 1e3 : front;
    line.uCut.value = stopped < 0 ? -1 : (stopped / RUN_OUT) * (f.len + 1);
    this.strip.set(f.a, f.b, R * 3.2, 0.15);
    this.strip.mesh.visible = f.len > 0.01 && stopped < RUN_OUT;
    t.uA.value.copy(f.a); t.uDir.value.subVectors(f.b, f.a).normalize(); t.uSide.value.set(-t.uDir.value.z, 0, t.uDir.value.x);
    t.uAge.value = f.age; t.uEnd.value = stopped < 0 ? 1e9 : f.age - stopped; t.uLen.value = f.len; t.uFloor.value = f.groundY; t.uPer.value = 11 + 1.5 * f.n; t.uWalled.value = f.walled ? 1 : 0;
    t.uHit.value = f.hit && front >= f.len ? 0.78 : 0;
    this.tongues.visible = f.len > 0.3 && stopped < 0.5;
    // how fast its end sweeps sideways: what it throws goes along
    const d = t.uDir.value, was = this.was, turn = f.t > was.t ? Math.atan2(was.x * d.z - was.z * d.x, was.x * d.x + was.z * d.z) / (f.t - was.t) : 0;
    if (f.age < 0.05) this.sweep = 0;
    this.sweep += (Math.max(-SWING, Math.min(SWING, turn * Math.min(f.len, 10))) - this.sweep) * (1 - Math.exp(-17 * Math.max(0, f.t - was.t)));
    this.was = { t: f.t, x: d.x, z: d.z };
    this.air = [];
    if (stopped >= 0 || f.len <= 0.3) return;
    const hit = this.landing(f, front); if (hit) this.air.push(hit);
    // swung, it leaves its fire hanging where it was
    if (front >= f.len && Math.abs(this.sweep) > TRAIL) this.air.push(this.trail(f));
  }

  /** Points along the beam as a box of air standing `mid` u out has them: the box is level there, and leans as the hill does from there on. */
  private along(f: BeamFrame, mid: number): (u: number) => [number, number, number] {
    const d = this.t.uDir.value, y = f.a.y + f.lift(f.a.x + d.x * mid, f.a.z + d.z * mid);
    return (u) => [f.a.x + d.x * u, y, f.a.z + d.z * u];
  }

  /** The bursts between two points along it at time t: how far out each is (u), and how strong (0..1). As BURST has them. */
  private bursts(t: number, from: number, to: number): [number, number][] {
    const out: [number, number][] = [], ran = t * this.s.uV.value;
    for (let c = Math.floor((from - ran) / SP) - 1; c < (to - ran) / SP; c++) {
      const u = (c + 0.1 + 0.8 * rnd(this.seed, c + 4096, 71)) * SP + ran;
      if (u > from && u < to) out.push([u, 0.25 + 0.75 * rnd(this.seed, c + 4096, 72)]);
    }
    return out;
  }

  private readonly struck = new THREE.Vector3();
  private spot: 0 | 1 = 0;
  /** When it was last drawn and which way it pointed, and how fast its end sweeps sideways (u/s, eased). */
  private was = { t: 0, x: 1, z: 0 };
  private sweep = 0;
  /** The air's fire where it strikes: the last stretch blown into the hit, swelling as each burst lands. Null: it strikes nothing. */
  private landing(f: BeamFrame, front: number): Ground | null {
    if (!f.hit || front < f.len) return null;
    if (this.struck.distanceTo(f.b) > 3) this.spot = this.spot ? 0 : 1;
    this.struck.copy(f.b);
    const d = this.t.uDir.value, V = this.s.uV.value, R = this.s.uR.value, back = Math.min(1.8, f.len * 0.5);
    // the box stands ahead of a body, round where its fire flies on, or at the wall
    const ahead = f.walled ? 0 : 1.8, at = this.along(f, f.len + ahead);
    const v = (k: number, up: number, side: number): [number, number, number] => [d.x * k - d.z * side, up, d.z * k + d.x * side];
    const land = Math.max(0, ...this.bursts(f.t, f.len - 2, f.len + 2).map(([u, s]) => s * (1 - Math.min(1, Math.abs(u - f.len) / 1.6))));
    const wag = Math.sin(f.t * 17), sw = this.sweep, r = R * (0.4 + 0.45 * land);
    const off = (u: number, side: number): [number, number, number] => { const p = at(u); return [p[0] - d.z * side, p[1], p[2] + d.x * side]; };
    // round a body it shoots on past both its sides; a wall throws it back and up
    const emits: Emit[] = f.walled ? [
      { a: at(f.len - 0.9), b: at(f.len - 0.5), r: 0.1 + r, hot: 1, v: v(-1, 4 + 3 * land, sw) },
      ...[1, -1].map((k): Emit => ({ torn: true, a: off(f.len - 0.35, k * 0.15), b: off(f.len - 0.8, k * 0.6), r: 0.12 + r * (0.9 + 0.35 * k * wag), hot: 0.95, v: v(-5 - 4 * land, 3.5, k * 7 + sw) })),
    ] : [
      { torn: true, a: at(f.len - back), b: at(f.len - 0.2), r: 0.1 + r, hot: 1, v: v(V * 0.9, 0.4, wag * 1.5 + sw) },
      ...[1, -1].map((k): Emit => ({ torn: true, a: off(f.len - 0.9, k * 0.3), b: off(f.len + 1.1, k * 0.7), r: 0.08 + r * (0.7 + 0.35 * k * wag), hot: 0.95, v: v(V * 0.9, 0.8 + 1.5 * land, k * 3 + sw) })),
    ];
    return { at: null, spot: this.spot, cell: 0.25, life: 0.36, hot: 0.14 + 0.08 * f.n, smoke: 0.4, rise: 0.35, x: f.b.x + d.x * ahead, z: f.b.z + d.z * ahead, emits };
  }

  /** The fire a swing leaves behind: a line of it along the beam, and the two strongest bursts running down it. Its box reaches twice as far as a hit's, in coarser cells. */
  private trail(f: BeamFrame): Ground {
    const d = this.t.uDir.value, V = this.s.uV.value, R = this.s.uR.value, cell = 0.5, reach = Math.min(f.len, 32 * cell * 0.72), mid = 32 * cell * 0.24, at = this.along(f, mid);
    const wag = Math.sin(f.t * 23) * 0.12, v = (k: number, up = 0, side = 0): [number, number, number] => [d.x * k - d.z * side, up, d.z * k + d.x * side];
    const emits: Emit[] = [{ a: at(0.1), b: at(Math.max(0.2, reach)), r: 0.1 + R * 0.6, hot: 0.92, torn: true, v: v(V * 0.7, 0.3, wag * V) }];
    this.bursts(f.t, 0.6, reach).sort((p, q) => q[1] - p[1]).slice(0, 2).forEach(([u, s], i) => emits.push({ a: at(Math.max(0.2, u - 1.1)), b: at(u), r: 0.11 + R * (0.55 + 0.7 * s), hot: 1, torn: true, v: v(V * 0.75, 1.5, (i ? 1 : -1) * 4 * s) }));
    return { at: null, x: f.a.x + d.x * mid, z: f.a.z + d.z * mid, emits, spot: 2, cell, life: 0.34, hot: 0.14 + 0.08 * f.n, smoke: 0.32, rise: 0.5 };
  }

  dispose(): void { this.strip.dispose(); this.tongues.geometry.dispose(); (this.tongues.material as THREE.Material).dispose(); }
}
