/**
 * Lightning carried on Arcane's beam (Arcane + Lightning: a charged beam), round combo-3, first draft. Concept
 * docs/reference/spell-concepts/beams/beam-lightning-1.jpg, idea 1, the charged rail: a straight white-hot core, steady,
 * with Lightning's bolts flashing round it. Drawn as electricity, not as Arcane: as little magenta as possible, white
 * cores in a pale lavender glow and a deeper violet for the charged air (Lightning's card, docs/systems/spell-look.md).
 *
 * - **The line** (its own shader): the core, white and straight, its brightness stepping on jittered beats (never
 *   sliding); Arcane's pulses kept as white surges down it; round it a tube of ionised air ray-marched with the view ray
 *   (glowing veins through a deep violet haze, re-struck on each beat, so it reads as a volume, not a band); a thin dark
 *   indigo edge so it holds on the pale floor; once it stops, the parting band is violet charged air thinning away.
 * - **The bolts** (its parts, 3D geometry, Lightning's way: still frames that flash and die, refired on jittered beats):
 *   filaments splitting off the core and rejoining it all round its axis (and now and then a twin streak beside one);
 *   small bolts jumping from the beam down to the floor; a crackle at the staff while it runs and a starburst of bolts
 *   off it at the launch; on hit, filaments crawling over the body, a few thrown back toward the caster and one
 *   grounding to the floor.
 *
 * The chain bolt to the next enemy isn't drawn: the beam's frame carries no second target (the sim's beam doesn't chain;
 * only missiles with the 'chain' mod do), so the hit stays on the held goblin.
 */
import * as THREE from 'three';
import { LINE_HEAD, type BeamFrame, type BeamLookDef, type BeamParts, type BeamPartsCtx } from './beam-core';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

// ---- the line -----------------------------------------------------------------------------------------------------

const LINE = /* glsl */ `${LINE_HEAD}
uniform vec3 uA, uB;
// the ionised air: ridges of a noise field, thin bright veins; struck anew on each beat (k), never drifting
float lVeins(vec3 q, float k) {
  vec3 o = vec3(rnd(k, 71.0), rnd(k, 72.0), rnd(k, 73.0)) * 40.0;
  // fbm3 sits near 0.5 over wide areas, so the plain ridge (1 - |2n - 1|) lit everything; stretched, only thin
  // lines where the field crosses its middle light up
  float r = clamp(1.0 - abs(fbm3(q + o) - 0.5) * 9.0, 0.0, 1.0);
  return r * r * r;
}
vec4 look(float along, float across, float len) {
  BeamT T = beamTerms(along, across, len);
  float side = T.side;
  // the core's beat: a still frame each 1/17 s (jittered by skipping), its brightness stepping, never sliding
  float beat = floor(uClock * 17.0), flick = 0.82 + 0.3 * rnd(beat, 3.0);
  // --- the ionised air round the core: a tube ray-marched along the view ray ----------------------------------------
  vec3 D = uB - uA; float L = length(D);
  vec3 bd = L > 1e-4 ? D / L : vec3(1.0, 0.0, 0.0);
  vec3 p0 = uA + bd * along;
  vec3 sd = cross(bd, cameraPosition - p0); float sl = length(sd); sd = sl > 1e-4 ? sd / sl : vec3(0.0, 1.0, 0.0);
  vec3 wp = p0 + sd * across, rd = normalize(wp - cameraPosition);
  vec3 ux = cross(bd, vec3(0.0, 1.0, 0.0)); float ul = length(ux); ux = ul > 1e-4 ? ux / ul : vec3(1.0, 0.0, 0.0);
  vec3 uy = cross(ux, bd);
  vec3 o = wp - uA;
  vec3 lo = vec3(dot(o, bd), dot(o, ux), dot(o, uy)), lr = vec3(dot(rd, bd), dot(rd, ux), dot(rd, uy));
  float R = (uCore * 3.0 + 0.035) * (1.0 + 0.35 * T.bulge) * (1.0 + 1.2 * uAfter);
  float qa = dot(lr.yz, lr.yz), qb = 2.0 * dot(lo.yz, lr.yz), qc = dot(lo.yz, lo.yz) - R * R, disc = qb * qb - 4.0 * qa * qc;
  vec3 vol = vec3(0.0); float va = 0.0;
  float vOn = max(uOnL, (1.0 - uAfter) * step(1e-4, uAfter) * 0.6);
  if (disc > 0.0 && qa > 1e-6 && vOn > 0.0) {
    float sq = sqrt(disc), t0 = (-qb - sq) / (2.0 * qa), t1 = (-qb + sq) / (2.0 * qa), dt = (t1 - t0) / 8.0;
    float vk = floor(uClock * 11.0);
    for (int i = 0; i < 8; i++) {
      vec3 x = lo + lr * (t0 + (float(i) + 0.5) * dt);
      float rr = length(x.yz) / R;
      float env = exp(-rr * rr * 2.2) * smoothstep(-0.05, 0.4, x.x) * smoothstep(len + 0.2, len - 0.3, x.x);
      if (env < 0.01) continue;
      float v = lVeins(vec3(x.x * 1.4, x.y / R * 1.6, x.z / R * 1.6), vk);
      float w = dt / R;
      // a narrow sheath of deeper violet charged air (opaque enough to darken the pale stone), veined
      vol += (vec3(0.55, 0.42, 0.9) * v * 0.8 + vec3(0.08, 0.035, 0.22) * 0.22) * env * w;
      va += (v * 0.7 + 0.22) * env * w;
    }
    vol *= vOn; va = clamp(va * vOn, 0.0, 0.75);
  }
  // --- the core: white and straight, wider and whiter with each pulse, a white ball where it leaves the staff --------
  // the card's ramp across the rail: a crisp white line, a lavender sheath round it, then the violet air (the volume);
  // a wide soft white core read as a milky band on the pale stone
  float cw = uCore * 0.9 * (1.0 + 0.5 * T.pulse + 1.0 * T.bulge) + 0.008;
  float cz = across / cw;
  // the rail's own ends: sharp, so it's joined to the staff and the body (Arcane's ends fade over 0.35 u)
  float railEnds = smoothstep(-0.04, 0.06, along) * smoothstep(len + 0.12, len - 0.08, along) * uOnL;
  // a thin white line, a narrow violet sheath and rim round it; the sheath is charged in stretches that change on each
  // beat (never one even strip): some lengths glow, some fall back to the bare white line
  float core = exp(-pow(cz / 0.45, 4.0)) * railEnds;
  float seg = floor(along * 1.8 + rnd(beat, 9.0) * 3.0), charge = 0.35 + 0.65 * step(0.4, rnd(seg + beat * 17.0, 11.0));
  float sheath = exp(-pow(cz / 0.8, 4.0)) * railEnds * charge;
  // a dark violet rim round the sheath (the ramp's #4a2aa0 end), so the white reads on pale stone
  float rim = exp(-pow(cz / (0.6 + 0.6 * charge), 4.0)) * railEnds;
  vec3 white = vec3(1.15, 1.12, 1.2), lav = vec3(0.72, 0.62, 1.0);
  vec3 c = vol * (1.0 - rim);
  float a = va * (1.0 - rim);
  c += vec3(0.07, 0.025, 0.33) * rim * 0.6; a = max(a, rim * 0.6);
  c = mix(c, vec3(0.36, 0.24, 0.85) * 0.8, sheath * 0.75); a = max(a, sheath * 0.78);
  c = mix(c, white, core * min(1.0, flick * (1.0 + 0.15 * T.pulse))); a = max(a, core * 0.98);
  // the hit: a small white-lavender knot where it lands (Arcane's hit cloud is far too wide for a bolt's end)
  float dh = length(vec2(along - len, across)), knot = exp(-dh * dh / 0.012) * uHitL * uOnL * step(0.3, len);
  c += mix(lav, white, knot) * knot * 0.25 * flick; a = max(a, knot * 0.4);
  // once it stops: the charged air left behind, a violet thinning band of strands
  c += vec3(0.34, 0.22, 0.95) * T.smoke * 0.55; a = max(a, T.smoke * 0.3);
  return vec4(c, clamp(a, 0.0, 0.96));
}`;

// ---- the bolts ----------------------------------------------------------------------------------------------------

type V3 = [number, number, number];
const MAX_SEGS = 2400;
const hash = (n: number): number => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
const add = (p: V3, q: V3, k = 1): V3 => [p[0] + q[0] * k, p[1] + q[1] * k, p[2] + q[2] * k];
const norm = (p: V3): V3 => { const l = Math.hypot(...p) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
const cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
/** Two unit directions across d. */
const across = (d: V3): [V3, V3] => { const u = norm(Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0]); return [u, cross(d, u)]; };

/**
 * A jagged line from a to b (lightning.ts's jag(): midpoint displacement, pushed only across the whole bolt's line, so
 * it wanders but never curls back), seeded.
 */
function jag(a: V3, b: V3, seed: number, rough: number, step = 0.16): V3[] {
  let pts: V3[] = [a, b];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const levels = Math.max(1, Math.min(6, Math.ceil(Math.log2(Math.max(len, 1e-3) / step))));
  const d: V3 = len > 1e-4 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len, (b[2] - a[2]) / len] : [1, 0, 0];
  const [u, v] = across(d);
  for (let lv = 0; lv < levels; lv++) {
    const out: V3[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
      const sl = Math.abs(dx * d[0] + dy * d[1] + dz * d[2]) || 1e-4, rl = rough * 1.5 * Math.pow(0.7, lv);
      const h = seed * 7.31 + lv * 131.7 + i * 17.3, r1 = (hash(h) - 0.5) * 2 * rl * sl, r2 = (hash(h + 3.7) - 0.5) * 2 * rl * sl, t = 0.3 + 0.4 * hash(h + 9.1);
      out.push([p[0] + dx * t + u[0] * r1 + v[0] * r2, p[1] + dy * t + u[1] * r1 + v[1] * r2, p[2] + dz * t + u[2] * r1 + v[2] * r2], q);
    }
    pts = out;
  }
  return pts;
}

/**
 * Bolts fired on a jittered beat: one every 1/rate s (some beats skipped), each a still frame alive `life` s: full for
 * a flash, then a faint afterimage dying fast. Calls draw(n, k) for every one showing at t (s since the beam started).
 */
function beats(t: number, rate: number, life: number, salt: number, gap: number, draw: (n: number, k: number) => void): void {
  for (let n = Math.floor((t - life) * rate) - 1; n <= Math.floor(t * rate) + 1; n++) {
    const born = (n + 0.85 * (hash(n * 1.31 + salt) - 0.5)) / rate, a = t - born;
    if (born < 0 || a < 0 || a >= life || hash(n * 2.17 + salt * 0.37 + 0.5) < gap) continue;
    const hold = Math.min(0.04, life * 0.4);
    const k = a < hold ? 1 : 0.45 * Math.exp(-(a - hold) / (life * 0.3)) * (1 - a / life);
    if (k > 0.01) draw(n * 13 + salt * 1000, k * (1 - 0.3 * hash(n * 3.7 + salt)));
  }
}

const VERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC, aS;
out float vAlong, vAcross, vLen, vHalf, vI, vViewZ;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float half_ = aS.x, H = half_ * 4.0;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along;
  vec3 side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0);
  vec4 mv = viewMatrix * vec4(p + side * aC.y * H, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = half_; vI = aS.y; vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}`;

/** A bolt's piece: a white core, a pale lavender glow and past it a faint deep violet that darkens the pale stone a touch. */
const FRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
in float vAlong, vAcross, vLen, vHalf, vI, vViewZ;
out vec4 fxColor;
void main() {
  // only the start of a piece is rounded; its end is cut under the next piece's start, so joints aren't lit twice
  if (vLen > 1e-4 && vAlong > vLen) discard;
  float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  float s = length(vec2(vAcross, o)) / vHalf;
  float core = exp(-s * s * 1.4), glow = max(0.0, (exp(-s * s * 0.22) - 0.03) / 0.97);
  // a dark violet rim, a lavender glow, a white core: covering, so the bolt reads on pale stone
  float rim = exp(-s * s * 0.45);
  vec3 c = vec3(0.07, 0.025, 0.33) * rim * 0.75;
  float a = rim * 0.75;
  c = mix(c, vec3(0.36, 0.22, 0.95) * 0.85, glow * 0.6); a = max(a, glow * 0.7);
  c = mix(c, vec3(1.15, 1.12, 1.2), core); a = max(a, core * 0.98);
  c *= vI; a *= vI;
  if (a < 0.004) discard;
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  fxColor = vec4(c, min(a, 0.97)) * clamp((scene + vViewZ) / 0.15, 0.0, 1.0);
}`;

/** Every bolt of the frame in one draw: camera-facing quads per piece, written on the CPU each frame (as lightning.ts). */
class Bolts {
  readonly mesh: THREE.Mesh;
  private a = new Float32Array(MAX_SEGS * 12); private b = new Float32Array(MAX_SEGS * 12);
  private s = new Float32Array(MAX_SEGS * 8);
  private n = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), c = new Float32Array(MAX_SEGS * 8), idx = new Uint32Array(MAX_SEGS * 6);
    for (let i = 0; i < MAX_SEGS; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SEGS * 12), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aS', new THREE.BufferAttribute(this.s, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.name = 'arcane.lightning.bolts';
  }
  begin(): void { this.n = 0; }
  seg(p: V3, q: V3, half: number, i: number): void {
    if (this.n >= MAX_SEGS || i <= 0.01) return;
    for (let k = 0; k < 4; k++) { const o = this.n * 4 + k; this.a.set(p, o * 3); this.b.set(q, o * 3); this.s[o * 2] = half; this.s[o * 2 + 1] = i; }
    this.n++;
  }
  line(pts: V3[], half: number, i: number): void { for (let k = 0; k < pts.length - 1; k++) this.seg(pts[k], pts[k + 1], half, i); }
  end(): void {
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aS']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** Body height and radius (u) the hit's filaments crawl over: a goblin, about. */
const BODY = { r: 0.36, lo: 0.25, hi: 1.45, inset: 0.3 };

class LightningParts implements BeamParts {
  readonly group = new THREE.Group();
  private B = new Bolts();
  constructor(private ctx: BeamPartsCtx) { this.group.add(this.B.mesh); }

  update(f: BeamFrame): void {
    const B = this.B, t = f.age, n = f.n, on = f.on, len = f.len;
    B.begin();
    if (on <= 0.001 || len < 0.05) { B.end(); return; }
    const A: V3 = [f.a.x, f.a.y, f.a.z], E: V3 = [f.b.x, f.b.y, f.b.z];
    const d: V3 = norm([E[0] - A[0], E[1] - A[1], E[2] - A[2]]), [u, v] = across(d);
    const at = (s: number): V3 => add(A, d, s);
    const radial = (th: number): V3 => [u[0] * Math.cos(th) + v[0] * Math.sin(th), u[1] * Math.cos(th) + v[1] * Math.sin(th), u[2] * Math.cos(th) + v[2] * Math.sin(th)];
    const W = 0.015 + 0.002 * n;
    // filaments: split off the core, bow out round it (any side, so the beam has depth) and rejoin it further on
    const slots = 6 + n;
    for (let j = 0; j < slots; j++) {
      beats(t, 7 + 1.2 * n, 0.12, j + 1, 0.1, (sd, k) => {
        const l = Math.min(len, 1.3 + 2.2 * hash(sd + 1)), s0 = hash(sd + 2) < 0.3 ? 0 : hash(sd + 6) * Math.max(0, len - l), th = hash(sd + 3) * 6.2832;
        const r = (0.18 + 0.24 * hash(sd + 4)) * (0.8 + 0.08 * n), segs = Math.max(6, Math.round(l * 9));
        const pts: V3[] = [];
        for (let i = 0; i <= segs; i++) {
          const s = i / segs, h = sd * 3.1 + i * 7.7, mid = i > 0 && i < segs;
          const bow = r * Math.sin(Math.PI * s) * (mid ? 0.35 + 1.3 * hash(h) : 0);
          const ang = th + (mid ? (hash(h + 1) - 0.5) * 1.8 : 0);
          pts.push(add(at(s0 + l * (s + (mid ? (hash(h + 2) - 0.5) * 0.5 / segs : 0))), radial(ang), bow));
        }
        B.line(pts, W, k * on);
        // a fork off it, ending in the air (same beat: still, never wriggling)
        if (hash(sd + 7) < 0.9 && pts.length > 4) {
          const p = pts[1 + Math.floor(hash(sd + 8) * (pts.length - 3))], dir = norm(add(d, radial(th + 0.8 + hash(sd + 9) * 1.4), 1.2));
          B.line(jag(p, add(p, dir, 0.55 + 0.65 * hash(sd + 10)), sd + 70, 0.5, 0.08), W * 0.8, k * on * 0.8);
        }
        // and a second, shorter one on half of them
        if (hash(sd + 12) < 0.5 && pts.length > 6) {
          const p = pts[2 + Math.floor(hash(sd + 13) * (pts.length - 4))], dir = norm(add(d, radial(th - 1.0 - hash(sd + 14)), 1.6));
          B.line(jag(p, add(p, dir, 0.3 + 0.4 * hash(sd + 15)), sd + 90, 0.55, 0.06), W * 0.65, k * on * 0.75);
        }
        // now and then a twin streak running beside it
        if (hash(sd + 5) < 0.3 + 0.03 * n) { const off = radial(th + 1.4); B.line(pts.map((p) => add(p, off, 0.035)), W * 0.7, k * on * 0.6); }
      });
    }
    // small bolts from the beam down to the floor, a branch off each, a splay of crawlers where they land
    const gy = f.groundY;
    beats(t, 3.5 + 0.6 * n, 0.18, 11, 0.1, (sd, k) => {
      const s = (0.25 + 0.65 * hash(sd + 1)) * len, P = at(s), side = (hash(sd + 2) - 0.5) * 2.4, fw = (hash(sd + 3) - 0.3) * 0.8;
      const Q: V3 = [P[0] + u[0] * side + d[0] * fw, gy + 0.02, P[2] + u[2] * side + d[2] * fw];
      const pts = jag(P, Q, sd, 0.32);
      B.line(pts, W * 1.1, k * on);
      const m = pts[Math.floor(pts.length * (0.35 + 0.3 * hash(sd + 4)))];
      B.line(jag(m, [Q[0] + (hash(sd + 5) - 0.5) * 0.9, gy + 0.02, Q[2] + (hash(sd + 6) - 0.5) * 0.9], sd + 9, 0.4), W * 0.7, k * on * 0.7);
      for (let c = 0; c < 3; c++) {
        const a = hash(sd + 10 + c) * 6.2832, rr = 0.15 + 0.25 * hash(sd + 20 + c);
        B.line(jag(Q, [Q[0] + Math.cos(a) * rr, gy + 0.02, Q[2] + Math.sin(a) * rr], sd + 30 + c, 0.5), W * 0.55, k * on * 0.8);
      }
      if (k > 0.9 && f.lights) f.lights.add(Q[0], gy + 0.3, Q[2], 0xc8b8ff, 1.2 * on, 2.5);
    });
    // the staff while it runs: short arcs crackling off the tip, every way
    for (let j = 0; j < 5; j++) {
      beats(t, 15, 0.12, 21 + j, 0.05, (sd, k) => {
        const dir = norm(add(d, radial(hash(sd + 1) * 6.2832), 0.35 + 0.45 * hash(sd + 2)));
        B.line(jag(A, add(A, dir, 0.2 + 0.22 * hash(sd + 4)), sd, 0.5, 0.05), W * 0.8, k * on);
      });
    }
    // the launch: a starburst of forked bolts off the staff in the first quarter second
    if (t < 0.4) {
      for (let j = 0; j < 4; j++) {
        const born = j * 0.07, a = t - born;
        if (a < 0 || a > 0.13) continue;
        const k = a < 0.04 ? 1 : 0.5 * (1 - a / 0.13);
        for (let c = 0; c < 5; c++) {
          const sd = 500 + j * 17 + c * 3 + this.ctx.seed;
          const dir = norm(add(add(d, radial(hash(sd) * 6.2832), 0.5 + 0.9 * hash(sd + 1)), [0, 1, 0], (hash(sd + 2) - 0.5) * 0.6));
          const pts = jag(A, add(A, dir, 0.4 + 0.6 * hash(sd + 3)), sd, 0.45, 0.08);
          B.line(pts, W * 1.2, k);
          const m = pts[Math.floor(pts.length / 2)];
          B.line(jag(m, add(m, norm(add(dir, radial(hash(sd + 4) * 6.2832), 0.8)), 0.35), sd + 7, 0.5, 0.06), W * 0.7, k * 0.7);
        }
      }
    }
    // the hit: filaments crawling over the body, a few thrown back toward the caster, and one grounding to the floor
    if (f.hit && f.hitOn > 0) {
      const ho = f.hitOn, C: V3 = add(E, d, BODY.inset), base = Math.atan2(-d[2], -d[0]);
      const onBody = (th: number, h: number, out = 0): V3 => [C[0] + Math.cos(th) * (BODY.r + out), gy + h, C[2] + Math.sin(th) * (BODY.r + out)];
      for (let j = 0; j < 12 + n; j++) {
        beats(t, 10, 0.16, 31 + j, 0.1, (sd, k) => {
          const th1 = base + (hash(sd + 1) - 0.5) * 3.6, th2 = th1 + (hash(sd + 2) - 0.5) * 3.6;
          const h1 = BODY.lo + (BODY.hi - BODY.lo) * hash(sd + 3), h2 = Math.max(BODY.lo, Math.min(BODY.hi, h1 + (hash(sd + 4) - 0.5) * 1.6));
          // spread over the body (every third one joined to the contact); every other one runs on down to the floor
          const pts: V3[] = [];
          for (let i = 0; i <= 10; i++) { const s = i / 10, h = sd * 2.3 + i * 5.1; pts.push(onBody(th1 + (th2 - th1) * s + (hash(h + 2) - 0.5) * 0.18, h1 + (h2 - h1) * s + (hash(h) - 0.5) * 0.16, 0.03 + 0.06 * hash(h + 1))); }
          if (j % 3 === 0) pts.unshift(E);
          if (j % 2 === 0) { const p = pts[pts.length - 1]; pts.push(...jag(p, [p[0], gy + 0.02, p[2]], sd + 200, 0.25, 0.1).slice(1)); }
          B.line(pts, W * 0.55, k * ho);
        });
      }
      beats(t, 9, 0.1, 41, 0.2, (sd, k) => {
        for (let c = 0; c < 2; c++) {
          const a = base + (hash(sd + c) - 0.5) * 2.4, el = (hash(sd + 5 + c) - 0.4) * 0.8;
          B.line(jag(E, add(E, norm([Math.cos(a), el, Math.sin(a)]), 0.3 + 0.35 * hash(sd + 9 + c)), sd + c * 7, 0.5, 0.06), W * 0.8, k * ho);
        }
      });
      beats(t, 6, 0.13, 51, 0.2, (sd, k) => {
        const th = base + (hash(sd) - 0.5) * 2.5, P = onBody(th, BODY.lo + 0.5 * hash(sd + 1), 0.05);
        B.line(jag(P, [P[0] + Math.cos(th) * 0.5, gy + 0.02, P[2] + Math.sin(th) * 0.5], sd, 0.4), W * 0.8, k * ho);
      });
    }
    B.end();
  }

  dispose(): void { this.B.dispose(); }
}

export const LIGHTNING_BEAM: BeamLookDef = {
  name: 'lightning',
  built: true,
  // Lightning's card: white cores in a pale lavender glow, a deeper violet for charged air; sparks fall fast and die quick
  pal: {
    spH: [1.4, 1.35, 1.5], spC: [0.35, 0.22, 0.7],
    fl: [[0.1, 0.06, 0.3], [0.55, 0.42, 0.85], [1.0, 0.95, 1.2], [1.4, 1.4, 1.5], [0.4, 0.3, 0.75]],
    floor: [0, 0, 0], star: 0, grav: 4, shedLife: 0.22, shedK: 0.6, light: [0xd0c4ff, 0xb8a8ff], launch: 0.8,
  },
  line: LINE,
  parts: (ctx) => new LightningParts(ctx),
};
