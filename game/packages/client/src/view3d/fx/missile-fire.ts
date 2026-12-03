/**
 * The Fireball (Earth's missile carrying Fire): a fireball, not a rock on fire. Earth gives the shape (a heavy ball the
 * sim's rock's size, flying dead straight and fast); Fire gives all of the material (spell-look.md ## Fire). Spec and
 * rounds: docs/reference/spell-critiques/2026-12-02-fireball.md.
 *
 * - **Flight:** a bright compact head and a tail that starts as wide as the head and tapers to nothing behind, the
 *   flames tearing backward off it (never rising), the tail hanging a moment where the ball passed.
 * - **Charge:** the ball growing and churning at the staff (ChargeRec).
 * - **Impact:** the ball's mass washes ON the way it flew (a body, the floor at max range, or a body a charged ball goes
 *   through), never a round stamp; then smoke and embers carried on, gone in about 1.5 s (no scorch: see aftermath()).
 *   The splash (MissileRec.rings, the sim's three zones) is drawn as ONE blast, not three rings: dense and white-hot on
 *   the end, thinning outward through the reduced zone into a thin sheet of heat, licks and embers that die about the
 *   outer ring's edge, so its visible reach is the sim's (knob `rings` draws the zones for checking).
 *
 * By `mode` (the structure, knob `3d.missile.fire.mode`):
 * 0. a ray-marched burning gas volume (Fire's gas, as fire-wave.ts and beam-fire.ts) shaped as a comet head and a
 *    tapering tail, its noise fixed in the world so the head churns through it and the tail tears where it passed;
 * 1. a molten core (dark crust, glowing seams) wrapped in Fire's painted flipbook flames streaming back, sparks and smoke;
 * 2. a white-hot head trailing torn molten strands (as the Flame arc's molten gold), sparks, an afterimage;
 * 3. (the default) mode 0's gas comet and its thin smoke wake, with mode 1's painted flames as see-through tongues torn
 *    off it (no core); the hit's flames are long streaks carried on down the line.
 *
 * Everything is a pure function of (td, the records): rollback and frozen frames draw the same.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { ChargeRec, MissileLook, MissileRec } from './missile-look';
import { hash, type V3 } from './lightning';
import { knobUniforms } from './knobs3d';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { HASH, NOISE, RAMPS } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

const K = knobUniforms('3d.missile.fire', {
  uKMode: [3, { min: 0, max: 3, step: 1, help: 'the structure: 0 a ray-marched gas comet, 1 a molten core in streaming flipbook flames, 2 a white-hot head trailing molten strands, 3 a gas head trailing streaming flipbook flames' }],
  uKSize: [1, { min: 0.5, max: 1.6, help: 'the head against the sim rock\'s radius' }],
  uKTail: [1, { min: 0.3, max: 2.5, help: 'the tail\'s length' }],
  uKWash: [1, { min: 0.3, max: 2.5, help: 'how far the impact washes on the way the ball flew' }],
  uKLight: [1, { min: 0, max: 3, help: 'the warm light of the ball and its hit' }],
  uKRings: [0, { min: 0, max: 1, step: 1, help: 'debug: draw the sim\'s three splash rings on the floor after the hit' }],
});

const G = 9.8;
/** Gas meshes (mode 0): one per ball in flight, ending or charging. */
const MAX_VOL = 8;

// ---- mode 0: the gas volume ------------------------------------------------------------------------------------------

const VOL_VERT = /* glsl */ `
uniform vec3 uP, uDir, uSide, uLo, uHi;
out vec3 vWorld;
void main() {
  vec3 l = mix(uLo, uHi, position * 0.5 + 0.5);
  vec3 wp = uP + uDir * l.x + vec3(0.0, l.y, 0.0) + uSide * l.z;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const STEPS = 40;

const VOL_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
uniform vec3 uP, uDir, uSide, uLo, uHi;
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
// uImp: s since it ended (-1 in flight); uChg: the charge 0..1 (-1 not charging); uWash: how far the hit washes on (u)
// uSpl: the reduced ring's radius (the gas splash, centred 0.3 of it on); uR1: the impact ring's (the blast core, on the end)
uniform float uClock, uR, uTail, uImp, uChg, uFloorY, uWash, uSalt, uFlown, uSmokeK, uSpl, uR1, uR3;
// the head's half-lengths against its radius: in front, behind, across (stretched in flight, squashed at launch and hit)
uniform vec3 uHS;
// bursts where a charged ball went through a body: (u along the frame, z across, s since, 1 if set)
uniform vec4 uT0, uT1;
in vec3 vWorld;
out vec4 fxColor;
vec3 gasRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(2.1, 1.35, 0.35), c1 = vec3(1.7, 0.62, 0.05), c2 = vec3(1.1, 0.22, 0.015), c3 = vec3(0.35, 0.025, 0.004), c4 = vec3(0.025, 0.004, 0.002);
  if (h < 0.2) return mix(c0, c1, h / 0.2);
  if (h < 0.45) return mix(c1, c2, (h - 0.2) / 0.25);
  if (h < 0.7) return mix(c2, c3, (h - 0.45) / 0.25);
  return mix(c3, c4, (h - 0.7) / 0.3);
}
// where the head's mass is (frame units) at impact time i: the blast core stays on the end, pushed on only a little
vec3 headC(float i) { return vec3(0.4 * max(uR1, 0.3 * uSpl) * (1.0 - exp(-i / 0.08)), 0.25 * i * i, 0.0); }
float burst(vec3 l, vec4 T, float R) {
  if (T.w < 0.5 || T.z > 0.6) return -3.0;
  float s = T.z;
  vec3 c = vec3(T.x + 0.6 * uWash * (1.0 - exp(-s / 0.1)), 0.15 * s, T.y);
  float Rb = R * (0.7 + 2.2 * min(s, 0.3));
  return (1.0 - length((l - c) / vec3(Rb * 1.6, Rb, Rb * 1.25))) * 1.2 - 2.6 * smoothstep(0.1, 0.5, s);
}
// the splash's reduced ring (radius uSpl, centred 0.3 of it on along the line): fire laid low over the whole disc behind
// a front that runs on from the end to its far edge, its leading edge a taller jet, the whole gone to soot by 0.75 s
float gSpl = 0.0, gF = 0.0, gRr = 9.0;
float splashB(vec3 l, float yF) {
  if (uImp < 0.0 || uSpl <= 0.0) return -3.0;
  float i = uImp, Rs = uSpl;
  float rr = length(vec2(l.x - 0.3 * Rs, l.z)) / Rs;
  gF = Rs * (-0.5 + 1.9 * (1.0 - exp(-i / 0.09)));
  // the front is an arc, its middle (on the line) leading
  float zq = l.z / Rs, dx = l.x - gF + 0.45 * Rs * zq * zq;
  float laid = smoothstep(0.25 * Rs, -0.2 * Rs, dx);
  float crest = exp(-dx * dx / (0.06 * Rs * Rs)) * (1.0 - smoothstep(0.12, 0.4, i));
  float H = (0.28 + 0.1 * Rs) + (0.4 + 0.12 * Rs) * crest;
  gRr = rr;
  // densest on the end, thinning smoothly outward into the outer ring's heat (no edge of its own: one blast, its only
  // edge the outer ring's)
  return min((1.0 - rr) * 1.3, (1.0 - yF / H) * 3.0) + 0.3 * crest + 0.5 * clamp(l.x / Rs, -0.5, 1.0) - 0.4 - 3.0 * (1.0 - laid) - 2.6 * smoothstep(0.2, 0.62, i);
}
// the outer ring (radius uR3, centred 0.3 of it on; Burning only): a thin, low sheet of heat racing out behind a front
// faster than the reduced ring's, stopping hard on the ring's edge, gone by half a second
float gOut = 0.0;
float outerB(vec3 l, float yF) {
  if (uImp < 0.0 || uR3 <= uSpl + 0.05) return -3.0;
  float i = uImp, R3 = uR3;
  float rr = length(vec2(l.x - 0.3 * R3, l.z)) / R3;
  // the front runs out from the end all round (it reaches the near edge as the far one), its middle leading a little
  float ang = atan(l.z, l.x), reach = 1.0 - exp(-i / 0.08);
  float rE = length(l.xz), far = 0.3 * R3 * cos(ang) + sqrt(max(0.0, R3 * R3 - 0.09 * R3 * R3 * sin(ang) * sin(ang)));
  float laid = smoothstep(0.08, -0.05, rE / max(far, 0.01) - reach * 1.05);
  // thinning outward to the edge, where the noise tears it ragged about the ring
  return min(min((1.0 - rr) * 9.0, 0.3 + 0.8 * (1.0 - rr)), (1.0 - yF / (0.18 + 0.03 * R3)) * 1.2) * 0.75 - 0.05 - 3.0 * (1.0 - laid) - 2.5 * smoothstep(0.3, 0.65, i);
}
// density (0..) and heat (0 hottest .. 1 out) at l (the ball's frame: x along its flight from the head, y up, z across)
float gSoot = 0.0;
vec2 gas(vec3 l, vec3 w) {
  gSoot = 0.0; gSpl = 0.0; gOut = 0.0; gRr = 9.0;
  float R = uR, base, s = 0.0, imp = max(uImp, 0.0), hit = step(0.0, uImp), tear;
  vec3 np;
  if (uChg >= 0.0) {
    float Rc = R * (0.35 + 0.65 * uChg);
    base = (1.0 - length(l) / Rc) * 1.3;
    // churning in place: the noise turns round the ball and is drawn into it
    float a = uClock * 5.0, ca = cos(a), sa = sin(a);
    vec3 q = vec3(ca * l.x - sa * l.z, l.y, sa * l.x + ca * l.z);
    np = q * (3.2 / max(Rc, 0.2)) * 0.6 + vec3(0.0, 0.0, uClock * 1.5);
    tear = 1.4;
  } else {
    // the head: a ball, blunt in front; on the hit it blasts out over the impact ring and a little past (a dense mass of
    // fire, white-hot at first, bigger with the splash), swelling as it burns out
    float k = smoothstep(0.0, 0.05, imp) * hit;
    float Ri = mix(R, max(max(uR1, R), 0.3 * uSpl), k) * (1.0 + 1.2 * min(imp, 0.3));
    vec3 hl = (l - headC(imp)) / vec3(Ri * mix(l.x > 0.0 ? uHS.x : uHS.y, 1.15, k), Ri * mix(uHS.z, 0.75, k), Ri * mix(uHS.z, 1.05, k));
    float head = (1.0 - length(hl)) * mix(1.05, 1.5, k) - 2.8 * smoothstep(0.2, 0.5, imp);
    // the tail: as wide as the head where it leaves it, tapering to nothing, wearing away once the ball has hit
    s = clamp(-l.x / max(uTail, 0.05), 0.0, 1.0);
    float rt = R * (1.05 * pow(1.0 - s, 1.2) + 0.03);
    float tail = l.x > 0.0 ? -3.0 : (1.0 - length(l.yz) / rt) - 1.4 * smoothstep(0.55, 1.0, s) - 3.0 * step(uTail, -l.x) - 3.2 * smoothstep(0.0, 0.3, imp);
    // a thin ribbon of smoke peeling off the tail's back half, dark against the sand, never further back than the staff
    float ss = -l.x / max(uTail, 0.05);
    float smoke = l.x > 0.0 ? -3.0 : (1.0 - length(l.yz) / (R * (0.3 + 0.25 * ss))) * 0.55 - 2.5 * (1.0 - smoothstep(0.5, 0.95, ss)) - 2.5 * smoothstep(1.2, 1.7, ss) - 3.0 * step(uFlown, -l.x) - 3.0 * smoothstep(0.0, 0.5, imp) - 4.0 * (1.0 - uSmokeK);
    base = max(max(head, tail), max(burst(l, uT0, R), burst(l, uT1, R)));
    // the splash: the body and the outer reach met softly (a smooth max); gOut 0 in the body .. 1 out in the reach
    float spl = splashB(l, w.y - uFloorY), outr = outerB(l, w.y - uFloorY);
    float sb = max(spl, outr) + 0.12 * exp(-abs(spl - outr) * 8.0);
    if (sb > base) { base = sb; gSpl = 1.0; gOut = max(smoothstep(0.55, 1.15, gRr), smoothstep(-0.15, 0.15, outr - spl)); }
    gSoot = smoothstep(-0.1, 0.15, smoke - base);
    base = max(base, smoke);
    // the noise is fixed in the world (the head churns through it, the tail tears where the ball passed), turning slowly
    // sideways, never up
    // stretched along the line, so the gas tears into tongues pointing back
    np = gSpl > 0.5
      // the splash: streaks drawn out along the line, flowing on
      ? vec3((l.x + uFlown) * 0.5 - uClock * 2.5, l.y * 3.0, l.z * 5.0) + uSalt
      : vec3((l.x + uFlown) * 1.4, l.y * 3.4, l.z * 3.4) + vec3(0.0, 0.0, -uClock * 0.7) + uSalt;
    tear = gSpl > 0.5 ? 2.2 : mix(1.0, 2.6, s) + 1.0 * k + 0.6 * gSoot;
  }
  if (base < -0.7) return vec2(0.0, 1.0);
  // the warp boils fast (the head churns frame to frame) while the gas it moves stays where the ball passed
  vec3 wq = np * 0.55 + 2.3 + vec3(uClock * 5.0, uClock * 3.3, -uClock * 4.2);
  np += (vec3(vnoise3(wq), vnoise3(wq + 4.7), vnoise3(wq + 9.1)) - 0.5) * 1.8;
  float n = fbm3(np * 1.4);
  float d = base + (n - 0.5) * tear;
  if (d <= 0.0) return vec2(0.0, 1.0);
  float heat = 1.0 - 0.85 * clamp(d * 1.6, 0.0, 1.0) + (uChg >= 0.0 ? 0.1 : 0.0) + 0.55 * s + 1.1 * smoothstep(0.1, 0.4, imp) + 1.2 * gSoot;
  // the splash: hottest at its running front, cooling behind it and with time to a smear of soot
  // (kept off the near-black end of the ramp until it dies, so its thin edges never read as a brown fringe)
  if (gSpl > 0.5) {
    float hb = min(1.0 - 0.85 * clamp(d * 1.6, 0.0, 1.0) + 0.6 * smoothstep(0.05, 0.6, imp) + 0.35 * clamp((gF - l.x) / (1.6 * uSpl), 0.0, 1.0), 0.5 + 0.25 * smoothstep(0.3, 0.6, imp));
    heat = mix(hb, 0.32 + 0.3 * smoothstep(0.05, 0.45, imp) + 0.15 * (1.0 - clamp(d * 3.0, 0.0, 1.0)), gOut);
  }
  // the gas peaks at orange: the white-hot is the heart's own glow, so it stays saturated on pale sand
  return vec2(d, max(heat, 0.2));
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec3 lo = vec3(dot(ro - uP, uDir), ro.y - uP.y, dot(ro - uP, uSide)), ld = vec3(dot(rd, uDir), rd.y, dot(rd, uSide));
  vec3 inv = 1.0 / ld, t0 = (uLo - lo) * inv, t1 = (uHi - lo) * inv, tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  float sceneT = scene / max(dot(rd, fwd), 1e-3);
  // on the hit, look a little past the body, so the wash wraps round it
  tOut = min(tOut, sceneT + 0.4 * step(0.0, uImp));
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${STEPS}.0;
  float t = tIn + dt * rnd(dot(floor(gl_FragCoord.xy), vec2(1.0, 517.0)), 3.0 + fract(uClock * 7.0));
  vec3 colr = vec3(0.0); float acc = 0.0, glow = 0.0;
  float imp = max(uImp, 0.0);
  vec3 hc = uChg >= 0.0 ? vec3(0.0) : headC(imp);
  // on the hit the white-hot heart flashes out over the impact ring and is gone in a tenth of a second
  float coreR = uChg >= 0.0 ? uR * (0.2 + 0.15 * uChg) : mix(uR * 0.32, max(uR1, uR) * 0.6, smoothstep(0.0, 0.04, imp));
  float coreK = uChg >= 0.0 ? 0.6 + 0.4 * uChg : exp(-imp / 0.06);
  for (int i = 0; i < ${STEPS}; i++) {
    vec3 l = lo + ld * t, w = ro + rd * t;
    if (w.y > uFloorY) {
      // the white-hot heart, its own glow seen through the flame round it
      vec3 cq = l - hc; cq.x *= l.x > hc.x ? 1.25 / uHS.x : 0.8 / uHS.y; cq.yz /= uHS.z;
      glow += (1.0 - 0.5 * acc) * exp(-dot(cq, cq) / (coreR * coreR)) * coreK * dt * 9.0;
      vec2 g = gas(l, w);
      if (g.x > 0.0) {
        // (smoke is thin: it darkens the sand, never blocks it)
        // (the outer ring's heat is thinnest: the sand shows through it)
        float a = 1.0 - exp(-g.x * mix(mix(mix(14.0, 8.0, gSpl), 3.5, gOut), 4.0, gSoot) * dt);
        vec3 em = gasRamp(g.y) * smoothstep(0.1, 0.45, g.x);
        colr += (1.0 - acc) * a * em;
        acc += (1.0 - acc) * a;
        if (acc > 0.98) break;
      }
    }
    t += dt;
  }
  glow = min(glow, 1.0);
  colr += glow * (uChg >= 0.0 ? vec3(1.8, 0.8, 0.15) : vec3(1.7, 1.15, 0.45));
  acc = max(acc, min(glow, 1.0));
  if (acc < 0.004) discard;
  fxColor = vec4(colr, min(acc, 1.0));
}`;

class GasBall {
  readonly mesh: THREE.Mesh;
  readonly u = {
    ...FX_U,
    uP: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uSide: { value: new THREE.Vector3(0, 0, 1) },
    uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() },
    uClock: { value: 0 }, uR: { value: 0.3 }, uTail: { value: 1 }, uImp: { value: -1 }, uChg: { value: -1 }, uFloorY: { value: 0 }, uWash: { value: 1 }, uSalt: { value: 0 }, uFlown: { value: 0 }, uSmokeK: { value: 1 },
    uSpl: { value: 0 }, uR1: { value: 0.5 }, uR3: { value: 0 }, uHS: { value: new THREE.Vector3(1, 1, 1) },
    uT0: { value: new THREE.Vector4() }, uT1: { value: new THREE.Vector4() }, uSeed: { value: 0 },
  };
  constructor() {
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, side: THREE.BackSide }));
    m.depthTest = false;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
    this.mesh.name = 'missile.fire.gas';
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

// ---- the pieces (modes 1 and 2, and every mode's embers; the floor scorch kind is unused) ----------------------------------------------------

/** Kinds of piece (aX.x). SCORCH lies flat on the floor. */
const P = { glow: 0, strand: 1, sheet: 2, smoke: 3, crust: 4, scorch: 5, spark: 6 } as const;
const LAYERS = 6;
const L_FLOOR = 0, L_SMOKE = 1, L_FLAME = 2, L_CORE = 3, L_GLOW = 4, L_SPARK = 5;
const CAP = 1500;
const FLOATS = 14;

const PVERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC; in vec4 aW, aX;
out float vAlong, vAcross, vLen, vHalf, vViewZ;
out vec4 vW, vX; out vec3 vWp;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float H = aW.x;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along, side;
  if (abs(aX.x - 5.0) < 0.5) side = normalize(vec3(-dir.z, 0.0, dir.x));
  else { side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0); }
  vec3 wp = p + side * aC.y * H;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = H; vViewZ = mv.z; vW = aW; vX = aX; vWp = wp;
  gl_Position = projectionMatrix * mv;
}`;

const PFRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uT;
uniform sampler2D uBurn, uSmoke;
${HASH}
${NOISE}
${RAMPS}
${SHEET_GLSL}
in float vAlong, vAcross, vLen, vHalf, vViewZ;
in vec4 vW, vX; in vec3 vWp;
out vec4 fxColor;
void main() {
  float kind = vX.x, age = vX.y, heat = vX.z, ex = vX.w;
  float k = vW.y, seed = vW.w, H = vHalf;
  vec4 c = vec4(0.0);
  if (kind > 1.5 && kind < 3.5) {
    // a painted flame (or smoke) laid along the piece: its base at the front (a), its tips trailing back to b
    vec2 q = vec2(vAcross / H * 0.5 + 0.5, clamp((vAlong + H) / (vLen + 2.0 * H), 0.0, 1.0));
    if (fract(seed * 0.618) > 0.5) q.x = 1.0 - q.x;
    float fade = smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.7, 1.0, age));
    if (kind < 2.5) {
      vec3 t = flipbook(uBurn, q, floor(fract(seed * 0.37) * 3.0), age, 8.0, 3.0).rgb;
      float lum = max(t.r, max(t.g, t.b)), m = smoothstep(0.03, 0.3, lum);
      vec3 col = t * mix(vec3(2.3, 1.8, 1.3), vec3(1.0, 0.8, 0.7), heat);
      float a = m * fade * 0.72 * k;
      c = vec4(col * a, a);
    } else {
      float lum = flipbook(uSmoke, q, 0.0, age, 4.0, 1.0).r, m = smoothstep(0.03, 0.7, lum);
      vec3 col = mix(vec3(0.012, 0.009, 0.008), vec3(0.06, 0.045, 0.04), smoothstep(0.4, 0.95, lum));
      float a = m * 0.42 * fade * k;
      c = vec4(col * a, a);
    }
  } else {
    float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
    float r = length(vec2(vAcross, o)), s = r / H;
    if (s >= 1.0) discard;
    if (kind < 0.5) {
      // a soft glow: heat's colour, ex the share that covers (alpha), the rest added light
      float g = max(0.0, (exp(-s * s * 3.0) - 0.05) / 0.95);
      c.rgb = fireRamp(heat) * g * k;
      c.a = g * ex * k;
    } else if (kind < 1.5) {
      // a molten strand: a hot core (half-width ex) in a glow cooling outward
      float core = ex > 0.0 ? exp(-(r / ex) * (r / ex) * 1.6) : 0.0;
      float g = max(0.0, (exp(-s * s * 2.4) - 0.09) / 0.91);
      float shim = 0.8 + 0.4 * vnoise3(vec3(vWp * 6.0 + uT * 9.0));
      vec3 edge = mix(fireRamp(0.35 + 0.5 * heat), vec3(0.25, 0.03, 0.005), smoothstep(0.3, 0.9, s));
      c.rgb = (fireRamp(heat * 0.8) * core * 1.2 + edge * g * 0.8) * shim * k;
      c.a = min(1.0, core * 0.7 + g * 0.7) * k;
    } else if (kind < 4.5) {
      // the molten core: a ball seen face on, a dark crust broken by glowing seams, turning with the flight (age)
      vec2 uv = vec2(vAlong, vAcross) / H;
      float z = sqrt(max(0.0, 1.0 - dot(uv, uv)));
      vec3 p = vec3(uv, z);
      float a1 = age, ca = cos(a1), sa = sin(a1);
      p = vec3(p.x, ca * p.y - sa * p.z, sa * p.y + ca * p.z);
      float ridge = 1.0 - abs(2.0 * fbm3(p * 2.6 + seed * 0.13) - 1.0);
      float seam = smoothstep(0.8, 0.96, ridge);
      vec3 crust = mix(vec3(0.06, 0.03, 0.02), vec3(0.22, 0.06, 0.02), pow(1.0 - z, 2.0));
      vec3 molten = fireRamp(0.22 + 0.5 * (1.0 - seam) + 0.3 * heat);
      float melt = clamp(seam + 0.25 * (1.0 - heat) * (1.0 - z), 0.0, 1.0);
      c.rgb = mix(crust, molten, melt) * k + fireRamp(0.3) * pow(1.0 - z, 3.0) * 0.8 * k;
      c.a = k * smoothstep(1.0, 0.92, s);
    } else if (kind < 5.5) {
      // the scorch: an uneven soot streak on the floor, embers glowing in it as it cools
      float n = fbm3(vec3(vWp.x * 3.0, seed * 0.17, vWp.z * 3.0));
      float m = (1.0 - smoothstep(0.25, 1.0, s + 0.35 * (n - 0.5)));
      float a = m * 0.55 * k;
      float emb = smoothstep(0.62, 0.8, n) * m * (1.0 - smoothstep(0.0, 0.8, age));
      c = vec4(vec3(0.02, 0.012, 0.01) * a + fireRamp(0.55) * emb * 0.8 * k, a);
      fxColor = c; return;
    } else {
      // a spark: a fine streak, brightest at its head
      float v = vLen > 1e-4 ? clamp(vAlong / vLen, 0.0, 1.0) : 1.0;
      float head = 0.35 + 0.65 * v * v;
      float g = exp(-s * s * 5.0), rim = exp(-s * s * 2.0);
      c.rgb = (fireRamp(heat) * g * 1.6 + vec3(0.45, 0.07, 0.01) * (rim - g)) * head * k;
      c.a = rim * 0.85 * head * k;
    }
  }
  if (c.a < 0.003 && c.r + c.g + c.b < 0.003) discard;
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  fxColor = c * clamp((scene + vViewZ) / 0.25, 0.0, 1.0);
}`;

class Pieces {
  readonly mesh: THREE.Mesh;
  readonly u: { uT: THREE.IUniform<number> };
  private a = new Float32Array(CAP * LAYERS * 4 * 3); private b = new Float32Array(CAP * LAYERS * 4 * 3);
  private w = new Float32Array(CAP * LAYERS * 4 * 4); private x = new Float32Array(CAP * LAYERS * 4 * 4);
  private lay = Array.from({ length: LAYERS }, () => new Float32Array(CAP * FLOATS));
  private cnt = new Array<number>(LAYERS).fill(0);
  constructor() {
    const N = CAP * LAYERS, g = new THREE.BufferGeometry(), c = new Float32Array(N * 4 * 2), idx = new Uint32Array(N * 6);
    for (let i = 0; i < N; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aW', new THREE.BufferAttribute(this.w, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aX', new THREE.BufferAttribute(this.x, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.u = { uT: { value: 0 } };
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...this.u, uSeed: { value: 0 }, uBurn: { value: FIRE_TEX.burn }, uSmoke: { value: FIRE_TEX.smokeburn } }, vertexShader: PVERT, fragmentShader: PFRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.name = 'missile.fire';
  }
  begin(): void { this.cnt.fill(0); }
  /** One piece: p to q (a dot if they meet), `half` its half-width, `k` its strength. */
  seg(layer: number, p: V3, q: V3, half: number, k: number, seed: number, kind: number, age: number, heat: number, ex: number): void {
    const n = this.cnt[layer];
    if (n >= CAP || k <= 0.003 || half <= 0) return;
    this.lay[layer].set([p[0], p[1], p[2], q[0], q[1], q[2], half, k, 0, seed % 1000, kind, age, heat, ex], n * FLOATS);
    this.cnt[layer] = n + 1;
  }
  end(): void {
    let o = 0;
    for (let l = 0; l < LAYERS; l++) {
      const src = this.lay[l];
      for (let i = 0; i < this.cnt[l]; i++, o++) {
        const f = i * FLOATS;
        for (let v = 0; v < 4; v++) {
          const j = o * 4 + v;
          this.a.set(src.subarray(f, f + 3), j * 3); this.b.set(src.subarray(f + 3, f + 6), j * 3);
          this.w.set(src.subarray(f + 6, f + 10), j * 4); this.x.set(src.subarray(f + 10, f + 14), j * 4);
        }
      }
    }
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aW', 'aX']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, o * 6);
    this.mesh.visible = o > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const smooth = (e0: number, e1: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const add = (p: V3, d: V3, s: number): V3 => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];

/** A ball's frame and timing at one moment. */
interface Ball {
  r: MissileRec; n: number; R: number; sp: number; dir: V3; side: V3;
  /** s since it left; s it flew (to the end, or now); s since it ended (-1 in flight). */
  tau: number; fl: number; imp: number;
  head: V3; end: V3; tail: number;
  /** The splash's rings (outer radii, u): the impact on the end; the reduced and the element-only centred 0.3 of their own on. */
  rg: [number, number, number];
}

/** Rock r's three splash rings (the sim's, MissileRec.rings), or rings made from its outer radius if the record has none. */
export function ringsOf(r: MissileRec): [number, number, number] {
  if (r.rings && r.rings[2] > 0) return r.rings;
  const o = r.splash > 0 ? r.splash : 1.4 + 0.3 * Math.max(0, r.n - 2);
  return [Math.min(0.5, 0.4 * o), 0.7 * o, o];
}

export class Fireball implements MissileLook {
  readonly group = new THREE.Group();
  readonly after = 1.8;
  private B = new Pieces();
  private vols: GasBall[] = [];
  private jolt = new THREE.Vector3();
  private hits: { t: number; n: number; ux: number; uz: number }[] = [];

  constructor(private heightAt: HeightAt) {
    this.group.add(this.B.mesh);
    for (let i = 0; i < MAX_VOL; i++) { const v = new GasBall(); this.vols.push(v); this.group.add(v.mesh); }
  }

  /** Where rock r is at s into its flight. */
  private at(r: MissileRec, s: number): V3 {
    const x = r.x0 + r.vx * s, z = r.z0 + r.vz * s;
    return [x, this.heightAt(x, z) + r.y, z];
  }

  update(td: number, rocks: readonly MissileRec[], charges: readonly ChargeRec[], lights: SpellLights | null): void {
    const mode = Math.round(K.k.uKMode.v);
    this.B.begin(); this.B.u.uT.value = td;
    this.hits.length = 0;
    let vi = 0;
    for (const r of rocks) {
      const tau = td - r.t0;
      if (tau < 0) continue;
      const tEnd = r.end - r.t0, fl = Math.min(tau, tEnd), imp = r.end === Infinity ? -1 : td - r.end;
      if (imp > this.after) continue;
      const sp = Math.hypot(r.vx, r.vz) || 1, dir: V3 = [r.vx / sp, 0, r.vz / sp], side: V3 = [-dir[2], 0, dir[0]];
      const n = r.n, R = r.r * 0.9 * K.k.uKSize.v;
      const head = this.at(r, fl);
      // the classic tail, long (every rock flies at the sim's one speed, so its length is set here, not by the speed)
      const tail = Math.min(sp * fl, (2.0 + 1.0 * n) * K.k.uKTail.v);
      const rg = ringsOf(r);
      const b: Ball = { r, n, R, sp, dir, side, tau, fl, imp, head, end: head, tail, rg };
      if (imp >= 0) this.hits.push({ t: r.end, n: rg[2], ux: dir[0], uz: dir[2] });
      if (mode === 0) { if (vi < MAX_VOL) this.gasBall(this.vols[vi++], b, td); this.flightSparks(b, 0.9); }
      else if (mode === 1) this.sheetBall(b, true);
      else if (mode === 3) { if (vi < MAX_VOL) this.gasBall(this.vols[vi++], b, td); this.sheetBall(b, false); }
      else this.strandBall(b, td);
      if (imp >= 0) this.aftermath(b, mode);
      if (imp >= 0 && K.k.uKRings.v > 0.5) this.ringLines(b);
      // warm light riding with the ball, and a flash on the hit
      const Lk = K.k.uKLight.v;
      if (imp < 0) lights?.add(head[0], head[1], head[2], 0xff7a2a, (2 + 3 * n) * Lk, 3 + 0.9 * n);
      else if (imp < 0.8) {
        // the blast's white flash on the impact ring, then the warm light of the splash over the outer ring
        const [r1, r2, r3] = rg, f = add(head, dir, 0.3 * r2);
        if (imp < 0.3) lights?.add(head[0], head[1], head[2], 0xffd08a, (10 + 14 * r1) * Math.exp(-imp / 0.06) * Lk, r1 + 2);
        lights?.add(f[0], f[1], f[2], 0xff9a40, (6 + 3 * r3) * Math.exp(-imp / 0.25) * Lk, r3 + 1.5);
      }
    }
    for (const c of charges) {
      const dir: V3 = [c.ax, 0, c.az], R = c.r * 0.9 * K.k.uKSize.v, p: V3 = [c.x, c.y, c.z];
      if (mode === 0 || mode === 3) { if (vi < MAX_VOL) this.gasCharge(this.vols[vi++], p, dir, R, c, td); this.chargeSparks(p, R, c, td); }
      else this.chargeBall(p, dir, R, c, td, mode);
      lights?.add(c.x, c.y, c.z, 0xff8a30, (1 + 4 * c.k) * K.k.uKLight.v, 3);
    }
    for (let i = vi; i < MAX_VOL; i++) this.vols[i].mesh.visible = false;
    this.B.end();
  }

  /** Debug (knob rings): the sim's three rings as lines on the floor, white, orange, red. */
  private ringLines(b: Ball): void {
    const { r, head, dir } = b, fy = this.heightAt(head[0], head[2]) + 0.04;
    b.rg.forEach((rad, i) => {
      const c = add(head, dir, i === 0 ? 0 : 0.3 * rad), M = 64;
      for (let s = 0; s < M; s++) {
        const a0 = (s / M) * 6.2832, a1 = ((s + 1) / M) * 6.2832;
        this.B.seg(L_SPARK, [c[0] + Math.cos(a0) * rad, fy, c[2] + Math.sin(a0) * rad], [c[0] + Math.cos(a1) * rad, fy, c[2] + Math.sin(a1) * rad], 0.07, 1, r.seed + i * 100 + s, P.spark, 0, 0, 0);
      }
    });
  }

  // ---- mode 0 ----

  /** The gas comet; `tailK` < 1 keeps only a stub of its tail and no smoke (mode 3: the flipbooks are the tail). */
  private gasBall(v: GasBall, b: Ball, td: number, tailK = 1): void {
    const u = v.u, { R, imp, head, dir, side, r } = b;
    u.uSmokeK.value = tailK < 1 ? 0 : 1;
    const [r1, Rs, r3] = b.rg, wash = 0.8 * Rs * K.k.uKWash.v;
    u.uSpl.value = Rs; u.uR1.value = r1; u.uR3.value = r3;
    // squash and stretch (front, back, across against the radius): squashed as it leaves the charge, drawn out in flight,
    // flattened against what it hits for the moment before it breaks
    if (imp >= 0) u.uHS.value.set(0.55, 0.85, 1.3);
    else { const k = smooth(0, 0.07, b.tau); u.uHS.value.set(0.8 + 0.15 * k, 0.8 + 0.9 * k, 1.18 - 0.3 * k); }
    u.uFlown.value = b.fl * b.sp;
    u.uP.value.set(head[0], head[1], head[2]); u.uDir.value.set(dir[0], 0, dir[2]); u.uSide.value.set(side[0], 0, side[2]);
    u.uR.value = R; u.uTail.value = Math.max(0.05, b.tail * tailK); u.uImp.value = imp; u.uChg.value = -1; u.uClock.value = td; u.uWash.value = wash;
    u.uSalt.value = (r.seed % 97) * 0.37; u.uSeed.value = r.seed % 997;
    const fy = this.heightAt(head[0], head[2]);
    u.uFloorY.value = fy + 0.02;
    let lox = -(Math.min(b.tail * 1.7, b.fl * b.sp) + R * 1.3);
    const T = [u.uT0.value, u.uT1.value];
    for (let i = 0; i < 2; i++) {
      const h = r.through[i];
      if (!h) { T[i].set(0, 0, 0, 0); continue; }
      const dx = h.x - head[0], dz = h.z - head[2], ua = dx * dir[0] + dz * dir[2], za = dx * side[0] + dz * side[2];
      T[i].set(ua, za, td - h.t, 1);
      lox = Math.min(lox, ua - R * 2);
    }
    const hit = imp >= 0;
    // on the hit the box holds every ring (until the outer ring's heat is gone)
    const Ro = imp < 0.6 ? Math.max(Rs, r3) : Rs;
    if (hit) lox = Math.min(lox, -0.75 * Ro - R, -1.2 * r1 - R);
    const zw = hit ? Math.max(R * 3.6, Ro * 1.06, r1 * 1.3) : R * 2.2;
    u.uLo.value.set(lox, fy - head[1], -zw);
    u.uHi.value.set(hit ? Math.max(1.4 * Ro + R, 1.6 * r1 + R) : R * 2.0, R * 2.2 + (hit ? 0.8 + r1 : 0), zw);
    v.mesh.visible = imp < 1.1;
  }

  private gasCharge(v: GasBall, p: V3, dir: V3, R: number, c: ChargeRec, td: number): void {
    const u = v.u;
    u.uP.value.set(p[0], p[1], p[2]); u.uDir.value.set(dir[0], 0, dir[2]); u.uSide.value.set(-dir[2], 0, dir[0]);
    u.uR.value = R; u.uTail.value = 0.05; u.uImp.value = -1; u.uChg.value = c.k; u.uClock.value = td; u.uSalt.value = c.seat * 3.1;
    u.uSpl.value = 0; u.uHS.value.set(1, 1, 1);
    u.uT0.value.set(0, 0, 0, 0); u.uT1.value.set(0, 0, 0, 0);
    const fy = this.heightAt(p[0], p[2]);
    u.uFloorY.value = fy + 0.02;
    u.uLo.value.set(-R * 1.4, Math.max(fy - p[1], -R * 1.4), -R * 1.4); u.uHi.value.set(R * 1.4, R * 1.6, R * 1.4);
    v.mesh.visible = true;
  }

  // ---- mode 1 ----

  /** Mode 1 (with its molten core) and mode 3's tail (without). */
  private sheetBall(b: Ball, core: boolean): void {
    const { r, n, R, sp, dir, side, tau, fl, imp } = b, up: V3 = [0, 1, 0];
    // flames torn off the head: born on it, falling behind (they keep a quarter of its speed), large at birth and
    // shrinking; their painted tips trail back
    // mode 3: fewer, smaller, see-through tongues torn off the gas comet, not the tail itself
    // mode 3: they live as long as the gas tail is long (they fall behind at three quarters of its speed)
    const rate = (70 + 16 * n) * (core ? 1 : 0.9), life = core ? 0.18 + 0.035 * n * K.k.uKTail.v : (0.85 * b.tail) / (0.75 * sp) + 0.02, fk = core ? 1 : 0.75;
    const k0 = Math.max(0, Math.floor((tau - life) * rate)), k1 = Math.floor(fl * rate);
    for (let k = k0; k <= k1; k++) {
      const ts = k / rate, a = tau - ts;
      if (a < 0 || a > life || ts > fl) continue;
      const q = a / life, sd = r.seed * 0.13 + k * 7.77;
      const ang = hash(sd) * 6.2832, rad = R * 0.5 * hash(sd + 1) * (1 + 1.5 * q);
      let p = this.at(r, ts);
      p = add(add(add(p, side, Math.cos(ang) * rad), up, Math.sin(ang) * rad * 0.7), dir, sp * 0.25 * a);
      const len = R * (1.6 - 0.7 * q) * (0.8 + 0.4 * hash(sd + 2)), half = core ? R * (0.95 * Math.pow(1 - q, 0.8) + 0.12) : R * (0.9 * Math.pow(1 - q, 1.2) + 0.05);
      this.B.seg(L_FLAME, add(p, dir, core ? R * 0.45 : 0), add(p, dir, -len * (core ? 1 : 0.7)), half, fk * (imp < 0 ? 1 : Math.exp(-imp / 0.15)), sd, P.sheet, q, q * 0.9, 0);
    }
    // smoke peeling off the tail's end
    const sr = 12 + 4 * n, sl = 0.6;
    for (let k = Math.max(0, Math.floor((tau - sl) * sr)); core && k <= Math.floor(fl * sr); k++) {
      const ts = k / sr, a = tau - ts;
      if (a < 0 || a > sl || ts > fl) continue;
      const q = a / sl, sd = r.seed * 0.29 + k * 5.1;
      const p = add(add(this.at(r, ts), dir, -R * 1.2 + sp * 0.06 * a), side, (hash(sd) - 0.5) * R);
      const s = R * (0.6 + 0.8 * q);
      this.B.seg(L_SMOKE, add(p, dir, s * 0.3), add(p, dir, -s * 0.6), s, 0.9, sd, P.smoke, q, 0, 0);
    }
    this.flightSparks(b, 1);
    // the molten core, gone in a flash on the hit
    if (core && imp < 0.06) {
      const k = imp < 0 ? 1 : 1 - imp / 0.06, d = (b.fl * sp) / R;
      this.B.seg(L_CORE, b.head, b.head, R * 0.72 * (imp < 0 ? 1 : 1 + 4 * imp), k, r.seed, P.crust, d * 0.5, imp < 0 ? 0.1 : 0.5, 0);
      this.B.seg(L_SMOKE, add(b.head, dir, R * 0.15), add(b.head, dir, R * 0.15), R * 1.4, 0.6 * k, r.seed, P.glow, 0, 0.3, 0.1);
    }
    if (imp >= 0) this.washSheets(b, core);
    for (const h of r.through) this.passSheets(b, h);
  }

  /** The hit: the ball's flames carried on the way it flew, fanning out and slowing, burning out. */
  private washSheets(b: Ball, core: boolean): void {
    if (!core) { this.splashSheets(b); return; }
    const { r, n, R, dir, side, imp, head } = b, wash = (1.0 + 0.2 * n) * K.k.uKWash.v;
    const m = 14 + 5 * n;
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.71 + j * 13.1, t = imp - hash(sd) * 0.06, life = 0.3 + 0.25 * hash(sd + 1);
      if (t < 0 || t > life) continue;
      const q = t / life, th = (hash(sd + 2) - 0.5) * (core ? 1.5 : 0.6), el = (hash(sd + 3) - 0.35) * (core ? 0.7 : 0.4);
      const vd: V3 = [dir[0] * Math.cos(th) + side[0] * Math.sin(th), el, dir[2] * Math.cos(th) + side[2] * Math.sin(th)];
      // mode 3: long torn streaks carried on down the line, not a fan of flames round the end
      const S = wash * (core ? 0.5 + 0.7 * hash(sd + 4) : 0.8 + 0.7 * hash(sd + 4)), p = add(head, vd, S * (1 - Math.exp(-t / (core ? 0.1 : 0.14))));
      const half = core ? R * (0.9 * (1 - q) + 0.25) : R * (0.55 * (1 - q) + 0.12);
      this.B.seg(L_FLAME, add(p, vd, R * (core ? 0.3 : 0.2)), add(p, vd, -R * (core ? 1.4 - 0.5 * q : 2.8 - 1.2 * q)), half, core ? 1 : 1 - smooth(0.45, 0.8, q), sd, P.sheet, q, 0.2 + 0.7 * q, 0);
    }
    if (imp < 0.3) this.B.seg(L_GLOW, add(head, dir, 0.6 * wash * (1 - Math.exp(-imp / 0.08))), add(head, dir, 0.6 * wash * (1 - Math.exp(-imp / 0.08))), R * (1.6 + 2 * imp), (core ? 0.6 : 0.35) * Math.exp(-imp / 0.1), r.seed, P.glow, 0, 0.3, 0.2);
  }

  /**
   * Mode 3's hit around the gas head's blast: long torn flame streaks thrown from the end out over the splash, crowded
   * forward and near the end, fewer, thinner and fainter further out (one blast thinning outward, never steps at the
   * sim's inner rings), each running on to its own spot, low, and burning out; then the element's reach (reach()), which
   * draws the outer ring's edge.
   */
  private splashSheets(b: Ball): void {
    const { r, R, dir, imp, head } = b, [r1, Rs, r3] = b.rg;
    const fy = this.heightAt(head[0], head[2]);
    const m = Math.round(6 + 3 * Rs + 1.5 * r3);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.71 + j * 13.1, t = imp - hash(sd) * 0.1, life = 0.4 + 0.3 * hash(sd + 1);
      if (t < 0 || t > life) continue;
      const q = t / life;
      // its spot: a direction crowded forward, and a share of the way to the outer edge, crowded near the end
      const u0 = hash(sd + 3) * 2 - 1, { ud, far } = this.ringRay(b, Math.sign(u0) * Math.pow(Math.abs(u0), 1.4), r3);
      const f = 0.12 + 0.8 * Math.pow(hash(sd + 2), 1.3), out = f * far, fo = smooth(0.35, 0.95, f);
      const tgt: V3 = [head[0] + ud[0] * out, fy + 0.15 + 0.35 * hash(sd + 5) * (1 - fo), head[2] + ud[2] * out];
      const src: V3 = add(head, dir, -0.15 * Rs * hash(sd + 4));
      const dx = tgt[0] - src[0], dy = tgt[1] - src[1], dz = tgt[2] - src[2], dl = Math.hypot(dx, dy, dz) || 1;
      const vd: V3 = [dx / dl, dy / dl, dz / dl];
      // still running on slowly once there
      // (never past the outer edge: the far ones don't drift)
      const e = 1 - Math.exp(-t / 0.1), p = add(add(src, vd, dl * e), dir, 0.5 * t * (1 - fo));
      // drawn out along their run (speed streaks, not petals)
      const len = Math.min(R * (2.2 + 1.6 * hash(sd + 6)), 0.6 * dl * e + R * 0.3) * (1 - 0.5 * q), half = R * (0.36 * (1 - q) + 0.08) * (1 - 0.5 * fo);
      this.B.seg(L_FLAME, add(p, vd, R * 0.2), add(p, vd, -len), half, (1 - smooth(0.5, 0.85, q)) * (1 - 0.45 * fo), sd, P.sheet, q, 0.15 + 0.75 * q + 0.15 * fo, 0);
    }
    // the blast's flash over the impact ring
    if (imp < 0.25) {
      const g = add(head, dir, 0.3 * r1 * (1 - Math.exp(-imp / 0.08)));
      this.B.seg(L_GLOW, g, g, Math.max(R * 1.6, r1 * 1.5) * (1 + 1.5 * imp), 0.6 * Math.exp(-imp / 0.07), r.seed, P.glow, 0, 0.1, 0.25);
    }
    this.reach(b, r3, fy);
  }

  /** The direction `phi` off the flight (round the end, crowded forward: u in -1..1), and how far the outer ring is that way. */
  private ringRay(b: Ball, u: number, r3: number): { ud: V3; far: number } {
    const { dir, side } = b, phi = Math.sign(u) * Math.pow(Math.abs(u), 1.5) * Math.PI, c = Math.cos(phi), s = Math.sin(phi);
    const a = 0.3 * r3;
    return { ud: [dir[0] * c + side[0] * s, 0, dir[2] * c + side[2] * s], far: a * c + Math.sqrt(Math.max(0, r3 * r3 - a * a * s * s)) };
  }

  /**
   * The element's reach (Burning, no damage) out to the outer ring: thin, quick licks of flame racing out low from the
   * blast's core all round (crowded forward, as the ring is centred on), each dying at its own distance between just
   * inside and just past the ring's edge, so the edge is soft and ragged but centred on the ring.
   */
  private reach(b: Ball, r3: number, fy: number): void {
    const { r, R, imp, head } = b;
    if (r3 <= 0.05 || imp > 1.0) return;
    const m = Math.round(8 + 7 * r3), h0 = head[1];
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.53 + j * 11.7, { ud, far: f0 } = this.ringRay(b, hash(sd) * 2 - 1, r3);
      const far = f0 * (0.88 + 0.16 * hash(sd + 4));
      const t = imp - 0.03 * hash(sd + 1);
      if (t < 0) continue;
      // races out (faster the further it goes), reaching its end in 0.12 to 0.3 s, thinning and dying as it gets there
      const tArr = 0.1 + 0.025 * far + 0.06 * hash(sd + 2), e = 1 - Math.pow(1 - Math.min(1, t / tArr), 2);
      const life = tArr + 0.1;
      if (t >= life) continue;
      const d0 = 0.7 * b.rg[0], d = d0 + (far - d0) * e, y = fy + 0.1 + (h0 - fy - 0.1) * Math.exp(-t / 0.04);
      const p: V3 = [head[0] + ud[0] * d, y, head[2] + ud[2] * d];
      const len = Math.min(0.5 * (d - d0) + 0.15, 1.6) * (1 - 0.5 * smooth(0.7, 1, e));
      const q = t / life;
      this.B.seg(L_FLAME, add(p, ud, R * 0.08), add(p, ud, -len), (R * 0.1 + 0.03 + 0.03 * hash(sd + 3)) * (1 - 0.5 * e), 0.9 * (1 - smooth(0.55, 1, q)), sd, P.sheet, q, 0.3 + 0.4 * q, 0);
    }
  }

  /** A charged ball going through a body: its flames torn forward round it. */
  private passSheets(b: Ball, h: MissileRec['through'][number]): void {
    const { r, n, R, dir, side } = b, t0 = b.tau - (h.t - r.t0);
    if (t0 < 0 || t0 > 0.5) return;
    const p0: V3 = [h.x, this.heightAt(h.x, h.z) + r.y, h.z];
    for (let j = 0; j < 8 + 3 * n; j++) {
      const sd = r.seed * 0.37 + h.who * 11 + j * 9.3, t = t0 - hash(sd) * 0.04, life = 0.25 + 0.2 * hash(sd + 1);
      if (t < 0 || t > life) continue;
      const q = t / life, th = (hash(sd + 2) - 0.5) * 1.8;
      const vd: V3 = [dir[0] * Math.cos(th) + side[0] * Math.sin(th), (hash(sd + 3) - 0.3) * 0.6, dir[2] * Math.cos(th) + side[2] * Math.sin(th)];
      const p = add(p0, vd, 1.4 * (1 - Math.exp(-t / 0.1)));
      this.B.seg(L_FLAME, add(p, vd, R * 0.2), add(p, vd, -R * 1.1), R * (0.7 * (1 - q) + 0.2), 1, sd, P.sheet, q, 0.3 + 0.6 * q, 0);
    }
  }

  // ---- mode 2 ----

  private strandBall(b: Ball, td: number): void {
    const { r, n, R, sp, dir, side, fl, imp, head } = b, up: V3 = [0, 1, 0];
    const fade = imp < 0 ? 1 : Math.exp(-imp / 0.12), cool = imp < 0 ? 0 : Math.min(1, imp * 3);
    if (fade > 0.02) {
      // strands torn off the head: each point is where the ball was (fixed in the world: an afterimage), offset round the
      // line on its own turn, pulled in to nothing toward the tail's end and torn wider as it ages
      const m = 5 + 2 * n, Lt = b.tail / sp, M = 12;
      for (let j = 0; j < m; j++) {
        const th0 = (j / m) * 6.2832 + r.seed, rho0 = R * (0.4 + 0.5 * hash(r.seed + j * 3.7));
        let prev: V3 | null = null;
        for (let i = 0; i <= M; i++) {
          const dl = Lt * (i / M), tb = fl - dl;
          if (tb < 0) break;
          const q = i / M, base = this.at(r, tb);
          const th = th0 + tb * 9 + Math.sin(tb * 23 + j) * 0.8 * q;
          const rho = rho0 * Math.pow(1 - q, 0.9) + R * 0.5 * q * (1 - q) * (Math.sin(tb * 37 + j * 1.7) * 0.6 + Math.sin(tb * 71 + j * 3.1) * 0.4);
          const p = add(add(base, side, Math.cos(th) * rho), up, Math.sin(th) * rho * 0.8);
          if (prev) {
            const qh = Math.min(1, q + cool);
            this.B.seg(L_FLAME, prev, p, R * (0.42 * (1 - q) + 0.05), fade * (1 - 0.5 * q), r.seed + j, P.strand, 0, 0.1 + 0.85 * qh, R * 0.12 * (1 - q) + 0.01);
          }
          prev = p;
        }
      }
      // the white-hot head
      if (imp < 0.1) {
        const k = imp < 0 ? 1 : 1 - imp / 0.1;
        this.B.seg(L_GLOW, head, head, R * 2.0, 0.55 * k, r.seed, P.glow, 0, 0.45, 0.3);
        this.B.seg(L_GLOW, head, head, R * 1.1, k, r.seed, P.glow, 0, 0.12, 0.55);
        this.B.seg(L_GLOW, add(head, dir, R * 0.1), add(head, dir, R * 0.1), R * 0.6, k, r.seed, P.glow, 0, 0, 0.6);
      }
    }
    this.flightSparks(b, 0.8);
    if (imp >= 0) {
      // the hit: strands flung on the way it flew, fanning out and slowing, cooling
      const wash = (1.0 + 0.2 * n) * K.k.uKWash.v, m2 = 7 + 2 * n;
      for (let j = 0; j < m2; j++) {
        const sd = r.seed * 0.53 + j * 17.3, life = 0.35 + 0.2 * hash(sd);
        if (imp > life) continue;
        const th = (hash(sd + 1) - 0.5) * 1.6, el = (hash(sd + 2) - 0.35) * 0.8;
        const vd: V3 = [dir[0] * Math.cos(th) + side[0] * Math.sin(th), el, dir[2] * Math.cos(th) + side[2] * Math.sin(th)];
        const S = wash * (0.6 + 0.7 * hash(sd + 3)), q = imp / life;
        let prev: V3 | null = null;
        for (let i = 0; i <= 6; i++) {
          const t = Math.max(0, imp - 0.1 * (i / 6));
          const p = add(add(head, vd, S * (1 - Math.exp(-t / 0.1))), [0, -1, 0], 0.5 * t * t);
          if (prev) this.B.seg(L_FLAME, prev, p, R * 0.3 * (1 - i / 7) * (1 - 0.5 * q) + 0.02, 1 - smooth(0.6, 1, q), sd, P.strand, 0, Math.min(1, 0.15 + q + i / 12), R * 0.08);
          prev = p;
        }
      }
      if (imp < 0.3) this.B.seg(L_GLOW, add(head, dir, 0.6 * wash * (1 - Math.exp(-imp / 0.08))), add(head, dir, 0.6 * wash * (1 - Math.exp(-imp / 0.08))), R * (1.8 + 2 * imp), Math.exp(-imp / 0.1), r.seed, P.glow, 0, 0.1, 0.2);
    }
    for (const h of r.through) {
      const t0 = b.tau - (h.t - r.t0);
      if (t0 < 0 || t0 > 0.4) continue;
      const p0: V3 = [h.x, this.heightAt(h.x, h.z) + r.y, h.z];
      for (let j = 0; j < 6 + 2 * n; j++) {
        const sd = r.seed * 0.41 + h.who * 7 + j * 5.9, th = (hash(sd) - 0.5) * 2.0;
        const vd: V3 = [dir[0] * Math.cos(th) + side[0] * Math.sin(th), (hash(sd + 1) - 0.3) * 0.7, dir[2] * Math.cos(th) + side[2] * Math.sin(th)];
        const q = t0 / 0.4;
        const p1 = add(p0, vd, 1.3 * (1 - Math.exp(-t0 / 0.08))), p2 = add(p0, vd, 1.3 * (1 - Math.exp(-Math.max(0, t0 - 0.06) / 0.08)));
        this.B.seg(L_FLAME, p2, p1, R * 0.22 * (1 - q) + 0.02, 1 - q, sd, P.strand, 0, 0.2 + 0.8 * q, R * 0.06);
      }
    }
    void td;
  }

  // ---- shared ----

  /** Sparks thrown back off the head in flight (a share `q` of the full rate). */
  private flightSparks(b: Ball, q: number): void {
    const { r, n, R, sp, dir, side, tau, fl } = b;
    const rate = (24 + 8 * n) * q, life = 0.35;
    if (rate <= 0) return;
    for (let k = Math.max(0, Math.floor((tau - life) * rate)); k <= Math.floor(fl * rate); k++) {
      const ts = k / rate, sd = r.seed * 0.91 + k * 3.3, lf = life * (0.5 + 0.5 * hash(sd)), a = tau - ts;
      if (a < 0 || a > lf || ts > fl) continue;
      const ang = hash(sd + 1) * 6.2832, lat = 1.2 + 2.2 * hash(sd + 2), fwd = sp * (0.3 + 0.35 * hash(sd + 3));
      const v: V3 = [dir[0] * fwd + (side[0] * Math.cos(ang)) * lat, Math.sin(ang) * lat * 0.7, dir[2] * fwd + (side[2] * Math.cos(ang)) * lat];
      const p0 = add(this.at(r, ts), [Math.cos(ang) * side[0], Math.sin(ang) * 0.7, Math.cos(ang) * side[2]], R * 0.7);
      const pos = (t: number): V3 => [p0[0] + v[0] * t, p0[1] + v[1] * t - 0.5 * G * t * t, p0[2] + v[2] * t];
      const p1 = pos(a), pp = pos(Math.max(0, a - 0.035));
      if (p1[1] < this.heightAt(p1[0], p1[2])) continue;
      const qq = a / lf;
      this.B.seg(L_SPARK, pp, p1, 0.05 + 0.025 * hash(sd + 4), 1 - smooth(0.7, 1, qq), sd, P.spark, qq, 0.25 + 0.7 * qq, 0);
    }
  }

  /** After the hit, every mode: embers thrown on, smoke carried on (modes 1 and 2; the gas of modes 0 and 3 smokes itself). */
  private aftermath(b: Ball, mode: number): void {
    const { r, n, R, dir, side, imp, head } = b, wash = (1.0 + 0.2 * n) * K.k.uKWash.v;
    if (mode === 3) { this.embers(b); return; }
    // embers: thrown on the way it flew, arcing down, some bouncing, cooling
    const m = 16 + 6 * n;
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.63 + j * 7.9, t = imp - hash(sd) * 0.08, life = 0.5 + 0.6 * hash(sd + 1);
      if (t < 0 || t > life) continue;
      const th = (hash(sd + 2) - 0.5) * (mode === 3 ? 1.0 : 2.0), spd = (mode === 3 ? 5 : 3) + 6 * hash(sd + 3), vy = 0.5 + 3 * hash(sd + 4);
      const v: V3 = [(dir[0] * Math.cos(th) + side[0] * Math.sin(th)) * spd, vy, (dir[2] * Math.cos(th) + side[2] * Math.sin(th)) * spd];
      const fy = this.heightAt(head[0], head[2]) + 0.03;
      const pos = (s: number): V3 | null => {
        const t1 = (v[1] + Math.sqrt(v[1] * v[1] + 2 * G * Math.max(0, head[1] - fy))) / G;
        if (s <= t1) return [head[0] + v[0] * s, head[1] + v[1] * s - 0.5 * G * s * s, head[2] + v[2] * s];
        const u = s - t1, vb = (G * t1 - v[1]) * 0.3;
        if (u > 2 * vb / G) return [head[0] + v[0] * (t1 + 0.6 * 2 * vb / G), fy, head[2] + v[2] * (t1 + 0.6 * 2 * vb / G)];
        return [head[0] + v[0] * (t1 + 0.6 * u), fy + vb * u - 0.5 * G * u * u, head[2] + v[2] * (t1 + 0.6 * u)];
      };
      const p1 = pos(t), p0 = pos(Math.max(0, t - 0.04));
      if (!p1 || !p0) continue;
      const q = t / life;
      this.B.seg(L_SPARK, p0, p1, 0.035 + 0.02 * hash(sd + 5), 1 - smooth(0.4, 0.85, q), sd, P.spark, q, 0.1 + 0.6 * q, 0);
    }
    // smoke carried on, thinning (mode 0's gas goes to soot by itself)
    if (mode === 1 || mode === 2) {
      for (let j = 0; j < 7 + 2 * n; j++) {
        const sd = r.seed * 0.47 + j * 6.3, t = imp - 0.04 - 0.2 * hash(sd), life = 0.9 + 0.5 * hash(sd + 1);
        if (t < 0 || t > life) continue;
        const q = t / life, th = (hash(sd + 2) - 0.5) * 1.2;
        const vd: V3 = [dir[0] * Math.cos(th) + side[0] * Math.sin(th), 0, dir[2] * Math.cos(th) + side[2] * Math.sin(th)];
        const p = add(add(head, vd, wash * (0.4 + 0.6 * hash(sd + 3)) * (1 - Math.exp(-(t + 0.1) / 0.25))), [0, 1, 0], 0.3 * t);
        const s = R * (0.8 + 1.3 * q);
        this.B.seg(L_SMOKE, add(p, vd, s * 0.3), add(p, vd, -s * 0.5), s, 1, sd, P.smoke, q, 0, 0);
      }
    }
    // no scorch: the hook can't tell a body hit from the end of the range, and on the end of the range a scorch read as a
    // ground stamp; the body's own Burning is the residue
    void L_FLOOR;
  }

  /**
   * Mode 3's embers: thrown low from the end over the outer ring (most past the reduced ring, none past the outer
   * edge), landing and glowing on the floor as they cool: the element's reach, scattered.
   */
  private embers(b: Ball): void {
    const { r, imp, head } = b, [, r2, r3] = b.rg, fy = this.heightAt(head[0], head[2]) + 0.03;
    const m = Math.round(8 + 8 * r3);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.63 + j * 7.9, t = imp - 0.04 * hash(sd);
      const tf = 0.14 + 0.16 * hash(sd + 1), life = tf + 0.35 + 0.5 * hash(sd + 2);
      if (t < 0 || t > life) continue;
      const { ud, far } = this.ringRay(b, hash(sd + 3) * 2 - 1, r3);
      const inner = Math.min(0.9, (0.5 * r2) / Math.max(far, 0.01));
      // half of them land in a ragged band about the edge (just inside to just past it), the rest inside
      const dist = far * (hash(sd + 7) < 0.5 ? 0.86 + 0.17 * hash(sd + 4) : inner + (0.86 - inner) * Math.sqrt(hash(sd + 4))), peak = 0.25 + 0.45 * hash(sd + 5);
      const pos = (s: number): V3 => {
        const k = Math.min(1, s / tf);
        return [head[0] + ud[0] * dist * k, fy + (head[1] - fy) * (1 - k) + 4 * peak * k * (1 - k), head[2] + ud[2] * dist * k];
      };
      const q = t / life;
      if (t < tf) this.B.seg(L_SPARK, pos(Math.max(0, t - 0.035)), pos(t), 0.04 + 0.02 * hash(sd + 6), 1, sd, P.spark, q, 0.32, 0);
      else { const p = pos(tf); this.B.seg(L_SPARK, p, p, 0.05 + 0.02 * hash(sd + 6), 1 - smooth(0.5, 1, q), sd, P.spark, q, 0.25 + 0.6 * q, 0); }
    }
  }

  /** Modes 1 and 2 charging: the ball growing at the staff, churning. */
  private chargeBall(p: V3, dir: V3, R: number, c: ChargeRec, td: number, mode: number): void {
    const Rc = R * (0.35 + 0.65 * c.k), sd = c.seat * 31.7;
    if (mode === 1) {
      this.B.seg(L_CORE, p, p, Rc * 0.75, 1, sd, P.crust, td * 3, 0.15, 0);
      for (let j = 0; j < 6 + c.n; j++) {
        const s2 = sd + j * 3.9, q = (td * 2.5 + hash(s2)) % 1, a = hash(s2 + 1) * 6.2832 + td * 4;
        const o: V3 = [Math.cos(a), 0.3, Math.sin(a)], b = add(p, o, Rc * 0.6), e = add(add(b, o, Rc * 0.5), [0, 1, 0], Rc * 0.9);
        this.B.seg(L_FLAME, b, e, Rc * 0.6 * (1 - 0.5 * q), 1, s2 + Math.floor(td * 2.5 + hash(s2)), P.sheet, q, q * 0.8, 0);
      }
    } else {
      this.B.seg(L_GLOW, p, p, Rc * 2, 0.5, sd, P.glow, 0, 0.45, 0.3);
      this.B.seg(L_GLOW, p, p, Rc * 1.1, 1, sd, P.glow, 0, 0.12, 0.55);
      // threads of fire spiralling in to it
      for (let j = 0; j < 5 + c.n; j++) {
        const s2 = sd + j * 5.3, ph = (td * 1.8 + hash(s2)) % 1;
        let prev: V3 | null = null;
        for (let i = 0; i <= 6; i++) {
          const u = ph + i * 0.05, rr = Rc * (0.4 + 2.2 * (1 - Math.min(1, u))), a = hash(s2 + 1) * 6.2832 + u * 5;
          const q: V3 = [p[0] + Math.cos(a) * rr, p[1] + (hash(s2 + 2) - 0.5) * rr * 0.8, p[2] + Math.sin(a) * rr];
          if (prev) this.B.seg(L_FLAME, prev, q, Rc * 0.12, 1 - ph, s2, P.strand, 0, 0.3 + 0.5 * (1 - u), Rc * 0.04);
          prev = q;
        }
      }
    }
    void dir;
  }

  /** Mode 0 charging: sparks spiralling in to the ball. */
  private chargeSparks(p: V3, R: number, c: ChargeRec, td: number): void {
    const Rc = R * (0.35 + 0.65 * c.k);
    for (let j = 0; j < 12 + 4 * c.n; j++) {
      const sd = c.seat * 31.7 + j * 5.3, ph = (td * 2.2 + hash(sd)) % 1, a0 = hash(sd + 1) * 6.2832, h = (hash(sd + 2) - 0.4) * 1.2;
      const pos = (u: number): V3 => { const rr = Rc * (0.6 + 2.6 * (1 - u)), a = a0 + u * 4; return [p[0] + Math.cos(a) * rr, p[1] + h * rr * 0.6, p[2] + Math.sin(a) * rr]; };
      this.B.seg(L_SPARK, pos(Math.max(0, ph - 0.08)), pos(ph), 0.06, smooth(0, 0.2, ph) * (1 - smooth(0.85, 1, ph)), sd, P.spark, 0.5, 0.6 - 0.25 * ph, 0);
    }
  }

  shake(t: number): THREE.Vector3 | null {
    this.jolt.set(0, 0, 0);
    for (const h of this.hits) {
      const s = t - h.t;
      // (n: the outer ring's radius; a quick small throw doesn't shake)
      if (s < 0 || s > 0.3 || h.n < 2) continue;
      const a = Math.min(0.07, 0.016 * (h.n - 1.6)) * Math.exp(-s / 0.07) * Math.cos(s * 70);
      this.jolt.x += h.ux * a; this.jolt.z += h.uz * a;
    }
    return this.jolt;
  }

  reset(): void { this.B.begin(); this.B.end(); for (const v of this.vols) v.mesh.visible = false; this.hits.length = 0; }
  dispose(): void { this.B.dispose(); for (const v of this.vols) v.dispose(); }
}
