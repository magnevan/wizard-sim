/**
 * The Shard stream carrying Water (stream-extra.ts; concept stream-extras-1.jpg, panel 4): the shards stay Ice's, and a
 * shard that strikes a body shoves it back (the push mod), so there the water lands as one heavy wet slap and is thrown on
 * past the body along the shard's heading. Water, never gas: no mist, no veil, no floating dots.
 *
 * - **The slap** (a body struck, at most one per body each `beat` s): a crown of water tongues (cyan streaks with white
 *   heads) bursting up and out round the struck side, uneven in angle and speed, gone in 0.08-0.15 s (`spikes`,
 *   `crown`). A flat crescent sheet under it (`sheet`, `life`) is off by default.
 * - **The drops**: four plus one per rune, one or two big, the rest small (lit: a blue-teal body, a darker edge, a white
 *   glint), thrown fast past the body in a narrow cone, falling steeply, gone where they meet the floor (no sliding, no
 *   swirl, no resting).
 * - **A ground landing**: two tiny drops at most (`ground`; 0 none). Nothing in flight.
 *
 * Everything is a pure function of the records (in uniforms) and the clock. Knobs: 3d.stream.water.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import { ParticleBatch, premulMaterial } from './particles';
import { FX_U } from './stage';
import { knobUniforms } from './knobs3d';
import type { StreamExtra, StreamLand, StreamShard, StreamZap } from './stream-extra';

/** Slaps drawn at once (one per body per beat), and ground landings. */
const N_HIT = 8, N_GND = 12;
/** Particles per record: a slap's spikes + drops, a ground landing's drops. */
const P_SPIKE = 12, P_DROP = 10, P_HIT = P_SPIKE + P_DROP, P_GND = 3;
const CAP = N_HIT * P_HIT + N_GND * P_GND;
/** The span of the sheet's fall in its life, s (about its default life). */
const SHEET_T = 0.12;

const K = knobUniforms('3d.stream.water', {
  uKSpikes: [1, { min: 0, max: 1, help: 'the crown: tongues of water bursting off the struck side (the share of 12; 0 none)' }],
  uKCrown: [1, { min: 0.3, max: 2, help: 'the size of the crown\'s tongues' }],
  uKSheet: [0, { min: 0, max: 2, help: 'a flat crescent sheet under the crown (size; 0 none: it read as a paper fan)' }],
  uKLife: [0.12, { min: 0.04, max: 1, step: 0.01, help: 'how long the sheet lasts, s' }],
  uKBeat: [0.35, { min: 0.05, max: 1, step: 0.01, help: 'seconds between slaps on one body at most (the stream hits many times a second)' }],
  uKDrops: [1, { min: 0, max: 2, help: 'how many big drops a slap throws on past the body (1: four plus one per Water rune)' }],
  uKDropSize: [1.3, { min: 0.3, max: 2, help: 'the size of the thrown drops' }],
  uKThrow: [1, { min: 0.3, max: 2, help: 'how far the drops fly on past the body (their speed along the shard\'s heading)' }],
  uKGround: [0.7, { min: 0, max: 1, help: 'the tiny drops where a shard lands on the ground (0.7: two, 0: none)' }],
});

const MOTION = /* glsl */ `
uniform float uTime;
uniform vec4 uHit[${N_HIT}];    // x, h, z, t0 (t0 < 0: empty)
uniform vec4 uHitD[${N_HIT}];   // dx, dz, runes, floor height
uniform vec4 uGnd[${N_GND}];    // x, floor, z, t0
uniform vec4 uGndD[${N_GND}];   // dx, dz, runes, 0
${K.glsl}
const float GRAV = 9.8;
Particle emitParticle(float slot, float back) {
  Particle o = P0();
  float t = uTime - back;
  if (slot < ${N_HIT * P_HIT}.0) {
    int j = int(floor(slot / ${P_HIT}.0)); float k = mod(slot, ${P_HIT}.0);
    vec4 H = uHit[j], D = uHitD[j];
    float a = t - H.w;
    if (H.w < 0.0 || a < 0.0) return o;
    vec2 d = vec2(D.x, D.y), nn = vec2(-d.y, d.x);
    float r = 0.3, n = D.z, seed = H.x * 13.1 + H.z * 7.7 + H.w * 3.3, g = D.w, hy = clamp(H.y, g + 0.35, g + 0.8);
    if (k < ${P_SPIKE}.0) {
      // the crown: thick tongues of water bursting off the struck side, fanned round it from the contact out to the
      // flanks, up and out, gone in 0.1-0.15 s (each a streak with a bright head)
      float T = 0.08 + 0.07 * rnd(k + seed, 1.0);
      if (a >= T || k >= ${P_SPIKE}.0 * min(uKSpikes, 1.0)) return o;
      // uneven: random angles (bunched more to the flanks than straight back), random speeds, so no even fan of petals
      float sgn = rnd(k + seed, 8.0) < 0.5 ? -1.0 : 1.0;
      float q = a / T, fan = sgn * pow(rnd(k + seed, 2.0), 0.6) * 1.9;
      vec2 out2 = -d * cos(fan) + nn * sin(fan);   // round the struck side: straight back at 0, the flanks at the ends
      vec2 c = vec2(H.x, H.z) + d * r + out2 * r;
      float sp = (2.0 + 4.5 * rnd(k + seed, 3.0)) * (0.9 + 0.08 * n), up = 1.0 + 3.0 * rnd(k + seed, 6.0);
      vec2 dir = normalize(out2 + d * 0.35);
      o.pos = vec3(c.x, hy - 0.1, c.y) + vec3(dir.x * sp, up, dir.y * sp) * a - vec3(0.0, 0.5 * GRAV * a * a, 0.0);
      if (o.pos.y < g + 0.02) return o;
      o.alive = true;
      o.size = (0.06 + 0.04 * rnd(k + seed, 7.0)) * (1.0 - 0.4 * q) * uKCrown;
      o.stretch = 0.07;
      o.col = vec4(1.0, q, 0.0, 1.0 - q * q * q);
      return o;
    }
    // the big drops: from the far side of the body, thrown forward in a narrow cone, falling, gone at the floor
    float m = k - ${P_SPIKE}.0;
    if (m >= min((4.0 + min(n, 4.0)) * uKDrops, ${P_DROP}.0)) return o;
    // tossed up and on (about 30-50 degrees up), a steep fall: they land a body or two past the shoved body by ~0.35 s
    // fast: a body-width or two past the body within 0.1 s, then a steep fall
    float ang = (rnd(m + seed, 10.0) * 2.0 - 1.0) * 0.3, sp = (7.0 + 2.5 * rnd(m + seed, 11.0)) * (0.9 + 0.1 * min(n, 4.0)) * uKThrow;
    vec2 dir = d * cos(ang) + nn * sin(ang);
    float b = a - 0.01 * m;
    if (b < 0.0) return o;
    // born at the far side of the body, its exit (the record is where the shard was, short of it)
    vec2 c = vec2(H.x, H.z) + d * (2.0 * r + 0.15) + nn * (rnd(m + seed, 13.0) - 0.5) * 0.3;
    float h0 = hy + 0.1 + (rnd(m + seed, 14.0) - 0.5) * 0.2, up = 1.5 + 1.0 * rnd(m + seed, 15.0);
    o.pos = vec3(c.x, h0, c.y) + vec3(dir.x * sp * b, up * b - 0.5 * 20.0 * b * b, dir.y * sp * b);
    if (o.pos.y < g + 0.03 || b > 0.5) return o;
    o.alive = true;
    // one or two big, the rest small; stretched along their flight into teardrops
    float big = m < 1.5 ? 1.0 : 0.0;
    o.size = mix(0.06 + 0.03 * rnd(m + seed, 16.0), 0.17 + 0.04 * rnd(m + seed, 17.0), big) * (0.9 + 0.05 * n) * uKDropSize;
    o.stretch = 0.04;
    o.col = vec4(0.0, 0.0, 0.0, min(1.0, b / 0.02));
    return o;
  }
  slot -= ${N_HIT * P_HIT}.0;
  int j = int(floor(slot / ${P_GND}.0)); float k = mod(slot, ${P_GND}.0);
  vec4 G = uGnd[j], D = uGndD[j];
  float a = t - G.w;
  if (G.w < 0.0 || a < 0.0 || k >= floor(3.0 * uKGround)) return o;
  float seed = G.x * 11.3 + G.z * 5.9 + G.w * 2.1;
  vec2 d = vec2(D.x, D.y), nn = vec2(-d.y, d.x);
  float ang = (rnd(k + seed, 20.0) * 2.0 - 1.0) * 0.6, sp = 0.8 + 1.0 * rnd(k + seed, 21.0);
  vec2 dir = d * cos(ang) + nn * sin(ang);
  float up = 1.0 + 0.8 * rnd(k + seed, 22.0);
  o.pos = vec3(G.x, G.y + 0.04, G.z) + vec3(dir.x * sp * a, up * a - 0.5 * GRAV * a * a, dir.y * sp * a);
  if (o.pos.y < G.y + 0.02 || a > 0.5) return o;
  o.alive = true;
  o.size = 0.05 + 0.02 * rnd(k + seed, 23.0);
  o.stretch = 0.02;
  o.col = vec4(0.0, 0.0, 0.0, 1.0);
  return o;
}`;

/**
 * A drop: water lit from above-left (a blue-teal body, lighter on the lit side, a darker edge so one drop reads on the
 * pale paving, a bright rim, a white glint, light refracted to the far side); the crown's tongues are col.x = 1.
 */
const LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (col.x > 0.5) {
    // a tongue of water: cyan, a darker teal edge, its head (uv.y > 0, the way it flies) white
    float r = length(uv), m = 1.0 - smoothstep(0.75, 0.95, r);
    float head = smoothstep(-0.1, 0.7, uv.y) * exp(-uv.x * uv.x * 3.0);
    vec3 c = mix(vec3(0.12, 0.45, 0.7), vec3(0.02, 0.15, 0.27), smoothstep(0.45, 0.9, r));
    c = mix(c, vec3(1.6, 1.8, 1.9), head);
    float a = m * col.w * 0.95;
    return vec4(c * a, a);
  }
  uv /= 0.45;
  float r = length(uv);
  if (r > 1.1) return vec4(0.0);
  float aa = max(fwidth(r), 0.002), mask = 1.0 - smoothstep(1.0 - aa, 1.0, r);
  // clear water (linear colours; the stage tone-maps): a see-through blue-tinted middle, a dark teal edge so it reads on
  // the pale paving, a bright lit rim up-left, the light refracted through to the lower right, a white glint
  float edge = smoothstep(0.62, 0.95, r);
  vec2 dl = normalize(vec2(-0.55, 0.65));
  float rimLit = smoothstep(0.7, 0.95, r) * max(0.0, dot(uv / max(r, 1e-3), dl));
  vec2 cq = uv - vec2(0.28, -0.4);
  float caustic = exp(-dot(cq, cq) * 10.0);
  vec2 gq = uv - vec2(-0.3, 0.34);
  float glint = exp(-dot(gq, gq) * 45.0);
  float top = clamp(0.5 + 0.6 * dot(uv, dl), 0.0, 1.0);
  vec3 c = mix(vec3(0.015, 0.11, 0.2), vec3(0.12, 0.45, 0.62), top);
  c = mix(c, vec3(0.005, 0.06, 0.11), edge * 0.6);
  c = mix(c, vec3(0.6, 1.0, 1.1), rimLit * 0.7);
  c += vec3(0.25, 0.7, 0.8) * caustic * 0.6 + vec3(2.0, 2.1, 2.15) * glint;
  float a0 = mix(0.82, 0.97, max(edge, glint));
  float alpha = mask * col.w * a0;
  return vec4(c * alpha, alpha);
}`;

/** The sheet: a crescent of clear water round the struck side; x = across the arc (-1..1), y = out from the body (0..1). */
const SHEET_VERT = /* glsl */ `
uniform vec4 uC;   // body x, height, z, q (0..1 through the sheet's life)
uniform vec4 uD;   // dx, dz, size, seed
out vec2 vUv;
float h1(float x) { return fract(sin(x * 127.1 + uD.w * 31.7) * 43758.5453); }
void main() {
  float q = uC.w, S = uD.z, phi = position.x, v = position.y;
  // a crown rising up the struck side and flaring out: it bursts to full size in the first third of its life
  float grow = 0.35 + 0.65 * smoothstep(0.0, 0.33, q);
  float back = atan(-uD.y, -uD.x), ang = back + phi * 1.7;
  float rIn = 0.3, rad = rIn + v * (0.2 + 0.35 * q) * S * grow;
  float y = uC.y - 0.15 + v * (0.4 + 0.3 * q) * S * grow - v * 0.5 * 9.8 * pow(q * ${SHEET_T.toFixed(3)}, 2.0);
  vec3 wp = vec3(uC.x + cos(ang) * rad, y, uC.z + sin(ang) * rad);
  vUv = vec2(phi, v);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const SHEET_FRAG = /* glsl */ `
uniform vec4 uC;
uniform vec4 uD;
float h1(float x) { return fract(sin(x * 127.1 + uD.w * 31.7) * 43758.5453); }
in vec2 vUv;
out vec4 fxColor;
void main() {
  float q = uC.w, phi = vUv.x, v = vUv.y;
  float ends = 1.0 - smoothstep(0.5, 1.0, abs(phi));
  // a sheet near the body tearing into uneven tongues further out: cells of irregular width, each tongue its own length,
  // tapering to a point; the edges and tips catch the light
  float cell = (phi * 0.5 + 0.5) * 7.0 + 0.45 * sin(phi * 4.0 + uD.w * 9.0), f = floor(cell), u = fract(cell) * 2.0 - 1.0;
  float len = 0.5 + 0.5 * h1(f);
  float vt = v / len;
  float w = mix(1.3, 0.0, smoothstep(0.3, 1.0, vt)) * (0.7 + 0.5 * h1(f + 7.0));
  float sd = w - abs(u - 0.3 * (h1(f + 3.0) - 0.5) * vt);
  float aa = fwidth(u) * 1.5;
  float mask = smoothstep(0.0, aa, sd) * smoothstep(0.0, 0.15, v) * step(vt, 1.0);
  float edge = 1.0 - smoothstep(0.0, 0.3, sd);
  float tip = smoothstep(0.65, 0.95, vt);
  float fade = 1.0 - q * q;
  float lit = clamp(max(edge, tip), 0.0, 1.0);
  float a = mask * ends * fade * mix(0.55, 1.0, lit);
  // linear colours: clear, faintly blue water; its rim white-cyan
  vec3 c = mix(vec3(0.22, 0.6, 0.85), vec3(1.6, 1.85, 1.95), lit);
  fxColor = vec4(c * a, a);
}`;

const ARC_SEG = 36, OUT_SEG = 8;
function sheetGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= ARC_SEG; i++) for (let j = 0; j <= OUT_SEG; j++) pos.push((i / ARC_SEG) * 2 - 1, j / OUT_SEG, 0);
  for (let i = 0; i < ARC_SEG; i++) for (let j = 0; j < OUT_SEG; j++) {
    const a = i * (OUT_SEG + 1) + j, b = a + OUT_SEG + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}

interface Sheet { mesh: THREE.Mesh; u: { uC: { value: THREE.Vector4 }; uD: { value: THREE.Vector4 } } }

export class StreamWater implements StreamExtra {
  readonly group = new THREE.Group();
  readonly linger = 0.7;
  private batch: ParticleBatch;
  private U = {
    uTime: { value: 0 },
    uHit: { value: Array.from({ length: N_HIT }, () => new THREE.Vector4(0, 0, 0, -1)) },
    uHitD: { value: Array.from({ length: N_HIT }, () => new THREE.Vector4()) },
    uGnd: { value: Array.from({ length: N_GND }, () => new THREE.Vector4(0, 0, 0, -1)) },
    uGndD: { value: Array.from({ length: N_GND }, () => new THREE.Vector4()) },
  };
  private sheetGeo = sheetGeometry();
  private sheets: Sheet[] = [];

  constructor(readonly heightAt: HeightAt) {
    this.group.name = 'stream.water';
    this.batch = new ParticleBatch({ motion: MOTION, look: LOOK, cap: CAP, uniforms: { ...this.U, ...K.u }, order: 5, soft: 0.06 });
    this.batch.mesh.name = 'stream.water.drops';   // ?fxoff= (view3d/fx-off.ts)
    this.group.add(this.batch.mesh);
  }

  private sheet(i: number): Sheet {
    while (this.sheets.length <= i) {
      const u = { uC: { value: new THREE.Vector4() }, uD: { value: new THREE.Vector4() } };
      const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...u }, vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, side: THREE.DoubleSide }));
      const mesh = new THREE.Mesh(this.sheetGeo, m);
      mesh.name = 'stream.water.sheet'; mesh.renderOrder = 5; mesh.frustumCulled = false;
      this.sheets.push({ mesh, u }); this.group.add(mesh);
    }
    return this.sheets[i];
  }

  update(t: number, lands: readonly StreamLand[], _zaps: readonly StreamZap[], _shards: readonly StreamShard[], lights: SpellLights | null): void {
    const U = this.U, beat = K.k.uKBeat.v;
    U.uTime.value = t;
    // the slaps: the first hit of each beat on each body (a steady stream would otherwise pile slap on slap)
    const seen = new Set<string>(), pick: StreamLand[] = [];
    for (const l of lands) {
      if (l.hit < 0 || l.t > t) continue;
      const key = `${l.hit}:${Math.floor(l.t / beat)}`;
      if (seen.has(key)) continue;
      seen.add(key); pick.push(l);
    }
    let h = 0, si = 0, gi = 0;
    for (let i = pick.length - 1; i >= 0 && h < N_HIT; i--) {   // newest first
      const l = pick[i], a = t - l.t;
      U.uHit.value[h].set(l.x, l.h, l.z, l.t); U.uHitD.value[h].set(l.dx, l.dz, l.n, l.g); h++;
      if (lights && a < 0.12) lights.add(l.x, l.h, l.z, 0x9fdcff, 0.6 * (1 - a / 0.12), 3);
      if (a < K.k.uKLife.v && K.k.uKSheet.v > 0) {
        const s = this.sheet(si++), hy = Math.min(Math.max(l.h, l.g + 0.35), l.g + 0.8);
        const adv = 0.3 + 4.5 * Math.sqrt(Math.min(l.n, 4)) * a;   // round the body's centre, carried on with the shove
        s.u.uC.value.set(l.x + l.dx * adv, hy, l.z + l.dz * adv, a / K.k.uKLife.v);
        s.u.uD.value.set(l.dx, l.dz, K.k.uKSheet.v * (0.9 + 0.08 * Math.min(l.n, 4)), (l.seed * 0.618) % 1);
        s.mesh.visible = true;
      }
    }
    for (; h < N_HIT; h++) U.uHit.value[h].w = -1;
    for (; si < this.sheets.length; si++) this.sheets[si].mesh.visible = false;
    for (let i = lands.length - 1; i >= 0 && gi < N_GND; i--) {
      const l = lands[i];
      if (l.hit >= 0 || l.t > t || t - l.t > 0.5) continue;
      U.uGnd.value[gi].set(l.x, l.g, l.z, l.t); U.uGndD.value[gi].set(l.dx, l.dz, l.n, 0); gi++;
    }
    for (let k = gi; k < N_GND; k++) U.uGnd.value[k].w = -1;
    this.batch.mesh.visible = pick.length > 0 || gi > 0;
  }

  reset(): void { this.batch.mesh.visible = false; for (const s of this.sheets) s.mesh.visible = false; }
  dispose(): void {
    this.batch.dispose(); this.sheetGeo.dispose();
    for (const s of this.sheets) (s.mesh.material as THREE.Material).dispose();
  }
}
