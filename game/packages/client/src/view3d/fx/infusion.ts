/**
 * The infusion (docs/explorations/2026-11-30-infusion-moment.md: Combined without its tether): when the
 * party gains an element at a place (the sim's burst with EV.infuse: the infirmary's well freed gives Life), a ball of
 * its light rises out of the source, hangs a beat, spirals in round each wizard twice and is caught at the chest; the
 * wizard lifts with three runes circling while a sigil draws itself on the ground, then lets it go as a pillar of light
 * and a ring, and lands; a mote leaves for the new rune's socket in the HUD (Hud3D).
 *
 * Client only and pure, as the rest of the kit: every piece is a function of the time since the event's tick, so a
 * rollback or a frozen frame redraws it exactly; records are keyed by tick and cut back by rewind. Each active seat plays
 * its own, `INF.stagger` s after the one before. The hitstop and slow-mo before the release are in
 * the effect's own clock (`beatOf`): the world never waits.
 */
import * as THREE from 'three';
import { EL, EV, MAX_SEATS, KIND, type World, infirmaryWell } from '@wizard-sim/sim';
import * as X from '../../art/px';
import { INF, REAL_END, beatOf } from '../../infusion-beats';
import { HASH, NOISE } from './glsl';
import type { SpellLights } from './lights';
import { ParticleBatch, premulMaterial } from './particles';
import { TickList } from './tick-list';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const eOut = (u: number, p = 2) => 1 - Math.pow(1 - clamp01(u), p);
const eIn = (u: number, p = 2) => Math.pow(clamp01(u), p);

/** How high the wizard floats at beat b (u). */
export const liftAt = (b: number): number => (b < INF.catch ? 0 : b < INF.release ? INF.lift * eOut(span(b, INF.catch, INF.catch + 0.55)) : INF.lift * (1 - eIn(span(b, INF.release, INF.land))));

/**
 * An inward spiral round `c` from `s`: it leaves heading in and curls into the circle as it closes, already
 * entering the orbit, so it never turns back on itself.
 */
function inspiral(c: THREE.Vector3, s: THREE.Vector3, u: number, out: THREE.Vector3): THREE.Vector3 {
  const dx = s.x - c.x, dz = s.z - c.z, rS = Math.hypot(dx, dz), a0 = Math.atan2(dz, dx);
  const r = INF.rIn + (rS - INF.rIn) * Math.pow(1 - u, 1.8), a = a0 + Math.PI * 2 * INF.laps * u * u;
  return out.set(c.x + Math.cos(a) * r, s.y + (c.y - s.y) * eOut(u), c.z + Math.sin(a) * r);
}

/** Where the ball is at beat b (null before it shows and after the release). `chestAt(b)`: the wizard's chest then. */
function ballAt(b: number, src: THREE.Vector3, chestAt: (b: number) => THREE.Vector3, out: THREE.Vector3): THREE.Vector3 | null {
  if (b < 0 || b >= INF.release) return null;
  if (b < INF.rise) return out.set(src.x, src.y + INF.hover * eOut(b / INF.rise), src.z);
  if (b < INF.hang) return out.set(src.x, src.y + INF.hover + Math.sin(b * 9) * 0.05, src.z);
  const hover = HOVER.set(src.x, src.y + INF.hover, src.z);
  if (b < INF.catch) return inspiral(chestAt(b), hover, span(b, INF.hang, INF.catch), out);
  return out.copy(chestAt(b)).setY(out.y + 0.1);
}
const HOVER = new THREE.Vector3();

/** Element id -> its ramp (art/px.ts), Life's own. */
const rampOf = (look: number): readonly string[] => {
  const name = ['', 'water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth', 'ice', 'steam'][look] ?? 'arcane';
  return look === EL.life ? X.LIFE : X.EL[name] ?? X.EL.arcane;
};
/** How each element's motes move (motes alone tell the elements apart): gravity (u/s², negative rises), sway, speed. */
const FLAVOUR: Record<number, [number, number, number]> = {
  [EL.life]: [-0.7, 1.4, 1], [EL.fire]: [-3.5, 0.5, 1.2], [EL.water]: [9, 0, 1.1], [EL.cold]: [0.5, 1.8, 0.8],
  [EL.lightning]: [0, 0, 2], [EL.arcane]: [-0.3, 0, 1], [EL.earth]: [12, 0, 1.3],
};

/* ---------- shaders (sim space; premultiplied, alpha 0: they add light) ---------- */

/** The 2D shapes the sigil and runes are drawn with: from the shader-art-coding skill's library (shader-skills, MIT). */
const SDF2D = /* glsl */ `
const float PI = 3.14159265358979, TAU = 6.28318530717959;
float sdCircle(vec2 p, float r) { return length(p) - r; }
float sdRegularPolygon(vec2 p, float r, int n) {
  float an = PI / float(n); vec2 acs = vec2(cos(an), sin(an)); float len = length(p);
  if (len < 1e-12) return -r * acs.x;
  float bn = mod(atan(p.x, p.y), 2.0 * an) - an; p = len * vec2(cos(bn), abs(sin(bn)));
  p -= r * acs; p.y += clamp(-p.y, 0.0, r * acs.y); return length(p) * sign(p.x);
}
float sdStar(vec2 p, float r, int n, float m) {
  float an = PI / float(n), en = PI / m; vec2 acs = vec2(cos(an), sin(an)), ecs = vec2(cos(en), sin(en)); float len = length(p);
  if (len < 1e-12) return -r * acs.x;
  float bn = mod(atan(p.x, p.y), 2.0 * an) - an; p = len * vec2(cos(bn), abs(sin(bn)));
  p -= r * acs; p += ecs * clamp(-dot(p, ecs), 0.0, r * acs.y / ecs.y); return length(p) * sign(p.x);
}
float cubicPulse(float c, float w, float x) { x = abs(x - c); if (x > w) return 0.0; x /= w; return 1.0 - x * x * (3.0 - 2.0 * x); }
float lineK(float d, float w) { return smoothstep(w, 0.0, abs(d)); }
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`;
const UV_VS = /* glsl */ `out vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const HEAD = /* glsl */ `
${HASH}
${NOISE}
${SDF2D}
uniform vec3 uCol; uniform float uTime, uAmt;
out vec4 fxColor;
`;
const ORB_FS = /* glsl */ `${HEAD}
uniform float uHeat; in vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length(p), ang = atan(p.y, p.x + 1e-6);
  float n = abs(fbm3(vec3(cos(ang) * 1.7, sin(ang) * 1.7, uTime * 2.3 - r * 2.0)) * 2.0 - 1.0);
  float edge = 0.3 + 0.26 * n * uHeat;
  float body = smoothstep(edge, edge * 0.45, r), core = smoothstep(0.24, 0.0, r), halo = exp(-r * 4.5) * smoothstep(1.0, 0.6, r);
  fxColor = vec4((uCol * (body * 2.6 + halo * 1.3) + vec3(1.0) * core * 4.0) * uAmt, 0.0);
}`;
const HALO_FS = /* glsl */ `${HEAD}
in vec2 vUv;
void main() { float r = length(vUv * 2.0 - 1.0); fxColor = vec4(uCol * exp(-r * 3.0) * smoothstep(1.0, 0.5, r) * 0.7 * uAmt, 0.0); }`;
const RIB_VS = /* glsl */ `in float aU; in float aV; out float vU; out float vV; void main() { vU = aU; vV = aV; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RIB_FS = /* glsl */ `${HEAD}
in float vU; in float vV;
void main() {
  float across = 1.0 - abs(vV * 2.0 - 1.0), soft = pow(across, 1.5), hot = pow(across, 7.0);
  float s = fbm3(vec3(vU * 6.0 - uTime * 5.0, vV * 2.0, uTime));
  float fade = pow(1.0 - vU, 1.7);
  fxColor = vec4((uCol * soft * fade * (0.5 + s) * 2.2 + vec3(1.0) * hot * fade * fade * 2.0) * uAmt, 0.0);
}`;
const PIL_VS = /* glsl */ `out vec2 vUv; out vec3 vN; out float vY;
void main() { vUv = uv; vY = position.y; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const PIL_FS = /* glsl */ `${HEAD}
uniform float uGrow, uHot; in vec2 vUv; in vec3 vN; in float vY;
void main() {
  if (vY > uGrow) discard;
  float facing = abs(vN.z), rim = 1.0 - facing;
  float streak = fbm3(vec3(vUv.x * 9.0, vY * 5.0 - uTime * 2.6, 0.5));
  float bands = 0.0;
  for (int i = 0; i < 3; i++) bands += cubicPulse(fract(uTime * 0.5 + float(i) / 3.0), 0.022, vY);
  float vfade = smoothstep(0.0, 0.03, vY) * pow(1.0 - vY, 1.2);
  float tip = cubicPulse(uGrow, 0.05, vY) * step(uGrow, 0.99) * 3.0;
  float foot = smoothstep(0.12, 0.0, vY) * facing * 0.8;
  float k = (pow(facing, 1.4) * (0.45 + 0.9 * streak) + rim * 0.12 + bands * (0.6 + facing)) * vfade + foot + tip;
  fxColor = vec4((uCol * k * 0.85 + vec3(1.0) * pow(facing, 8.0) * vfade * uHot * 0.9) * uAmt, 0.0);
}`;
const SIGIL_FS = /* glsl */ `${HEAD}
uniform float uReveal; in vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length(p);
  if (r > 1.0) discard;
  float a = atan(p.y, p.x + 1e-6), w = 0.014;
  float k = lineK(sdCircle(p, 0.93), w * 1.5) + lineK(sdCircle(p, 0.8), w);
  k += lineK(sdCircle(p, 0.865), 0.035) * step(0.85, abs(cos(a * 16.0 + uTime * 0.8))) * 0.9;
  k += lineK(sdStar(rot2(uTime * 0.35) * p, 0.76, 6, 3.0), w);
  k += lineK(sdRegularPolygon(rot2(-uTime * 0.6) * p, 0.44, 6), w);
  k += lineK(sdCircle(p, 0.2), w) + smoothstep(0.08, 0.0, r) * 0.6;
  float mask = 1.0 - smoothstep(uReveal - 0.04, uReveal, a / TAU + 0.5);
  fxColor = vec4((uCol * (k * 1.5 * mask + exp(-r * 2.2) * 0.35) + vec3(0.25) * k * mask) * uAmt, 0.0);
}`;
const SHOCK_FS = /* glsl */ `${HEAD}
uniform float uR; in vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length(p);
  if (r > 1.0) discard;
  float n = fbm3(vec3(atan(p.y, p.x + 1e-6) * 2.5, uTime * 3.0, 0.0));
  float ring = cubicPulse(uR, 0.05 + 0.03 * n, r), inner = step(r, uR) * smoothstep(0.0, uR + 0.001, r) * 0.18;
  fxColor = vec4((uCol * (ring * 1.6 + inner) + vec3(1.0) * pow(ring, 4.0) * 0.8) * uAmt, 0.0);
}`;
const GLYPH_FS = /* glsl */ `${HEAD}
in vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float k = lineK(sdRegularPolygon(p, 0.78, 4), 0.07) + lineK(sdStar(rot2(uTime * 1.5) * p, 0.42, 4, 2.2), 0.06) + smoothstep(0.14, 0.0, length(p));
  fxColor = vec4((uCol * (k * 2.4 + exp(-length(p) * 3.0) * 0.5) + vec3(1.0) * k * 0.8) * uAmt, 0.0);
}`;

/** The trail's motes are born where the ball was: the CPU writes the ball's path at each birth into uBirth. */
const N_BIRTH = 64;
/** The particles, by slot: each group a function of the beat time (uB), as particles.ts asks. */
const MOTION = /* glsl */ `
uniform float uB; uniform vec3 uSrc, uChest, uFoot, uCol; uniform vec3 uFlav;
uniform vec3 uBirth[${N_BIRTH}];
const float RISE = ${INF.rise.toFixed(3)}, HANG = ${INF.hang.toFixed(3)}, CATCH = ${INF.catch.toFixed(3)}, RELEASE = ${INF.release.toFixed(3)}, LAND = ${INF.land.toFixed(3)};
vec3 rdir(float k, float s) { vec3 d = vec3(rnd(k, s) - 0.5, rnd(k, s + 1.0) - 0.5, rnd(k, s + 2.0) - 0.5); return normalize(d + vec3(0.0, 1e-4, 0.0)); }
Particle mote(vec3 pos, float size, float fade, float white) {
  Particle p = P0(); p.alive = fade > 0.0; p.pos = pos; p.size = size;
  p.col = vec4(mix(uCol * 2.2, vec3(2.6), white) * fade, 0.0); return p;
}
Particle emitParticle(float slot, float back) {
  float b = uB - back;
  if (slot < 40.0) {   // light gathering into the source as it wakes
    float ts = slot / 40.0 * RISE, a = (b - ts) / 0.4;
    if (a < 0.0 || a >= 1.0) return P0();
    vec3 d = rdir(slot, 1.0); d.y *= 0.6;
    return mote(mix(uSrc + d * 2.4 * (0.7 + 0.5 * rnd(slot, 4.0)), uSrc, a * a), 0.07 + 0.05 * rnd(slot, 5.0), min(1.0, a * 3.0), step(0.8, rnd(slot, 6.0)));
  }
  if (slot < ${40 + N_BIRTH}.0) {   // shed along the ball's path as it spirals in
    float i = slot - 40.0, ts = HANG + i / ${N_BIRTH}.0 * (CATCH - HANG), s = b - ts, a = s / 0.7;
    if (a < 0.0 || a >= 1.0) return P0();
    vec3 v = rdir(slot, 7.0) * 0.6 * uFlav.z;
    vec3 pos = uBirth[int(i)] + v * s + vec3(sin(s * 4.0 + slot) * uFlav.y * 0.15, -0.5 * uFlav.x * s * s, cos(s * 3.3 + slot) * uFlav.y * 0.15);
    return mote(pos, 0.06 + 0.06 * rnd(slot, 8.0), 1.0 - a, step(0.75, rnd(slot, 9.0)));
  }
  if (slot < 156.0) {   // drawn in to the chest while the wizard holds it
    float i = slot - ${40 + N_BIRTH}.0, ts = CATCH + i / 52.0 * (RELEASE - CATCH), a = (b - ts) / 0.45;
    if (a < 0.0 || a >= 1.0) return P0();
    vec3 d = rdir(slot, 10.0); d.y *= 0.6;
    return mote(mix(uChest + d * 3.0 * (0.7 + 0.5 * rnd(slot, 11.0)), uChest, a * a), 0.05 + 0.04 * rnd(slot, 12.0), min(1.0, a * 3.0), step(0.75, rnd(slot, 13.0)));
  }
  if (slot < 236.0) {   // sparks: a few at the catch, the rest at the release
    float i = slot - 156.0, ts = i < 20.0 ? CATCH : RELEASE, sp = i < 20.0 ? 4.0 : 9.0, s = b - ts, a = s / 0.55;
    if (a < 0.0 || a >= 1.0) return P0();
    vec3 d = rdir(slot, 14.0); d.y = abs(d.y) * 0.9 + 0.1;
    vec3 pos = uChest + d * sp * (0.35 + 0.65 * rnd(slot, 15.0)) * s * (1.0 - 0.5 * a) - vec3(0.0, 3.5 * s * s, 0.0);
    pos.y = max(pos.y, uFoot.y + 0.05);
    Particle p = mote(pos, 0.05 + 0.04 * rnd(slot, 16.0), 1.0 - a, step(0.65, rnd(slot, 17.0))); p.stretch = 0.035; return p;
  }
  if (slot < 300.0) {   // rising in the pillar
    float i = slot - 236.0, ts = RELEASE + i / 64.0 * 1.05, s = b - ts, a = s;
    if (a < 0.0 || a >= 1.0) return P0();
    float ang = rnd(slot, 18.0) * 6.2832, rr = 0.9 * sqrt(rnd(slot, 19.0));
    return mote(uFoot + vec3(cos(ang) * rr, rnd(slot, 20.0) * 1.5 + 3.5 * (0.6 + 0.8 * rnd(slot, 21.0)) * s, sin(ang) * rr), 0.06 + 0.06 * rnd(slot, 22.0), 1.0 - a, step(0.6, rnd(slot, 23.0)));
  }
  if (slot < 340.0) {   // dust kicked out along the ground at the release and the landing
    float i = slot - 300.0, ts = i < 30.0 ? RELEASE : LAND, sp = i < 30.0 ? 8.0 : 4.0, s = b - ts, a = s / 0.8;
    if (a < 0.0 || a >= 1.0) return P0();
    float ang = rnd(slot, 24.0) * 6.2832, d = sp * (0.5 + 0.5 * rnd(slot, 25.0)) * s * (1.0 - 0.6 * a);
    return mote(uFoot + vec3(cos(ang) * (0.4 + d), 0.08 + (0.6 + rnd(slot, 26.0)) * s * (1.0 - a) * 1.5, sin(ang) * (0.4 + d)), 0.1 + 0.08 * rnd(slot, 27.0), (1.0 - a) * 0.7, step(0.5, rnd(slot, 28.0)));
  }
  // embers off the wizard while they glow
  float i = slot - 340.0, ts = CATCH + i / 60.0 * (RELEASE + 1.3 - CATCH), s = b - ts, a = s;
  if (a < 0.0 || a >= 1.0) return P0();
  float ang = rnd(slot, 29.0) * 6.2832;
  vec3 pos = uFoot + vec3(cos(ang) * 0.45, (uChest.y - uFoot.y) * (0.2 + 1.1 * rnd(slot, 30.0)), sin(ang) * 0.45);
  pos += vec3(sin(s * 4.0 + slot) * uFlav.y * 0.15, 0.6 * uFlav.z * s - 0.5 * uFlav.x * s * s, cos(s * 3.3 + slot) * uFlav.y * 0.15);
  return mote(pos, 0.04 + 0.04 * rnd(slot, 31.0), 1.0 - a, step(0.8, rnd(slot, 32.0)));
}
`;
const LOOK = /* glsl */ `vec4 look(vec2 uv, vec4 col, vec4 data) { float r = dot(uv, uv); if (r > 1.0) return vec4(0.0); return vec4(col.rgb * exp(-r * 3.2), 0.0); }`;
const CAP = 400;

function fxMat(frag: string, vert = UV_VS, extra: Record<string, THREE.IUniform> = {}): THREE.ShaderMaterial {
  return premulMaterial(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: vert, fragmentShader: frag,
    uniforms: { uSeed: { value: 7 }, uCol: { value: new THREE.Color() }, uTime: { value: 0 }, uAmt: { value: 0 }, ...extra },
  }));
}
const quad = (m: THREE.ShaderMaterial, order = 3) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); q.frustumCulled = false; q.renderOrder = order; q.visible = false; return q; };

/** A camera-facing strip through points (head first), for the ball's trail. */
class Ribbon {
  readonly mesh: THREE.Mesh;
  readonly mat = fxMat(RIB_FS, RIB_VS);
  private pos: Float32Array;
  private u: Float32Array;
  private geo = new THREE.BufferGeometry();
  constructor(private max: number) {
    this.pos = new Float32Array(max * 6); this.u = new Float32Array(max * 2);
    const v = new Float32Array(max * 2), idx: number[] = [];
    for (let i = 0; i < max; i++) v[i * 2 + 1] = 1;
    for (let i = 0; i < max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aU', new THREE.BufferAttribute(this.u, 1));
    this.geo.setAttribute('aV', new THREE.BufferAttribute(v, 1));
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
  }
  set(pts: readonly THREE.Vector3[], eye: THREE.Vector3, width: (u: number) => number): void {
    const n = Math.min(pts.length, this.max);
    if (n < 2) { this.mesh.visible = false; return; }
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], p = pts[i];
      T.subVectors(b, a); S.subVectors(eye, p); S.crossVectors(T, S);
      if (S.lengthSq() < 1e-10) S.set(0, 1, 0);
      S.normalize().multiplyScalar(width(i / (n - 1)) / 2);
      this.pos.set([p.x - S.x, p.y - S.y, p.z - S.z, p.x + S.x, p.y + S.y, p.z + S.z], i * 6);
      this.u[i * 2] = this.u[i * 2 + 1] = i / (n - 1);
    }
    this.geo.setDrawRange(0, (n - 1) * 6);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aU.needsUpdate = true;
    this.mesh.visible = true;
  }
}
const T = new THREE.Vector3(), S = new THREE.Vector3();

/** One seat's pieces. */
class SeatSet {
  readonly group = new THREE.Group();
  readonly orb = quad(fxMat(ORB_FS, UV_VS, { uHeat: { value: 1 } }), 5);
  readonly halo = quad(fxMat(HALO_FS), 2);   // drawn over the floor it would cut into (no depth test)
  readonly trail = new Ribbon(40);
  readonly glyphs = [0, 1, 2].map(() => quad(fxMat(GLYPH_FS), 4));
  readonly sigil = quad(fxMat(SIGIL_FS, UV_VS, { uReveal: { value: 0 } }), 1);
  readonly shock = quad(fxMat(SHOCK_FS, UV_VS, { uR: { value: 0 } }), 1);
  readonly pillar: THREE.Mesh;
  readonly core: THREE.Mesh;
  readonly motes: ParticleBatch;
  readonly births = Array.from({ length: N_BIRTH }, () => new THREE.Vector3());
  constructor(seed: number) {
    const cyl = () => { const g = new THREE.CylinderGeometry(1, 1, 1, 40, 24, true); g.translate(0, 0.5, 0); return g; };
    const pil = (hot: number) => { const m = new THREE.Mesh(cyl(), fxMat(PIL_FS, PIL_VS, { uGrow: { value: 0 }, uHot: { value: hot } })); m.frustumCulled = false; m.renderOrder = 2; m.visible = false; return m; };
    this.pillar = pil(0.4); this.core = pil(1.6);
    this.sigil.rotation.x = this.shock.rotation.x = -Math.PI / 2;
    this.halo.material.depthTest = false;
    this.motes = new ParticleBatch({
      cap: CAP, motion: MOTION, look: LOOK, order: 4, soft: 0.2,
      uniforms: { uB: { value: -1 }, uSrc: { value: new THREE.Vector3() }, uChest: { value: new THREE.Vector3() }, uFoot: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uFlav: { value: new THREE.Vector3() }, uBirth: { value: this.births } },
    });
    this.motes.u.uSeed.value = seed;
    this.group.add(this.orb, this.halo, this.trail.mesh, ...this.glyphs, this.sigil, this.shock, this.pillar, this.core, this.motes.mesh);
    this.group.visible = false;
  }
  /** Every material that reads the effect's colour and time. */
  get mats(): THREE.ShaderMaterial[] {
    return [this.orb, this.halo, this.trail.mesh, ...this.glyphs, this.sigil, this.shock, this.pillar, this.core].map((m) => (m as THREE.Mesh).material as THREE.ShaderMaterial);
  }
}

interface Rec { key: string; tick: number; x: number; y: number; look: number; seats: number[] }

/** What the infusion does to a wizard's body this frame (Bodies3D applies it). */
export interface BodyFx {
  /** Raised off the floor (u). */
  lift: number;
  /** Coming up out of the ground (view3d/dead-rise.ts): one killed so sinks back from there. */
  climbs?: boolean;
  /** Drawn this far (sim u) from where the body is: on a bench it stands beside. */
  off?: readonly [number, number];
  /** Leaning back from the source (radians) and the direction it pushes (sim, unit). */
  lean: number;
  away: [number, number];
  /** Asleep: the eyes are shut (art/model-pose.ts LivePose). */
  asleep?: boolean;
  /** A clip to play instead of the sim's (the wizard model's own: gather, self) and its time (s). */
  move?: string;
  t?: number;
  /** It wraps round: its time going back is no jump. */
  loop?: boolean;
  /** How softly it is come into (s, half-life). */
  soft?: number;
  /** Turned this far (radians) from the way the body faces, with that clip. */
  turn?: number;
  /** Looking this far (radians, + to its right) off the way the body faces, over whatever it does. */
  glance?: number;
  /** Bent forward, and the arms held out ahead, over whatever it does (art/model-pose.ts LivePose). */
  stoop?: number;
  reach?: readonly [number, number, number, number?];
  ears?: readonly [number, number];
  /** Where its palms are, its cloak swung out behind, and the whole body turned to its right (degrees), over whatever it does (art/model-pose.ts LivePose). */
  hold?: { left?: readonly [number, number, number]; right?: readonly [number, number, number]; k?: number };
  cloak?: number;
  twist?: number;
  /** Sitting, 0..1 (art/model-pose.ts LivePose). */
  seated?: number;
  /** What walking does to that clip: `legs` walks under it, `whole` replaces it. Unset, it plays as it is. */
  walk?: 'legs' | 'whole';
  /** Its hips turn the way it goes while its chest keeps the way it faces. */
  sidles?: boolean;
  /** The model's props to show, by name; unset, the model's own choice. */
  props?: readonly string[];
  /** A white flash (0..1, as the model's flash uniform). */
  flash: number;
}

/** The rune's flight to its socket, for the HUD (Hud3D): from the chest (sim point, height u), 0..1 along. */
export interface RuneFlight { x: number; y: number; h: number; u: number; look: number; ramp: readonly string[] }

export class Infusion {
  readonly group = new THREE.Group();
  private recs = new TickList<Rec>((r) => r, () => REAL_END + INF.stagger * MAX_SEATS + 1);
  private sets: SeatSet[] = [];
  private col = new THREE.Color();
  private v = new THREE.Vector3();
  private src = new THREE.Vector3();
  private foot = new THREE.Vector3();
  private chest = new THREE.Vector3();
  private trailPts = Array.from({ length: 40 }, () => new THREE.Vector3());
  /** Play it at the well every `demo` s (Tune › URL options › Infusion demo, ?infusion=): 0 off. */
  demo = 0;
  /** Called as a demo starts (the view plays its sound: there's no sim event for the director to hear). */
  onDemo: (() => void) | null = null;
  private force = false;

  /** Play it at the well now (the Sound Lab's Infusion tab), whatever `demo` says. */
  playNow(): void { this.force = true; }

  /** `heightAt(x, z)`: the floor (u) under sim point x, z. */
  constructor(private heightAt: (x: number, z: number) => number) {
    for (let s = 0; s < MAX_SEATS; s++) { const set = new SeatSet(31 + s * 17); this.sets.push(set); this.group.add(set.group); }
  }

  /** After each step (shown or replayed): the party's infusion events, once each. */
  afterStep(w: World): void {
    for (const e of w.events) {
      if (e.kind !== 'burst' || e.ev !== EV.infuse) continue;
      const key = `${e.tick}:${e.look}`;
      if (this.recs.some((r) => r.key === key)) continue;
      this.recs.push({ key, tick: e.tick, x: e.x ?? 0, y: e.y ?? 0, look: e.look ?? EL.life, seats: this.seatsOf(w) });
    }
    this.recs.prune(w.clock[0]);
  }

  /** A rewind to `tick`: what came after is dropped (the replay brings it back). */
  rewind(tick: number): void { this.recs.rewind(tick); }

  reset(): void { this.recs.reset(); }

  private seatsOf(w: World): number[] {
    const out: number[] = [];
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard) out.push(s);
    return out;
  }

  /** The record playing for seat s at time t, and the seat's real time into it (s). */
  private playing(seat: number, t: number): { rec: Rec; real: number } | null {
    for (let i = this.recs.length - 1; i >= 0; i--) {
      const rec = this.recs.items[i], k = rec.seats.indexOf(seat);
      if (k < 0) continue;
      const real = t - rec.tick / 60 - k * INF.stagger;
      if (real >= 0 && real < REAL_END) return { rec, real };
    }
    return null;
  }

  /** For the demo: a record at the well now and then, in client time. */
  private demoTick(w: World, t: number): void {
    if ((!this.demo && !this.force) || !w.inf) return;
    const last = this.recs.items.at(-1), every = Math.max(this.demo, REAL_END + INF.stagger * 3);
    if (!this.force && last && t - last.tick / 60 < every) return;
    const m = infirmaryWell(w.def);
    if (!m) return;
    const tick = Math.floor(t * 60);
    this.force = false;
    this.recs.push({ key: `demo:${tick}`, tick, x: m.x, y: m.y, look: EL.life, seats: this.seatsOf(w) });
    this.onDemo?.();
  }

  /** Each frame: effect time t (s, with the step's alpha), where body i is drawn, the lights and the camera (sim space). */
  update(w: World, t: number, bodyAt: (i: number) => [number, number], lights: SpellLights, cam: THREE.Camera): void {
    this.demoTick(w, t);
    for (let s = 0; s < MAX_SEATS; s++) {
      const set = this.sets[s], on = this.playing(s, t);
      set.group.visible = !!on;
      if (on) this.draw(set, s, on.rec, beatOf(on.real), bodyAt, lights, cam);
    }
  }

  private draw(set: SeatSet, seat: number, rec: Rec, b: number, bodyAt: (i: number) => [number, number], lights: SpellLights, cam: THREE.Camera): void {
    const ramp = rampOf(rec.look), col = this.col.set(ramp[4] ?? ramp[3]);
    const [fx, fy] = bodyAt(seat), fh = this.heightAt(fx, fy);
    const src = this.src.set(rec.x, this.heightAt(rec.x, rec.y) + INF.crystal, rec.y);
    const foot = this.foot.set(fx, fh, fy);
    const chestAt = (bb: number) => this.chest.set(fx, fh + INF.chest + liftAt(bb), fy);
    const chest = chestAt(b).clone();
    for (const m of set.mats) { m.uniforms.uCol.value.copy(col); m.uniforms.uTime.value = b; }
    // the ball, its trail (the ball's own path a moment back) and its light
    const ball = ballAt(b, src, chestAt, this.v);
    const held = b >= INF.catch && b < INF.release, u = held ? span(b, INF.catch, INF.release) : 0;
    set.orb.visible = !!ball;
    if (ball) {
      const size = b < INF.rise ? 0.25 + 0.3 * eOut(b / INF.rise) : held ? 0.28 + 0.28 * u + Math.sin(b * 38) * 0.04 * u : 0.55;
      set.orb.position.copy(ball); set.orb.quaternion.copy(cam.quaternion); set.orb.scale.setScalar(size * 2.2);
      const om = set.orb.material as THREE.ShaderMaterial; om.uniforms.uAmt.value = 1; om.uniforms.uHeat.value = 1 + u;
      lights.add(ball.x, ball.y, ball.z, col, 14, 9);
    }
    const life = b < INF.hang ? 0 : 0.35 + 0.35 * span(b, INF.hang, INF.catch);
    let n = 0;
    for (let i = 0; i < this.trailPts.length && life > 0; i++) {
      const bb = b - (i / (this.trailPts.length - 1)) * life;
      if (bb < INF.hang || bb >= INF.catch) { if (bb >= INF.catch) continue; break; }
      if (!ballAt(bb, src, chestAt, this.trailPts[n])) break;
      n++;
    }
    set.trail.mat.uniforms.uAmt.value = 1;
    set.trail.set(this.trailPts.slice(0, n), cam.position, (k) => 0.5 * Math.pow(1 - k, 0.6));
    // the trail's motes are born on the ball's path: write where it was at each birth
    for (let i = 0; i < N_BIRTH; i++) ballAt(INF.hang + (i / N_BIRTH) * (INF.catch - INF.hang), src, chestAt, set.births[i]);
    // the glow round the wizard: it builds through the catch, peaks at the release, and settles
    const glow = b < INF.hang ? 0 : b < INF.catch ? 0.5 * eIn(span(b, INF.hang, INF.catch)) : b < INF.release ? 0.5 + 0.5 * u : Math.max(0, 1 - (b - INF.release) / 1.6);
    set.halo.visible = glow > 0.01;
    if (set.halo.visible) {
      set.halo.position.set(fx, fh + 1.4 + liftAt(b), fy); set.halo.quaternion.copy(cam.quaternion); set.halo.scale.setScalar(2.6 + glow * 0.8);
      (set.halo.material as THREE.ShaderMaterial).uniforms.uAmt.value = glow;
      lights.add(fx, fh + 1.6 + liftAt(b), fy, col, 8 * glow, 7);
    }
    // three runes circle while it's held, then fly out at the release
    const gOut = b >= INF.release ? b - INF.release : -1, gAmt = gOut >= 0 ? Math.max(0, 1 - gOut / 0.4) : eOut(span(b, INF.catch + 0.05, INF.catch + 0.4));
    set.glyphs.forEach((g, i) => {
      g.visible = gAmt > 0.01 && b >= INF.catch;
      if (!g.visible) return;
      const a = b * 3.2 + (i * Math.PI * 2) / 3, r = 1.3 + Math.max(0, gOut) * 9;
      g.position.set(chest.x + Math.cos(a) * r, chest.y - 0.2 + Math.sin(b * 2 + i) * 0.15, chest.z + Math.sin(a) * r);
      g.quaternion.copy(cam.quaternion); g.scale.setScalar(0.55);
      (g.material as THREE.ShaderMaterial).uniforms.uAmt.value = gAmt;
    });
    // the sigil draws itself under them while they hold it, and fades after the landing
    const sigAmt = b < INF.catch ? 0 : b < INF.release ? 0.25 + 0.5 * u : 1 - span(b, INF.rune, INF.rune + 0.7);
    set.sigil.visible = sigAmt > 0.01;
    if (set.sigil.visible) {
      set.sigil.position.set(fx, fh + 0.05, fy); set.sigil.scale.set(5.2, 5.2, 1);
      const sm = set.sigil.material as THREE.ShaderMaterial; sm.uniforms.uAmt.value = sigAmt; sm.uniforms.uReveal.value = b >= INF.release ? 1 : eOut(span(b, INF.catch + 0.05, INF.release - 0.35));
    }
    // the release: a ring along the ground and a pillar of light
    const sa = b - INF.release;
    set.shock.visible = sa >= 0 && sa < 0.6;
    if (set.shock.visible) {
      const R = 10, sm = set.shock.material as THREE.ShaderMaterial;
      set.shock.position.set(fx, fh + 0.06, fy); set.shock.scale.set(R * 2, R * 2, 1);
      sm.uniforms.uR.value = eOut(sa / 0.6, 2.2); sm.uniforms.uAmt.value = (1 - sa / 0.6) * 1.2;
    }
    const hold = 0.9, pAmt = sa < 0 ? 0 : sa < hold ? 1 : Math.max(0, 1 - (sa - hold) / 0.7);
    for (const [m, R] of [[set.pillar, 1.0], [set.core, 0.3]] as const) {
      m.visible = pAmt > 0;
      if (!m.visible) continue;
      const k = R * (1 + 0.15 * Math.max(0, 1 - sa * 3));
      m.position.set(fx, fh, fy); m.scale.set(k, 26, k);
      const mm = m.material as THREE.ShaderMaterial; mm.uniforms.uGrow.value = eOut(sa / 0.14); mm.uniforms.uAmt.value = pAmt * (1 + 0.6 * Math.max(0, 1 - sa * 4));
    }
    if (pAmt > 0) lights.add(fx, fh + 3, fy, col, 30 * pAmt, 12);
    // the particles
    const pu = set.motes.u, fl = FLAVOUR[rec.look] ?? FLAVOUR[EL.life];
    pu.uB.value = b; (pu.uSrc.value as THREE.Vector3).copy(src); (pu.uChest.value as THREE.Vector3).copy(chest); (pu.uFoot.value as THREE.Vector3).copy(foot);
    (pu.uCol.value as THREE.Color).copy(col); (pu.uFlav.value as THREE.Vector3).set(fl[0], fl[1], fl[2]);
  }

  /** What the infusion does to body i, drawn at sim (x, y), at time t (null: nothing). */
  bodyFx(i: number, t: number, x: number, y: number): BodyFx | null {
    const on = this.playing(i, t);
    if (!on) return null;
    const b = beatOf(on.real), dx = x - on.rec.x, dy = y - on.rec.y, l = Math.hypot(dx, dy) || 1;
    const kick = (at: number, k: number, d = 0.3) => (b >= at && b < at + d ? k * (1 - (b - at) / d) : 0);
    const fx: BodyFx = {
      lift: liftAt(b),
      lean: 0.22 * eOut(Math.min(1.2, kick(INF.catch, 0.5) + kick(INF.release, 1.0) + kick(INF.land, 0.5)), 2),
      away: [dx / l, dy / l],
      flash: b >= INF.release && b < INF.release + 0.09 ? 0.5 : b >= INF.catch && b < INF.catch + 0.06 ? 0.26 : 0,
    };
    // reaching for it as it closes in, then holding it up (the wizard model's own clips)
    if (b >= INF.catch - 0.65 && b < INF.catch) { fx.move = 'gather'; fx.t = b - (INF.catch - 0.65); }
    else if (b >= INF.catch && b < INF.release + 0.4) { fx.move = 'self'; fx.t = b - INF.catch; }
    return fx;
  }

  /** The rune's flight to its socket for seat i at time t, if it's in the air or just landed (u up to 1.5). */
  rune(i: number, t: number, at: (i: number) => [number, number]): RuneFlight | null {
    const on = this.playing(i, t);
    if (!on) return null;
    const b = beatOf(on.real), u = (b - INF.rune) / INF.runeFly;
    if (u < 0 || u > 1.5) return null;
    const [x, y] = at(i);
    return { x, y, h: INF.chest, u, look: on.rec.look, ramp: rampOf(on.rec.look) };
  }

  /** A small jolt of the view at the release, for the local seat (sim/scene axes; null: none). */
  shake(i: number, t: number, out: THREE.Vector3): THREE.Vector3 | null {
    const on = this.playing(i, t);
    if (!on) return null;
    const b = beatOf(on.real), held = b >= INF.catch && b < INF.release ? 0.2 * span(b, INF.catch, INF.release) : 0;
    const hit = b >= INF.release && b < INF.release + 0.5 ? 0.75 * (1 - (b - INF.release) / 0.5) : 0, k = Math.max(held, hit) ** 2 * 0.45;
    if (k <= 0) return null;
    return out.set(Math.sin(on.real * 61) * k, Math.cos(on.real * 53) * k * 0.7, 0);
  }

  dispose(): void {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  }
}

