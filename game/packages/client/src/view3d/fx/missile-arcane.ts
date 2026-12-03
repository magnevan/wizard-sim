/**
 * The Arcane boulder (Earth's missile carrying Arcane): an orb of compressed magic, not a rock with purple on it. Earth
 * gives the shape (a heavy ball the sim's rock's size, flying dead straight and fast); Arcane gives all of the material
 * (spell-look.md ## Arcane): a white-hot plasma core, magenta body, ridged tendrils, a dark violet rim so it reads on
 * stone. Spec and rounds: docs/reference/spell-critiques/2026-12-03-arcane-boulder.md.
 *
 * - **Flight:** the orb, its tail emerging from where it passed (tendrils whipping back, never baked onto the ball).
 * - **Charge:** the orb gathering at the staff, streaks drawn in and runes orbiting it (runes don't read at speed, so
 *   they live in the charge and the blast, never on the flying orb).
 * - **Impact:** a burst of compressed magic, never a front that races out and halts: a flash and a pop, then the magic
 *   thrown out under drag and fading before it would stop, washing on the way the orb flew. The splash
 *   (MissileRec.rings, the sim's three zones: the full hit, 0.4 of the hit and Expose, then Expose alone) is drawn as ONE
 *   blast, dense on the end and thinning outward, its outer edge a soft magenta sheen on the floor about the outer ring
 *   (knob `rings` draws the zones for checking).
 *
 * By `mode` (the structure, knob `3d.missile.arcane.mode`):
 * 0. all ray-marched plasma: the orb, its tail of ridged tendrils (noise fixed in the world) and the blast, a shell of
 *    plasma thrown out and torn into curling blades;
 * 1. a drawn orb trailing whipping ribbon tendrils and afterimage rings left on its path; the blast curling blades,
 *    clouds and runes flung out;
 * 2. a drawn orb shedding a comet of sparks and motes; the blast discrete magic rings stepping out (the nova's), clouds
 *    and sparks;
 * 3. (the default) mode 1's drawn orb, mode 0's plasma tail (a white core line, magenta, a dark violet edge), and a
 *    burst of discrete magic, never gas: a white flash, a hard pressure shell, strands thrown out mostly downrange,
 *    sparks, a magic circle on the floor, a broken wall thrown out to the outer ring leaving afterimage rings, and a
 *    faint residue of rising threads (`release`).
 * Modes 0-2: sparks and the floor's sheen on the blast. Every mode: a burst where a charged orb goes through a body.
 *
 * Everything is a pure function of (td, the records): rollback and frozen frames draw the same.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { ChargeRec, MissileLook, MissileRec } from './missile-look';
import { hash, type V3 } from './lightning';
import { knobUniforms } from './knobs3d';
import { ringsOf } from './missile-fire';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

const K = knobUniforms('3d.missile.arcane', {
  uKMode: [3, { min: 0, max: 3, step: 1, help: 'the structure: 0 all ray-marched plasma (orb, tendril tail, blast), 1 a drawn orb trailing ribbon tendrils and afterimage rings with a blast of blades, 2 a drawn orb shedding a comet of sparks with a blast of discrete rings, 3 mode 1\'s drawn orb with mode 0\'s plasma tail and a burst of discrete magic (flash, shell, strands, sparks, circle, wall and rings)' }],
  uKSize: [1.3, { min: 0.5, max: 1.6, help: 'the orb against the sim rock\'s radius' }],
  uKTail: [1, { min: 0.3, max: 2.5, help: 'the tail\'s length' }],
  uKWash: [1, { min: 0.3, max: 2, help: 'how far the blast washes on the way the orb flew' }],
  uKLight: [1, { min: 0, max: 3, help: 'the violet light of the orb and its blast' }],
  uKRings: [0, { min: 0, max: 1, step: 1, help: 'debug: draw the sim\'s three splash rings on the floor after the hit' }],
});

/** Volumes (mode 0): one per orb in flight, ending or charging. */
const MAX_VOL = 8;

/** Arcane's ramp (spell-look.md ## Arcane): white-hot, pink-white, magenta, deep magenta, dark violet. */
const ARC_RAMP = /* glsl */ `
vec3 arcRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(2.5, 2.1, 2.7), c1 = vec3(1.8, 0.45, 2.0), c2 = vec3(1.0, 0.07, 1.2), c3 = vec3(0.48, 0.03, 0.6), c4 = vec3(0.14, 0.015, 0.18);
  if (h < 0.2) return mix(c0, c1, h / 0.2);
  if (h < 0.45) return mix(c1, c2, (h - 0.2) / 0.25);
  if (h < 0.72) return mix(c2, c3, (h - 0.45) / 0.27);
  return mix(c3, c4, (h - 0.72) / 0.28);
}`;

// ---- mode 0: the plasma volume ----------------------------------------------------------------------------------------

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
${ARC_RAMP}
uniform vec3 uP, uDir, uSide, uLo, uHi;
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
// uImp: s since it ended (-1 in flight); uChg: the charge 0..1 (-1 not charging); uFloorL: the floor in the frame (u)
// uR1, uR2, uR3: the splash's rings (the impact on the end, the reduced and the outer ring centred 0.3 of theirs on)
uniform float uClock, uR, uTail, uImp, uChg, uFloorL, uFlown, uSalt, uR1, uR2, uR3, uWash;
// uHeadOn: the volume draws the orb itself (0: a drawn orb leads it, mode 3)
uniform float uHeadOn;
// the head's half-lengths against its radius: in front, behind, across
uniform vec3 uHS;
// bursts where a charged orb went through a body: (u along the frame, z across, s since, 1 if set)
uniform vec4 uT0, uT1;
in vec3 vWorld;
out vec4 fxColor;
float gOut = 0.0, gBlast = 0.0;
// the blast's centre and size at impact time i: thrown on along the line under drag, settling low
vec3 blastC(float i) { float e = 1.0 - exp(-i / 0.08); return vec3(0.55 * uR2 * uWash * e, mix(0.0, uFloorL + 0.75 * uR2 * 0.6, smoothstep(0.0, 0.2, i)) + 0.4 * i, 0.0); }
// (it never stops: still drifting out as it thins, so no edge settles into a disc)
float blastR(float i) { return mix(max(uR, uR1), uR2 * 1.02, 1.0 - exp(-i / 0.05)) + 0.6 * uR2 * i; }
float burst(vec3 l, vec4 T) {
  if (T.w < 0.5 || T.z > 0.3) return -3.0;
  float s = T.z;
  vec3 c = vec3(T.x + 0.7 * (1.0 - exp(-s / 0.08)), 0.1 * s, T.y);
  float Rb = uR * (0.6 + 1.3 * (1.0 - exp(-s / 0.06)));
  float q = length((l - c) / vec3(Rb * 1.3, Rb * 0.8, Rb));
  return (1.0 - abs(q - 0.8) / 0.18) * 0.8 - 3.0 * smoothstep(0.06, 0.25, s);
}
// density at l (the orb's frame: x along its flight from the head, y up, z across) and its heat (0 white .. 1 violet)
vec2 plasma(vec3 l) {
  gOut = 0.0; gBlast = 0.0;
  float R = uR, base, s = 0.0, i = max(uImp, 0.0), hit = step(0.0, uImp), tear = 1.6;
  vec3 np;
  float yF = l.y - uFloorL;
  if (uChg >= 0.0) {
    float Rc = R * (0.35 + 0.65 * uChg), rr = length(l);
    base = (1.0 - rr / Rc) * 1.4;
    // gathering: the tendrils spiral in to the core
    float a = atan(l.z, l.x) + uClock * 6.0 + rr * 5.0;
    np = vec3(cos(a) * 2.0, l.y * 3.0, sin(a) * 2.0 + rr * 6.0 - uClock * 4.0) + uSalt;
    tear = 1.8;
  } else {
    // the head, blunt in front, drawn out behind; gone in the first instants of the hit
    vec3 hl = l / vec3(R * (l.x > 0.0 ? uHS.x : uHS.y), R * uHS.z, R * uHS.z);
    float head = uHeadOn < 0.5 ? -3.0 : (1.0 - length(hl)) * 1.4 - 4.0 * smoothstep(0.0, 0.05, i) * hit;
    // the tail: as wide as the head where it leaves it, tapering, worn away once the orb has hit
    s = clamp(-l.x / max(uTail, 0.05), 0.0, 1.0);
    float rt = R * uHS.z * (0.95 * pow(1.0 - s, 1.1) + 0.03);
    // (it grows out of the head's back, so no step shows where the two meet)
    float tail = l.x > 0.0 ? -3.0 : (1.0 - length(l.yz) / rt) * 0.9 - 1.5 * (1.0 - smoothstep(0.0, R * 0.9, -l.x)) - 1.2 * smoothstep(0.6, 1.0, s) - 3.0 * step(uTail, -l.x) - 3.0 * step(uFlown, -l.x) - 3.0 * smoothstep(0.0, 0.2, i);
    base = max(max(head, tail), max(burst(l, uT0), burst(l, uT1)));
    // the tendrils' noise is fixed in the world (the tail hangs where the orb passed), streaked along the line
    np = vec3((l.x + uFlown) * 0.7, l.y * 2.2 / max(uR, 0.3), l.z * 2.2 / max(uR, 0.3)) + vec3(0.0, 0.0, -uClock * 1.2) + uSalt;
    tear = mix(1.8, 3.2, s);
    if (hit > 0.5 && uHeadOn > 0.5) {
      // the blast: a shell of compressed magic thrown out (thick at first, thinning, gone before it would stop) round a
      // cloud of the released magic, torn into blades that curl as they go
      vec3 c = blastC(i); float rs = blastR(i);
      // drawn out along the line: it washes on the way the orb flew
      // a puff with height, not a disc on the floor
      vec3 q3 = (l - c) / vec3(rs * (l.x > c.x ? 1.25 : 0.8), rs * 0.75, rs * 0.9);
      float q = length(q3);
      float shell = (1.0 - abs(q - 0.8) / (0.16 + 0.3 * exp(-i / 0.05))) * 1.3 - 2.8 * smoothstep(0.08, 0.32, i);
      float body = (1.0 - q) * 1.4 + 0.3 * clamp((l.x - c.x) / rs, -1.0, 1.0) - 0.3 - 2.8 * smoothstep(0.05, 0.34, i);
      float bl = max(shell, body);
      // the outer reach (Expose alone): a thin low sheet racing out all round, its edge the outer ring's, soft
      float outr = -3.0;
      if (uR3 > uR2 + 0.05) {
        float rr3 = length(vec2(l.x - 0.3 * uR3, l.z)) / uR3;
        float reach = 1.0 - exp(-i / 0.08), ang = atan(l.z, l.x), sa = sin(ang);
        float far = 0.3 * uR3 * cos(ang) + sqrt(max(0.0, uR3 * uR3 * (1.0 - 0.09 * sa * sa)));
        float laid = smoothstep(0.08, -0.05, length(l.xz) / max(far, 0.01) - 1.05 * reach - 0.3 * i);
        outr = min((1.0 - rr3 + 0.3 * i) * 6.0, (1.0 - yF / (0.16 + 0.03 * uR3)) * 1.2) * 0.55 - 0.06 - 3.0 * (1.0 - laid) - 2.5 * smoothstep(0.15, 0.5, i);
      }
      float m = max(bl, outr) + 0.1 * exp(-abs(bl - outr) * 8.0);
      if (m > base) {
        base = m; gBlast = 1.0; gOut = smoothstep(-0.15, 0.15, outr - bl);
        // streaks rushing straight out from the burst (its direction fixed, its distance flowing out), not a spiral
        vec3 rdir = normalize(l - c + vec3(1e-4));
        np = vec3(rdir.x * 1.8, rdir.y * 1.8 + rdir.z * 0.9, rdir.z * 1.8) + vec3(0.0, 0.0, q * 0.9 - i * 5.0) + uSalt;
        tear = mix(3.0, 1.4, gOut);
      }
    }
  }
  if (base < -0.8) return vec2(0.0, 1.0);
  vec3 wq = np * 0.5 + 2.3 + vec3(uClock * 4.0, uClock * 2.7, -uClock * 3.6);
  np += (vec3(vnoise3(wq), vnoise3(wq + 4.7), vnoise3(wq + 9.1)) - 0.5) * 1.4;
  // ridged noise: thin bright tendrils, not a soft cloud
  float n = fbm3(np * 1.3), rid = 1.0 - abs(2.0 * n - 1.0);
  float d = base + (rid - 0.62) * tear;
  if (d <= 0.0) return vec2(0.0, 1.0);
  float hc = clamp(length(l) / (R * 1.5), 0.0, 1.0);
  // the tail's value ramp across it: a white-hot core line, magenta, a dark violet edge
  float rad = length(l.yz) / max(R * uHS.z * (0.95 * pow(1.0 - s, 1.1) + 0.03), 1e-3);
  float heat = uChg >= 0.0 ? 0.25 + 0.5 * hc : 0.0 + 0.85 * smoothstep(0.22, 0.9, rad) + 0.2 * s;
  heat += 0.15 * (1.0 - rid) - 0.15 * clamp(d, 0.0, 1.0);
  if (gBlast > 0.5) heat = mix(0.38 + 0.35 * smoothstep(0.03, 0.35, i) + 0.3 * (1.0 - rid) - 0.1 * exp(-i / 0.03) + 0.1 * exp(-i / 0.08), 0.6 + 0.2 * smoothstep(0.1, 0.6, i), gOut);
  return vec2(d, heat);
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec3 lo = vec3(dot(ro - uP, uDir), ro.y - uP.y, dot(ro - uP, uSide)), ld = vec3(dot(rd, uDir), rd.y, dot(rd, uSide));
  vec3 inv = 1.0 / ld, t0 = (uLo - lo) * inv, t1 = (uHi - lo) * inv, tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  float sceneT = scene / max(dot(rd, fwd), 1e-3);
  // on the hit, look a little past the body, so the blast wraps round it
  tOut = min(tOut, sceneT + 0.4 * step(0.0, uImp));
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${STEPS}.0;
  float t = tIn + dt * rnd(dot(floor(gl_FragCoord.xy), vec2(1.0, 517.0)), 3.0 + fract(uClock * 7.0));
  vec3 colr = vec3(0.0); float acc = 0.0, glow = 0.0;
  float i = max(uImp, 0.0);
  // the white-hot core; on the hit it flashes out over the impact ring and is gone in a tenth of a second
  float coreR = uChg >= 0.0 ? uR * (0.18 + 0.17 * uChg) : mix(uR * 0.38, max(uR1, uR) * 0.55, smoothstep(0.0, 0.04, i));
  float coreK = uChg >= 0.0 ? 0.6 + 0.4 * uChg : (uImp < 0.0 ? uHeadOn : exp(-i / 0.03));
  // the orb (in flight and the instant it strikes): a ball of packed magic with a hard edge, read first
  bool ball = uChg < 0.0 && uImp < 0.03 && uHeadOn > 0.5;
  for (int k = 0; k < ${STEPS}; k++) {
    vec3 l = lo + ld * t;
    if (l.y > uFloorL) {
      if (ball) {
        vec3 bq = l / (uR * vec3(l.x > 0.0 ? uHS.x : min(uHS.y, 1.2), uHS.z, uHS.z));
        if (length(bq) < 0.9) {
          // its light: a white-hot heart facing us, magenta swirling round it, a dark violet line at the silhouette
          vec3 nn = normalize(bq);
          float facing = abs(dot(nn, -ld));
          float sw = fbm3(vec3(nn.x * 2.5 + uClock * 3.0, nn.y * 2.5, nn.z * 2.5 - uClock * 2.0) + uSalt), rid = 1.0 - abs(2.0 * sw - 1.0);
          vec3 c = arcRamp(0.5 - 0.3 * smoothstep(0.55, 0.95, facing) - 0.18 * smoothstep(0.75, 0.97, rid) + 0.1 * (1.0 - facing));
          c = mix(c, vec3(2.4, 1.9, 2.6), smoothstep(0.78, 0.95, facing));
          c = mix(c, vec3(0.16, 0.02, 0.2), smoothstep(0.5, 0.25, facing));
          colr += (1.0 - acc) * c; acc = 1.0; break;
        }
      }
      vec3 cq = l; cq.x *= l.x > 0.0 ? 1.0 / uHS.x : 0.7 / uHS.y; cq.yz /= uHS.z;
      glow += (1.0 - 0.6 * acc) * exp(-dot(cq, cq) / (coreR * coreR)) * coreK * dt * 9.0;
      vec2 g = plasma(l);
      if (g.x > 0.0) {
        // the outer reach is a thin sheen: the floor shows through it
        // (the burst thinner than the orb's tail: bodies show through it as it thins)
        float a = 1.0 - exp(-g.x * mix(mix(12.0, 6.5, gBlast), 3.0, gOut) * dt);
        vec3 em = arcRamp(g.y) * smoothstep(0.05, 0.4, g.x);
        colr += (1.0 - acc) * a * em;
        acc += (1.0 - acc) * a;
        if (acc > 0.97) break;
      }
    }
    t += dt;
  }
  glow = min(glow, 1.0);
  colr += glow * vec3(2.2, 1.5, 2.5);
  acc = max(acc, glow * 0.8);
  if (acc < 0.004) discard;
  fxColor = vec4(colr, min(acc, 1.0));
}`;

class PlasmaVol {
  readonly mesh: THREE.Mesh;
  readonly u = {
    ...FX_U,
    uP: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uSide: { value: new THREE.Vector3(0, 0, 1) },
    uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() },
    uClock: { value: 0 }, uR: { value: 0.3 }, uTail: { value: 1 }, uImp: { value: -1 }, uChg: { value: -1 }, uFloorL: { value: -1.25 },
    uFlown: { value: 0 }, uSalt: { value: 0 }, uR1: { value: 0.5 }, uR2: { value: 1 }, uR3: { value: 0 }, uWash: { value: 1 }, uHeadOn: { value: 1 },
    uHS: { value: new THREE.Vector3(1, 1, 1) },
    uT0: { value: new THREE.Vector4() }, uT1: { value: new THREE.Vector4() }, uSeed: { value: 0 },
  };
  constructor() {
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, side: THREE.BackSide }));
    m.depthTest = false;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
    this.mesh.name = 'missile.arcane.plasma';
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

// ---- the pieces -------------------------------------------------------------------------------------------------------

/** Kinds of piece (aX.x). SHEEN and BAND lie flat on the floor. */
const P = { glow: 0, strand: 1, orb: 2, cloud: 3, sheen: 4, spark: 5, rune: 6, band: 7, wall: 8, shard: 9 } as const;
const LAYERS = 6;
const L_FLOOR = 0, L_CLOUD = 1, L_BODY = 2, L_ORB = 3, L_GLOW = 4, L_SPARK = 5;
const CAP = 1400;
const FLOATS = 14;

const PVERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC; in vec4 aW, aX;
out float vAlong, vAcross, vLen, vHalf, vViewZ;
out vec4 vW, vX; out vec3 vWp;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float H = aW.x;
  // (a wall's and a floor band's pieces meet edge to edge: no round ends, which would bead where they overlap)
  float ext = (abs(aX.x - 8.0) < 0.5 || abs(aX.x - 7.0) < 0.5) && len > 1e-3 ? 0.0 : H;
  float along = mix(-ext, len + ext, aC.x);
  vec3 p = aA + dir * along, side;
  if (abs(aX.x - 8.0) < 0.5) side = vec3(0.0, 1.0, 0.0);
  else if (abs(aX.x - 4.0) < 0.5 || abs(aX.x - 7.0) < 0.5) side = normalize(vec3(-dir.z, 0.0, dir.x));
  else { side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0); }
  vec3 wp = p + side * aC.y * H;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = H; vViewZ = mv.z; vW = aW; vX = aX; vWp = wp;
  gl_Position = projectionMatrix * mv;
}`;

const PFRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uT;
${HASH}
${NOISE}
${ARC_RAMP}
in float vAlong, vAcross, vLen, vHalf, vViewZ;
in vec4 vW, vX; in vec3 vWp;
out vec4 fxColor;
void main() {
  float kind = vX.x, age = vX.y, heat = vX.z, ex = vX.w;
  float k = vW.y, seed = vW.w, H = vHalf;
  float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  float r = length(vec2(vAcross, o)), s = r / H;
  vec4 c = vec4(0.0);
  if (kind > 7.5) {
    if (kind < 8.5) {
      // the shock's wall: a translucent upright sheet, a crisp bright lip on top, a dark violet line under it, bands of
      // light running up it
      float y = vAcross / H * 0.5 + 0.5;
      float lip = smoothstep(0.84, 0.95, y) * (1.0 - smoothstep(0.97, 1.0, y));
      float dark = exp(-pow((y - 0.79) / 0.035, 2.0));
      float bands = smoothstep(0.75, 1.0, fract(y * 3.0 - uT * 5.0 + seed * 0.1));
      float body = 0.35 + 0.35 * (1.0 - y);
      float a = (body + bands * 0.2 + lip * 1.0 + dark * 0.7) * smoothstep(0.0, 0.06, y) * k;
      vec3 col = mix(vec3(0.75, 0.03, 0.9), vec3(2.3, 1.3, 2.5), lip);
      col = mix(col, vec3(0.16, 0.02, 0.2), dark * (1.0 - lip));
      c = vec4(col * a, min(a, 0.95));
    } else {
      // a thrown strand of the released magic: pointed at its tip, widest just behind it, a white-hot core, a dark
      // violet edge
      float u = vLen > 1e-4 ? vAlong / vLen : 0.5;
      if (u < 0.0 || u > 1.0) discard;
      float w = H * (u < 0.75 ? u / 0.75 : (1.0 - u) / 0.25);
      float sa = abs(vAcross) / max(w, 1e-4);
      if (sa > 1.0) discard;
      float core = exp(-sa * sa * 14.0) * smoothstep(0.1, 0.5, u);
      vec3 col = mix(arcRamp(heat + 0.3), vec3(2.4, 1.7, 2.6), core);
      col = mix(col, vec3(0.16, 0.02, 0.2), smoothstep(0.62, 0.9, sa));
      float a = (0.85 + 0.15 * core) * k;
      c = vec4(col * a, a);
    }
    float sc = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
    fxColor = c * clamp((sc + vViewZ) / 0.12, 0.0, 1.0); return;
  }
  if (kind > 3.5 && kind < 4.5) {
    // the floor's sheen over the outer ring (Expose): faint and broken inside, a soft brighter band about the ring, laid
    // out behind a front (age: how far out it has reached, 0..1)
    float n = fbm3(vec3(vWp.x * 1.6, seed * 0.13, vWp.z * 1.6) + uT * 0.3);
    float se = s + 0.06 * (n - 0.5);
    if (se > 1.04) discard;
    float laid = smoothstep(age + 0.05, age - 0.05, se);
    // (the edge band in the same colour, feathering out, gone with the rest: no lingering outline)
    float edge = smoothstep(0.6, 0.93, se) * (1.0 - smoothstep(0.93, 1.03, se));
    float inside = (0.06 + 0.25 * smoothstep(0.5, 0.8, n)) * (1.0 - smoothstep(0.85, 1.0, se)) * ex;
    float a = (edge * 0.3 + inside * 0.4) * laid * k;
    c = vec4(vec3(0.7, 0.04, 0.72) * a, a);
    fxColor = c; return;
  }
  if (kind > 6.5) {
    // a band of a discrete ring on the floor: a crisp bright line on a saturated magenta band, its edges dark violet
    if (s > 1.0) discard;
    float line = exp(-s * s * 30.0), fill = 1.0 - smoothstep(0.55, 0.95, s), dark = exp(-pow((s - 0.78) / 0.14, 2.0));
    vec3 col = mix(arcRamp(0.5), arcRamp(heat), line);
    col = mix(col, vec3(0.16, 0.02, 0.2), dark * (1.0 - line));
    float a = min(1.0, line * 0.9 + fill * 0.5 + dark * 0.45) * k;
    c = vec4(col * a, a);
    fxColor = c; return;
  }
  if (s >= 1.0) discard;
  if (kind < 0.5) {
    // a soft glow: ex the share that covers (alpha), the rest added light
    float g = max(0.0, (exp(-s * s * 3.0) - 0.05) / 0.95);
    c.rgb = arcRamp(heat) * g * k;
    c.a = g * ex * k;
  } else if (kind < 1.5) {
    // a tendril: a white-hot core (half-width ex) in magenta, its edge dark violet so it reads on stone
    float core = ex > 0.0 ? exp(-(r / ex) * (r / ex) * 1.8) : 0.0;
    float g = smoothstep(1.0, 0.55, s);
    vec3 col = mix(arcRamp(heat), vec3(0.2, 0.025, 0.24), smoothstep(0.45, 0.9, s));
    c.rgb = (col * g + arcRamp(max(0.0, heat - 0.3)) * core) * k;
    c.a = min(1.0, g * 0.9 + core * 0.5) * k;
  } else if (kind < 2.5) {
    // the orb: a ball of plasma seen face on, the core white-hot, ridged tendrils turning in its magenta body, a dark
    // violet rim line (ex: how fast it churns)
    float lx = vLen > 1e-4 ? (vAlong - 0.5 * vLen) / (0.5 * vLen + H) : vAlong / H;
    vec2 uv = vec2(lx, vAcross / H);
    float ca = cos(uT * ex), sa = sin(uT * ex);
    vec2 ruv = vec2(ca * uv.x - sa * uv.y, sa * uv.x + ca * uv.y);
    float n = fbm3(vec3(ruv * 2.4, seed * 0.11 + uT * 1.3)), rid = 1.0 - abs(2.0 * n - 1.0);
    float core = exp(-s * s * 16.0);
    vec3 body = arcRamp(0.46 + 0.3 * s - 0.45 * smoothstep(0.7, 0.97, rid));
    vec3 col = mix(body, vec3(3.2, 2.8, 3.4), core);
    col = mix(col, vec3(0.2, 0.025, 0.24), smoothstep(0.8, 0.95, s));
    c.rgb = col * k;
    c.a = smoothstep(1.0, 0.93, s) * k;
  } else if (kind < 3.5) {
    // a soft cloud of the released magic: torn by the noise, magenta cooling to violet (heat)
    float n = fbm3(vWp * 1.8 + vec3(seed * 0.17, uT * 0.6, 0.0));
    float m = smoothstep(0.0, 0.5, (1.0 - s) + (n - 0.55) * 0.9);
    float a = m * 0.6 * k;
    c = vec4(arcRamp(heat + 0.2 * (0.5 - n)) * a, a);
  } else if (kind < 5.5) {
    // a spark: a fine streak, brightest at its head
    float v = vLen > 1e-4 ? clamp(vAlong / vLen, 0.0, 1.0) : 1.0;
    float head = 0.35 + 0.65 * v * v;
    float g = exp(-s * s * 5.0), rim = exp(-s * s * 2.0);
    c.rgb = (arcRamp(heat + 0.2 * (1.0 - v)) * g * 1.2 + vec3(0.3, 0.03, 0.36) * (rim - g)) * head * k;
    c.a = rim * 0.85 * head * k;
  } else {
    // a rune: a diamond with a bar through it, turning (age: its turn), a dark violet line round it
    vec2 uv = vec2(vAlong, vAcross) / H;
    float ca = cos(age), sa = sin(age);
    uv = vec2(ca * uv.x - sa * uv.y, sa * uv.x + ca * uv.y);
    float dm = abs(uv.x) + abs(uv.y);
    float outl = 1.0 - smoothstep(0.08, 0.14, abs(dm - 0.68));
    float bar = (1.0 - smoothstep(0.07, 0.12, abs(uv.x))) * (1.0 - smoothstep(0.5, 0.56, abs(uv.y)));
    float g = max(outl, bar);
    float rim = max(1.0 - smoothstep(0.14, 0.24, abs(dm - 0.68)), (1.0 - smoothstep(0.12, 0.2, abs(uv.x))) * (1.0 - smoothstep(0.56, 0.64, abs(uv.y))));
    c.rgb = (arcRamp(heat) * g + vec3(0.2, 0.025, 0.24) * (rim - g)) * k;
    c.a = rim * k;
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
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...this.u, uSeed: { value: 0 } }, vertexShader: PVERT, fragmentShader: PFRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.name = 'missile.arcane';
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
/** Thrown out under drag: at a s of T, D far; fast at once, slowing smoothly (it fades before it would stop). */
const thrown = (a: number, D: number, k: number, T: number): number => D * (1 - Math.exp(-k * a)) / (1 - Math.exp(-k * T));
const UP: V3 = [0, 1, 0];

/** An orb's frame and timing at one moment. */
interface Ball {
  r: MissileRec; n: number; R: number; sp: number; dir: V3; side: V3;
  /** s since it left; s it flew (to the end, or now); s since it ended (-1 in flight). */
  tau: number; fl: number; imp: number;
  head: V3; tail: number; floor: number;
  /** The splash's rings (outer radii, u): the impact on the end; the reduced and the outer centred 0.3 of their own on. */
  rg: [number, number, number];
}

export class ArcaneBoulder implements MissileLook {
  readonly group = new THREE.Group();
  readonly after = 2.0;
  private B = new Pieces();
  private vols: PlasmaVol[] = [];
  private jolt = new THREE.Vector3();
  private hits: { t: number; n: number; ux: number; uz: number }[] = [];

  constructor(private heightAt: HeightAt) {
    this.group.add(this.B.mesh);
    for (let i = 0; i < MAX_VOL; i++) { const v = new PlasmaVol(); this.vols.push(v); this.group.add(v.mesh); }
  }

  /** Where rock r's centre is at s into its flight. */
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
      const n = r.n, R = r.r * 0.95 * K.k.uKSize.v;
      const head = this.at(r, fl);
      const tail = Math.min(sp * fl, (2.0 + 0.9 * n) * K.k.uKTail.v);
      const rg = ringsOf(r);
      const b: Ball = { r, n, R, sp, dir, side, tau, fl, imp, head, tail, floor: this.heightAt(head[0], head[2]), rg };
      if (imp >= 0) this.hits.push({ t: r.end, n: rg[2], ux: dir[0], uz: dir[2] });
      if (mode === 0 || mode === 3) { if (vi < MAX_VOL) this.plasmaVol(this.vols[vi++], b, td, mode === 0); }
      if (mode !== 0) this.orb(b, td);
      if (mode === 1) this.ribbons(b);
      else if (mode === 2) this.comet(b);
      for (const h of r.through) this.pierce(b, h);
      if (imp >= 0) {
        this.blastCommon(b, mode);
        if (mode === 1) this.blades(b);
        else if (mode === 3) this.release(b);
        else if (mode === 2) this.steps(b);
        if (K.k.uKRings.v > 0.5) this.ringLines(b);
      }
      const Lk = K.k.uKLight.v;
      if (imp < 0) lights?.add(head[0], head[1], head[2], 0xd050ff, (1 + 1.2 * n) * Lk, 2.5 + 0.6 * n);
      else if (imp < 0.8) {
        const [r1, r2, r3] = rg, f = add(head, dir, 0.3 * r2);
        if (imp < 0.3) lights?.add(head[0], head[1], head[2], 0xffc8ff, (4 + 6 * r1) * Math.exp(-imp / 0.05) * Lk, r1 + 2);
        lights?.add(f[0], f[1], f[2], 0xff50f0, (2 + 1.2 * r3) * Math.exp(-imp / 0.2) * Lk, r3 + 1.5);
      }
    }
    for (const c of charges) {
      const dir: V3 = [c.ax, 0, c.az], R = c.r * 0.95 * K.k.uKSize.v, p: V3 = [c.x, c.y, c.z];
      if (mode === 0) { if (vi < MAX_VOL) this.plasmaCharge(this.vols[vi++], p, dir, R, c, td); }
      else {
        const Rc = R * (0.35 + 0.65 * c.k);
        this.B.seg(L_ORB, p, p, Rc, 1, c.seat * 7 + 3, P.orb, 0, 0, 5);
        this.B.seg(L_GLOW, p, p, Rc * 2.4, 0.55, c.seat, P.glow, 0, 0.35, 0.2);
      }
      this.chargeBits(p, R, c, td);
      lights?.add(c.x, c.y, c.z, 0xd050ff, (1 + 4 * c.k) * K.k.uKLight.v, 3);
    }
    for (let i = vi; i < MAX_VOL; i++) this.vols[i].mesh.visible = false;
    this.B.end();
  }

  /** Debug (knob rings): the sim's three rings as lines on the floor. */
  private ringLines(b: Ball): void {
    const { r, head, dir, floor } = b;
    b.rg.forEach((rad, i) => {
      const c = add(head, dir, i === 0 ? 0 : 0.3 * rad), M = 64;
      for (let s = 0; s < M; s++) {
        const a0 = (s / M) * 6.2832, a1 = ((s + 1) / M) * 6.2832;
        this.B.seg(L_SPARK, [c[0] + Math.cos(a0) * rad, floor + 0.05, c[2] + Math.sin(a0) * rad], [c[0] + Math.cos(a1) * rad, floor + 0.05, c[2] + Math.sin(a1) * rad], 0.06, 1, r.seed + i * 100 + s, P.spark, 0, i * 0.3, 0);
      }
    });
  }

  // ---- mode 0 ----

  private plasmaVol(v: PlasmaVol, b: Ball, td: number, headOn: boolean): void {
    const u = v.u, { R, imp, head, dir, side, r } = b;
    u.uHeadOn.value = headOn ? 1 : 0;
    const [r1, r2, r3] = b.rg;
    u.uR1.value = r1; u.uR2.value = r2; u.uR3.value = r3; u.uWash.value = K.k.uKWash.v;
    // squash and stretch (front, back, across against the radius): squashed as it leaves the charge, drawn out in flight,
    // flattened against what it hits
    if (imp >= 0) u.uHS.value.set(0.6, 0.85, 1.25);
    else { const k = smooth(0, 0.07, b.tau); u.uHS.value.set(0.85 + 0.1 * k, 0.85 + 0.85 * k, 1.15 - 0.27 * k); }
    u.uFlown.value = b.fl * b.sp;
    u.uP.value.set(head[0], head[1], head[2]); u.uDir.value.set(dir[0], 0, dir[2]); u.uSide.value.set(side[0], 0, side[2]);
    u.uR.value = R; u.uTail.value = Math.max(0.05, b.tail); u.uImp.value = imp; u.uChg.value = -1; u.uClock.value = td;
    u.uSalt.value = (r.seed % 97) * 0.37; u.uSeed.value = r.seed % 997;
    u.uFloorL.value = b.floor + 0.02 - head[1];
    let lox = -(Math.min(b.tail * 1.2, b.fl * b.sp) + R * 1.3);
    const T = [u.uT0.value, u.uT1.value];
    for (let i = 0; i < 2; i++) {
      const h = r.through[i];
      if (!h) { T[i].set(0, 0, 0, 0); continue; }
      const dx = h.x - head[0], dz = h.z - head[2], ua = dx * dir[0] + dz * dir[2], za = dx * side[0] + dz * side[2];
      T[i].set(ua, za, td - h.t, 1);
      lox = Math.min(lox, ua - R * 4);
    }
    const hit = imp >= 0, Ro = Math.max(r2, r3);
    if (hit) lox = Math.min(lox, -Ro * 0.75, -r2 * 1.1, -r1 * 1.3);
    const zw = hit ? Math.max(R * 3, Ro * 1.06, r2 * 1.1) : R * 2.2;
    u.uLo.value.set(lox, b.floor - head[1], -zw);
    u.uHi.value.set(hit ? Math.max(1.35 * Ro, 0.3 * r2 * K.k.uKWash.v + 1.1 * r2) + R : R * 2.6, R * 2.0 + (hit ? 0.6 + 0.6 * r2 : 0), zw);
    v.mesh.visible = imp < 1.0;
  }

  private plasmaCharge(v: PlasmaVol, p: V3, dir: V3, R: number, c: ChargeRec, td: number): void {
    const u = v.u;
    u.uP.value.set(p[0], p[1], p[2]); u.uDir.value.set(dir[0], 0, dir[2]); u.uSide.value.set(-dir[2], 0, dir[0]);
    u.uR.value = R; u.uTail.value = 0.05; u.uImp.value = -1; u.uChg.value = c.k; u.uClock.value = td; u.uSalt.value = c.seat * 3.1;
    u.uHS.value.set(1, 1, 1); u.uR3.value = 0; u.uHeadOn.value = 1;
    u.uT0.value.set(0, 0, 0, 0); u.uT1.value.set(0, 0, 0, 0);
    const fy = this.heightAt(p[0], p[2]);
    u.uFloorL.value = fy + 0.02 - p[1];
    u.uLo.value.set(-R * 1.5, Math.max(fy - p[1], -R * 1.5), -R * 1.5); u.uHi.value.set(R * 1.5, R * 1.6, R * 1.5);
    v.mesh.visible = true;
  }

  // ---- modes 1 and 2 ----

  /** The orb: squashed as it leaves the charge, drawn out in flight, flattened for the instant it strikes; a halo round it. */
  private orb(b: Ball, td: number): void {
    const { r, R, dir, imp, head, tau } = b;
    if (imp > 0.05) return;
    let along: number, across: number;
    if (imp >= 0) { along = 0.8; across = 1.15; }
    else { const k = smooth(0, 0.07, tau); along = 0.92 + 0.26 * k; across = 1.08 - 0.12 * k; }
    const H = R * across, ext = Math.max(0, R * along - H);
    const k = imp >= 0 ? 1 - imp / 0.05 : 1;
    this.B.seg(L_ORB, add(head, dir, -ext * 1.5), add(head, dir, ext * 0.5), H, k, r.seed, P.orb, 0, 0, 7);
    this.B.seg(L_GLOW, add(head, dir, -R * 0.4), head, R * 2.1, 0.55 * k, r.seed + 1, P.glow, 0, 0.42, 0.22);
    void td;
  }

  /** Mode 1: ribbon tendrils whipping back off the orb along where it passed, and afterimage rings left on its path. */
  private ribbons(b: Ball): void {
    const { r, n, R, sp, side, tau, fl, imp } = b;
    const flown = fl * sp, fade = imp < 0 ? 1 : Math.exp(-imp / 0.07);
    if (fade > 0.01) {
      const J = 4 + n, M = 12;
      for (let j = 0; j < J; j++) {
        const sd = r.seed * 0.31 + j * 5.7, th = (j / J) * 6.2832 + hash(sd) * 0.8, ph = hash(sd + 1) * 6.2832;
        const Lj = b.tail * (0.55 + 0.45 * hash(sd + 2)), amp = 0.6 + 0.4 * hash(sd + 3);
        const ct = Math.cos(th), st = Math.sin(th);
        let prev: V3 | null = null;
        for (let m = 0; m <= M; m++) {
          const d = Lj * m / M;
          if (d > flown) break;
          const s = d / Math.max(Lj, 1e-3), base = this.at(r, fl - d / sp);
          // the whip travels back along the tendril (its phase moves with time and distance)
          const A = R * (0.15 + 0.95 * s) * amp, w1 = Math.sin(ph + d * 2.4 - tau * 16), w2 = Math.cos(ph * 1.7 + d * 1.6 - tau * 11) * 0.45;
          const ox = ct * w1 - st * w2, oy = st * w1 + ct * w2;
          const p: V3 = [base[0] + side[0] * ox * A, base[1] + oy * A * 0.8, base[2] + side[2] * ox * A];
          if (prev) {
            const half = R * (0.2 * Math.pow(1 - s, 1.2) + 0.018);
            this.B.seg(L_BODY, prev, p, half, fade * (1 - smooth(0.7, 1, s)), sd + m, P.strand, 0, 0.12 + 0.6 * s, half * 0.35);
          }
          prev = p;
        }
      }
      // the soft body of the tail: a glow as wide as the orb, tapering
      for (let m = 0; m < 6; m++) {
        const d0 = b.tail * 0.6 * m / 6, d1 = b.tail * 0.6 * (m + 1) / 6;
        if (d0 > flown) break;
        const s = d0 / Math.max(b.tail * 0.6, 1e-3);
        this.B.seg(L_GLOW, this.at(r, fl - d0 / sp), this.at(r, fl - Math.min(d1, flown) / sp), R * (1.1 * (1 - s) + 0.1), 0.45 * fade, r.seed + 40 + m, P.glow, 0, 0.35 + 0.4 * s, 0.25);
      }
    }
    // afterimage rings: one left every 1.2 u of the path, upright across it, widening and going out
    const gap = 1.2, life = 0.22;
    const k0 = Math.max(1, Math.floor((tau - life) * sp / gap)), k1 = Math.floor(flown / gap);
    for (let k = k0; k <= k1; k++) {
      const a = tau - (k * gap) / sp;
      if (a < 0 || a > life) continue;
      const q = a / life, c = this.at(r, (k * gap) / sp), rad = R * (1.05 + 0.9 * q), M = 18;
      for (let s = 0; s < M; s++) {
        const a0 = (s / M) * 6.2832, a1 = ((s + 1) / M) * 6.2832;
        const p0 = add(add(c, side, Math.cos(a0) * rad), UP, Math.sin(a0) * rad), p1 = add(add(c, side, Math.cos(a1) * rad), UP, Math.sin(a1) * rad);
        this.B.seg(L_BODY, p0, p1, 0.03 + 0.008 * n, Math.pow(1 - q, 1.5) * 0.85, r.seed + k * 31 + s, P.strand, 0, 0.2 + 0.3 * q, 0.012);
      }
    }
  }

  /** Mode 2: a comet of sparks and motes shed off the orb, keeping a little of its speed, flung out and going out. */
  private comet(b: Ball): void {
    const { r, n, R, sp, dir, tau, fl, imp } = b;
    const rate = 150 + 40 * n, life = 0.16 + 0.05 * n;
    const k0 = Math.max(0, Math.floor((tau - life) * rate)), k1 = Math.floor(fl * rate);
    for (let k = k0; k <= k1; k++) {
      const ts = k / rate, a = tau - ts;
      if (a < 0 || a > life || ts > fl) continue;
      const q = a / life, sd = r.seed * 0.13 + k * 7.77;
      // a direction off the orb's surface (mostly its back half and sides)
      const u1 = hash(sd) * 2 - 1, ph = hash(sd + 1) * 6.2832, ss = Math.sqrt(1 - u1 * u1);
      const out: V3 = [b.side[0] * ss * Math.cos(ph) + dir[0] * (u1 * 0.5 - 0.5), ss * Math.sin(ph), b.side[2] * ss * Math.cos(ph) + dir[2] * (u1 * 0.5 - 0.5)];
      const p0 = add(this.at(r, ts), out, R * 0.8);
      const vo = 1.2 + 2.2 * hash(sd + 2), fw = sp * 0.12;
      const pos = (t: number): V3 => { const g = (1 - Math.exp(-6 * t)) / 6; return [p0[0] + (out[0] * vo + dir[0] * fw) * g, p0[1] + out[1] * vo * g - 0.6 * t * t, p0[2] + (out[2] * vo + dir[2] * fw) * g]; };
      const p = pos(a), pb = pos(Math.max(0, a - 0.03));
      const kind = hash(sd + 3) < 0.25 ? P.glow : P.spark;
      const half = (kind === P.glow ? R * 0.35 : 0.025 + 0.02 * hash(sd + 4)) * (1 - 0.5 * q);
      this.B.seg(kind === P.glow ? L_GLOW : L_SPARK, pb, p, half, Math.pow(1 - q, 1.2) * (kind === P.glow ? 0.6 : 1), sd, kind, 0, 0.05 + 0.75 * q, 0.35);
    }
    // the bright wake: a thin line of light from the orb back along its path, emerging as it passes
    const fade = imp < 0 ? 1 : Math.exp(-imp / 0.06), L = b.tail * 0.7, flown = fl * sp;
    for (let m = 0; m < 6 && fade > 0.01; m++) {
      const d0 = L * m / 6, d1 = Math.min(L * (m + 1) / 6, flown);
      if (d0 > flown) break;
      const s = d0 / Math.max(L, 1e-3);
      this.B.seg(L_GLOW, this.at(r, fl - d0 / sp), this.at(r, fl - d1 / sp), R * (0.75 * (1 - s) + 0.08), 0.7 * fade, r.seed + 60 + m, P.glow, 0, 0.15 + 0.5 * s, 0.35);
    }
  }

  // ---- the blast ----

  /** How far from the end the ring `rad` (centred 0.3 of it on along the line) reaches in the direction at angle th from the line. */
  private far(rad: number, th: number): number {
    const s = Math.sin(th);
    return 0.3 * rad * Math.cos(th) + Math.sqrt(Math.max(0, rad * rad * (1 - 0.09 * s * s)));
  }

  private ud(b: Ball, th: number): V3 { return [b.dir[0] * Math.cos(th) + b.side[0] * Math.sin(th), 0, b.dir[2] * Math.cos(th) + b.side[2] * Math.sin(th)]; }

  /** Every mode: the flash, sparks thrown out to the outer ring, and the floor's sheen over it (Expose). */
  private blastCommon(b: Ball, mode: number): void {
    if (mode === 3) return;
    const { r, n, R, imp, head, floor, dir } = b, [r1, r2, r3] = b.rg;
    if ((mode === 1 || mode === 2) && imp < 0.16) {
      // the flash and the pop: the shell breaking (the volume draws its own)
      const q = imp / 0.16;
      this.B.seg(L_GLOW, head, head, Math.max(r1, R) * (1.0 + 1.6 * q), 1 - q, r.seed + 5, P.glow, 0, 0.1 + 0.35 * q, 0.5);
      if (imp < 0.06) this.B.seg(L_ORB, head, head, R * (1 + 7 * imp), 1 - imp / 0.06, r.seed, P.orb, 0, 0, 7);
    }
    const m = Math.round(16 + 5 * n + 3 * r3);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.53 + j * 4.3, T = 0.32 + 0.18 * hash(sd + 1), a = imp - 0.02 * hash(sd);
      if (a < 0 || a > T) continue;
      const q = a / T, th = (hash(sd + 2) - 0.5) * 6.2832, D = this.far(r3, th) * (0.7 + 0.35 * hash(sd + 3)), ud = this.ud(b, th);
      const up = 0.2 + 1.3 * hash(sd + 4);
      const pos = (t: number): V3 => { const d = thrown(t, D, 7, T), g = d / D; return [head[0] + ud[0] * d, Math.max(floor + 0.03, head[1] + up * g - 1.4 * t * t), head[2] + ud[2] * d]; };
      this.B.seg(L_SPARK, pos(Math.max(0, a - 0.025)), pos(a), 0.03 + 0.012 * n, 1 - q * q, sd, P.spark, 0, 0.05 + 0.5 * q, 0);
    }
    // the sheen: laid out behind a front that reaches the outer ring in about a fifth of a second, gone by 1.3 s
    if (r3 > 0 && imp < 1.3) {
      const c = add(head, dir, 0.3 * r3);
      this.B.seg(L_FLOOR, [c[0], floor + 0.03, c[2]], [c[0], floor + 0.03, c[2]], r3, 1 - smooth(0.1, 0.45, imp), r.seed + 9, P.sheen, Math.min(1.05, 1.05 * (1 - Math.exp(-imp / 0.07))), 0, 1);
    }
    // clouds of the released magic, thrown on over the reduced ring (modes 1 and 2; the volume is mode 0's)
    if (mode === 0 || mode === 3) return;
    const mc = 8 + 2 * n;
    for (let j = 0; j < mc; j++) {
      const sd = r.seed * 0.71 + j * 13.1, T = 0.55 + 0.3 * hash(sd + 1), a = imp - 0.03 * hash(sd);
      if (a < 0 || a > T) continue;
      const q = a / T, th = (hash(sd + 2) - 0.5) * 6.2832 * 0.85, D = this.far(r2, th) * (0.35 + 0.5 * hash(sd + 3)) * K.k.uKWash.v;
      const d = thrown(a, D, 5, T), ud = this.ud(b, th);
      const p: V3 = [head[0] + ud[0] * d, floor + 0.35 + 0.5 * hash(sd + 4) * (1 - q) + (head[1] - floor - 0.35) * Math.exp(-a / 0.08), head[2] + ud[2] * d];
      this.B.seg(L_CLOUD, p, add(p, ud, -0.3 * (1 - q)), (0.3 + 0.12 * r2) * (0.6 + 0.8 * q), Math.pow(1 - q, 1.6) * 0.85, sd, P.cloud, 0, 0.3 + 0.5 * q, 0);
    }
  }

  /**
   * Mode 3: the release, discrete magic, not gas. The break (a white flash over the impact ring, the orb's rim split into
   * arcs opening downrange, 0-70 ms); a magic circle flashed on the floor; strands of the released magic thrown out (most
   * in a forward fan, a few to the sides and back), their roots drawn in after their tips, gone by 150 ms; the shock (a
   * broken low wall with a bright lip, thrown out under drag to the outer ring, its centre shifting on 0.3 of its radius,
   * fading as it nears the edge), leaving afterimage rings on the floor as it steps out; then a faint violet residue.
   */
  private release(b: Ball): void {
    const { r, n, R, imp: i, head, floor, dir } = b, [r1, r2, r3] = b.rg, wash = K.k.uKWash.v;
    // the flash: white, as wide as the reduced ring, gone in a twentieth of a second (brief, so it never reads as a puff)
    // the brand: a disc burned on the floor over the reduced ring, white at its heart, saturated magenta, a dark violet
    // rim, gone in a third of a second
    if (i < 0.32) {
      const q = i / 0.32, c: V3 = [head[0] + dir[0] * 0.15 * r2, floor + 0.045, head[2] + dir[2] * 0.15 * r2];
      this.B.seg(L_FLOOR, c, c, r2 * (0.75 + 0.3 * (1 - Math.exp(-i / 0.04))), Math.pow(1 - q, 1.6), r.seed + 9, P.band, 0, 0.42, 0);
    }
    if (i < 0.035) {
      const q = i / 0.035;
      this.B.seg(L_GLOW, head, head, Math.max(Math.min(r2 * 1.1, 1.8), R * 2.5), 1 - q * q, r.seed + 5, P.glow, 0, 0.05 * q, 1.0);
      if (i < 0.03) this.B.seg(L_ORB, head, head, R * (1.2 + 20 * i), 1 - i / 0.03, r.seed, P.orb, 0, 0, 7);
    }
    // the pressure shell: a hard white-cored ring at chest height thrown out to the reduced ring under drag, thinning
    if (i < 0.16) {
      const q = i / 0.16, D = Math.max(R, thrown(i, r2 * 1.05, 30, 0.16)), c = add(head, dir, 0.3 * D), M = 40;
      const y = floor + 0.5 + 0.1 * n;
      for (let s = 0; s < M; s++) {
        const a0 = (s / M) * 6.2832, a1 = ((s + 1) / M) * 6.2832;
        this.B.seg(L_BODY, [c[0] + Math.cos(a0) * D, y, c[2] + Math.sin(a0) * D], [c[0] + Math.cos(a1) * D, y, c[2] + Math.sin(a1) * D], (0.12 + 0.03 * n) * (1 - 0.7 * q), Math.pow(1 - q, 1.3), r.seed + s, P.strand, 0, 0.3, 0.04 * (1 - q) + 0.01);
      }
    }
    if (i < 0.07) {
      const q = i / 0.07;
      for (let a3 = 0; a3 < 3; a3++) {
        const c0 = (a3 / 3) * 6.2832 + hash(r.seed + a3) * 0.8, span = 1.3;
        let prev: V3 | null = null;
        for (let s = 0; s <= 5; s++) {
          const th = c0 + (s / 5 - 0.5) * span, ud = this.ud(b, th), rad = R * (1 + 3.5 * q * (1.3 + 0.7 * Math.cos(th)));
          const p: V3 = [head[0] + ud[0] * rad, head[1] + (s / 5 - 0.5) * R * 0.4, head[2] + ud[2] * rad];
          if (prev) this.B.seg(L_BODY, prev, p, 0.07 * (1 - q) + 0.02, 1 - q, r.seed + a3 * 10 + s, P.strand, 0, 0.35, 0.02);
          prev = p;
        }
      }
    }
    // the magic circle on the floor where it struck: two rings and glyphs, swelling a little and going out
    if (i < 0.5) {
      const q = i / 0.5, k = Math.min(1, 1.5 * Math.pow(1 - q, 1.5)), c: V3 = [head[0], floor + 0.04, head[2]];
      for (const [f, hw] of [[1.1, 0.1], [0.68, 0.07]] as const) {
        const rad = Math.max(r1, 0.4) * f * (1 + 0.3 * q), M = 28;
        for (let s = 0; s < M; s++) {
          const a0 = (s / M) * 6.2832, a1 = ((s + 1) / M) * 6.2832;
          this.B.seg(L_FLOOR, [c[0] + Math.cos(a0) * rad, c[1], c[2] + Math.sin(a0) * rad], [c[0] + Math.cos(a1) * rad, c[1], c[2] + Math.sin(a1) * rad], hw, k, r.seed + s, P.band, 0, 0.1 + 0.3 * q, 0);
        }
      }
      for (let g = 0; g < 6; g++) {
        const th = (g / 6) * 6.2832 + i * 3, rad = Math.max(r1, 0.4) * 0.89 * (1 + 0.3 * q);
        const p: V3 = [c[0] + Math.cos(th) * rad, floor + 0.12, c[2] + Math.sin(th) * rad];
        this.B.seg(L_SPARK, p, p, 0.1 + 0.015 * n, k, r.seed + g, P.rune, th, 0.15, 0);
      }
    }
    // the throws: three long in a narrow forward fan (two lifted to chest height), two to the sides, two short ones back
    const m = 8 + 3 * n;
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.83 + j * 5.1, g = j % 7, T = 0.09 + 0.06 * hash(sd), a = i - 0.005 - 0.012 * hash(sd + 1);
      if (a < 0 || a > T) continue;
      const q = a / T;
      const th = g < 3 || g > 6 ? (hash(sd + 2) - 0.5) * 0.6 : g < 5 ? (g === 3 ? 1 : -1) * (1.1 + 0.5 * hash(sd + 2)) : Math.PI + (hash(sd + 2) - 0.5) * 0.8;
      const D = this.far(r2, th) * (g < 3 || g > 6 ? 1.2 * wash : g < 5 ? 0.8 : 0.5) * (0.85 + 0.3 * hash(sd + 3)) * (0.8 + 0.08 * n);
      const ud = this.ud(b, th), tip = thrown(a, D, 25, T), root = tip * Math.pow(q, 0.7) * (0.75 + 0.2 * hash(sd + 6));
      const yT = g < 2 ? floor + 1.5 : floor + 0.6 + 0.5 * hash(sd + 4), yR = head[1] + (yT - head[1]) * 0.5;
      const pr: V3 = [head[0] + ud[0] * root, yR, head[2] + ud[2] * root], pt: V3 = [head[0] + ud[0] * tip, yT, head[2] + ud[2] * tip];
      this.B.seg(L_BODY, pr, pt, (0.18 + 0.02 * n) * (1 - 0.4 * q), 1 - smooth(0.6, 1, q), sd, P.shard, 0, 0.15 + 0.35 * q, 0);
    }
    // sparks: thrown out mostly downrange, slowing as they go, falling
    const ms = Math.round(12 + 6 * n + 2 * r3);
    for (let j = 0; j < ms; j++) {
      const sd = r.seed * 0.53 + j * 4.3, T = 0.3 + 0.2 * hash(sd + 1), a = i - 0.015 * hash(sd);
      if (a < 0 || a > T) continue;
      const q = a / T, th = (hash(sd + 2) - 0.5) * (hash(sd + 5) < 0.6 ? 1.6 : 6.2832), D = this.far(r3, th) * (0.6 + 0.4 * hash(sd + 3)), ud = this.ud(b, th);
      const up = 0.3 + 1.4 * hash(sd + 4);
      const pos = (t: number): V3 => { const d = thrown(t, D, 9, T), g = d / D; return [head[0] + ud[0] * d, Math.max(floor + 0.03, head[1] + up * g - 1.4 * t * t), head[2] + ud[2] * d]; };
      this.B.seg(L_SPARK, pos(Math.max(0, a - 0.03)), pos(a), 0.035 + 0.012 * n, 1 - q * q, sd, P.spark, 0, 0.05 + 0.4 * q, 0);
    }
    // the shock: a broken low wall thrown out to the outer ring (80% of the way in 75 ms), stepping afterimage rings
    // (never halting: fast out, then still drifting on as it fades, its facets going as they cross the outer ring)
    const T = 0.4, Dw = (t: number): number => r3 * (0.85 * (1 - Math.exp(-Math.max(0, t) / 0.05)) + 0.5 * Math.max(0, t));
    const a = i - 0.01;
    if (a >= 0 && a < T) {
      const q = a / T, D = Dw(a), c = add(head, dir, 0.3 * D), M = Math.max(24, Math.round(D * 9));
      for (let s = 0; s < M; s++) {
        if (hash(r.seed + s * 1.7) < 0.18) continue;
        const a0 = (s / M) * 6.2832, a1 = ((s + 1) / M) * 6.2832, am = (a0 + a1) / 2;
        const fwd = Math.cos(am) * dir[0] + Math.sin(am) * dir[2];
        const h = (0.45 + 0.1 * n) * (0.75 + 0.25 * fwd) * (1 - 0.4 * q);
        const k = Math.pow(1 - q, 1.6) * (0.6 + 0.4 * hash(r.seed + s * 3.1)) * (1 - smooth(0.92, 1.08, D / r3 + 0.15 * hash(r.seed + s * 5.3)));
        const p0: V3 = [c[0] + Math.cos(a0) * D, floor + h * 0.5, c[2] + Math.sin(a0) * D], p1: V3 = [c[0] + Math.cos(a1) * D, floor + h * 0.5, c[2] + Math.sin(a1) * D];
        this.B.seg(L_BODY, p0, p1, h * 0.5, k, r.seed + s, P.wall, 0, 0, 0);
        this.B.seg(L_FLOOR, [p0[0], floor + 0.04, p0[2]], [p1[0], floor + 0.04, p1[2]], 0.2 + 0.05 * n, k, r.seed + s, P.band, 0, 0.2, 0);
      }
    }
    for (let st = 1; st <= 6; st++) {
      const ts = 0.01 + st * 0.04, ag = i - ts, life = 0.16;
      if (ag < 0 || ag > life) continue;
      const D = Dw(ts - 0.01), c = add(head, dir, 0.3 * D), M = Math.max(24, Math.round(D * 9)), k = Math.pow(1 - ag / life, 1.5) * 0.6;
      for (let s = 0; s < M; s++) {
        const a0 = (s / M) * 6.2832, a1 = ((s + 1) / M) * 6.2832;
        this.B.seg(L_FLOOR, [c[0] + Math.cos(a0) * D, floor + 0.035, c[2] + Math.sin(a0) * D], [c[0] + Math.cos(a1) * D, floor + 0.035, c[2] + Math.sin(a1) * D], 0.06 + 0.015 * n, k, r.seed + st * 50 + s, P.band, 0, 0.35, 0);
      }
    }
    // the residue: faint dark violet threads rising and thinning over about a second and a half (never a live hazard)
    for (let j = 0; j < 4 + n; j++) {
      const sd = r.seed * 0.41 + j * 7.3, born = 0.15 + 0.25 * hash(sd), life = 1.1 + 0.4 * hash(sd + 1), ag = i - born;
      if (ag < 0 || ag > life) continue;
      const q = ag / life, th = (hash(sd + 2) - 0.5) * 3.5, ud = this.ud(b, th), d = this.far(r2, th) * (0.2 + 0.6 * hash(sd + 3));
      const p: V3 = [head[0] + ud[0] * d, floor + 0.3 + 0.3 * hash(sd + 4) + 0.25 * ag, head[2] + ud[2] * d];
      this.B.seg(L_BODY, p, [p[0], p[1] + 0.3 + 0.2 * q, p[2]], 0.05, 0.45 * Math.sin(Math.PI * Math.min(1, q * 1.2)), sd, P.strand, 0, 0.7, 0.012);
    }
  }

  /** Mode 1: curling blades of magic flung out over the reduced ring, and runes spun out. */
  private blades(b: Ball): void {
    const { r, n, imp, head, floor } = b, r2 = b.rg[1];
    const m = 5 + 2 * n;
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.91 + j * 3.7, T = 0.42 + 0.12 * hash(sd + 1), a = imp - 0.02 * hash(sd);
      if (a < 0 || a > T) continue;
      const q = a / T, th0 = (j / m) * 6.2832 + hash(sd + 2) * 0.6, curl = (hash(sd + 3) < 0.5 ? -1 : 1) * (0.6 + 0.5 * hash(sd + 3));
      const D = this.far(r2, th0) * (0.8 + 0.35 * hash(sd + 4)) * K.k.uKWash.v, d = thrown(a, D, 6, T), span = 0.45 + 0.2 * hash(sd + 5);
      const y = floor + 0.25 + 0.7 * hash(sd + 6) + (head[1] - floor) * Math.exp(-a / 0.1) * 0.5;
      const S = 6;
      let prev: V3 | null = null;
      for (let s = 0; s <= S; s++) {
        const f = s / S, th = th0 + curl * q * 0.8 + (f - 0.5) * span, rr = d * (1 - 0.12 * f), ud = this.ud(b, th);
        const p: V3 = [head[0] + ud[0] * rr, y + 0.15 * (f - 0.5) * curl, head[2] + ud[2] * rr];
        if (prev) {
          const taper = Math.sin(Math.PI * (f - 0.5 / S));
          const half = (0.04 + 0.012 * n) * (1 - 0.6 * q) * (0.3 + 0.7 * taper);
          this.B.seg(L_BODY, prev, p, half, Math.pow(1 - q, 1.3), sd + s, P.strand, 0, 0.22 + 0.5 * q, half * 0.25);
        }
        prev = p;
      }
    }
    for (let j = 0; j < 1 + Math.floor(n / 2); j++) {
      const sd = r.seed * 0.29 + j * 8.1, T = 0.5 + 0.15 * hash(sd + 1), a = imp - 0.03;
      if (a < 0 || a > T) continue;
      const q = a / T, th = (hash(sd + 2) - 0.5) * 6.2832, D = this.far(r2, th) * (0.6 + 0.4 * hash(sd + 3)), ud = this.ud(b, th), d = thrown(a, D, 6, T);
      const p: V3 = [head[0] + ud[0] * d, floor + 0.7 + 0.5 * hash(sd + 4) - 0.3 * q, head[2] + ud[2] * d];
      this.B.seg(L_SPARK, p, p, 0.14 + 0.02 * n, Math.pow(1 - q, 1.5), sd, P.rune, th + a * 12, 0.1 + 0.3 * q, 0);
    }
  }

  /** Mode 2: the blast as discrete magic rings stepping out (the impact, the reduced, the outer), each leaving an afterimage. */
  private steps(b: Ball): void {
    const { r, imp, head, floor, dir } = b;
    const at = [0, 0.06, 0.12];
    b.rg.forEach((rad, k) => {
      const a = imp - at[k], life = 0.32 + 0.12 * k;
      if (a < 0 || a > life || rad <= 0) return;
      const q = a / life, c = k === 0 ? head : add(head, dir, 0.3 * rad), M = Math.max(24, Math.round(rad * 14));
      // the ring flashes wide as it appears, then thins and goes out; a fainter afterimage just inside it
      for (const [f, kk] of [[1, 1], [0.9, 0.4]] as const) {
        const R0 = rad * f, half = (0.06 + 0.16 * Math.exp(-a / 0.05)) * (k === 2 ? 0.8 : 1);
        for (let s = 0; s < M; s++) {
          const a0 = (s / M) * 6.2832, a1 = ((s + 1) / M) * 6.2832;
          this.B.seg(L_FLOOR, [c[0] + Math.cos(a0) * R0, floor + 0.04, c[2] + Math.sin(a0) * R0], [c[0] + Math.cos(a1) * R0, floor + 0.04, c[2] + Math.sin(a1) * R0], half, Math.pow(1 - q, 1.5) * kk * (k === 2 ? 0.75 : 1), r.seed + k * 100 + s, P.band, 0, 0.05 + 0.45 * q + 0.1 * k, 0);
        }
      }
    });
  }

  /** A charged orb going through a body: a pop of magic carried on past it, sparks thrown on. */
  private pierce(b: Ball, h: MissileRec['through'][number]): void {
    const { r, n, R, dir } = b, t0 = b.tau - (h.t - r.t0);
    if (t0 < 0 || t0 > 0.45) return;
    const fy = this.heightAt(h.x, h.z), p: V3 = [h.x + dir[0] * 0.5 * (1 - Math.exp(-t0 / 0.08)), fy + r.y, h.z + dir[2] * 0.5 * (1 - Math.exp(-t0 / 0.08))];
    this.B.seg(L_GLOW, p, p, R * (1.5 + 4 * t0), Math.exp(-t0 / 0.1), r.seed + h.who, P.glow, 0, 0.1 + t0, 0.4);
    for (let j = 0; j < 8 + 2 * n; j++) {
      const sd = r.seed * 0.37 + h.who * 11 + j * 9.3, T = 0.25 + 0.15 * hash(sd + 1);
      if (t0 > T) continue;
      const q = t0 / T, th = (hash(sd + 2) - 0.5) * 1.8, ud = this.ud(b, th), D = 1.2 + 1.6 * hash(sd + 3), up = 0.3 + 0.9 * hash(sd + 4);
      const pos = (t: number): V3 => { const d = thrown(t, D, 7, T); return [h.x + ud[0] * d, Math.max(fy + 0.03, fy + r.y + up * d / D - 1.4 * t * t), h.z + ud[2] * d]; };
      this.B.seg(L_SPARK, pos(Math.max(0, t0 - 0.025)), pos(t0), 0.03, 1 - q * q, sd, P.spark, 0, 0.05 + 0.5 * q, 0);
    }
  }

  /** Every mode's charge: streaks drawn in spiralling to the orb, and runes orbiting it, tightening as it fills. */
  private chargeBits(p: V3, R: number, c: ChargeRec, td: number): void {
    const n = c.n;
    for (let j = 0; j < 10 + 3 * n; j++) {
      const sd = c.seat * 17 + j * 3.3, P0 = 0.38 - 0.12 * c.k, t = ((td + hash(sd) * P0) / P0) % 1;
      const th0 = hash(sd + 1) * 6.2832, r0 = R * (3 + 1.5 * hash(sd + 2)), y0 = (hash(sd + 3) - 0.5) * R * 2.5;
      const pos = (f: number): V3 => { const e = f * f, rr = r0 * (1 - e) + R * 0.4 * e, th = th0 + 2.5 * f; return [p[0] + Math.cos(th) * rr, p[1] + y0 * (1 - e), p[2] + Math.sin(th) * rr]; };
      this.B.seg(L_SPARK, pos(Math.max(0, t - 0.08)), pos(t), 0.025, smooth(0, 0.2, t) * (1 - smooth(0.85, 1, t)) * (0.4 + 0.6 * c.k), sd, P.spark, 0, 0.1 + 0.3 * (1 - t), 0);
    }
    const nr = 2 + n;
    for (let j = 0; j < nr; j++) {
      const th = (j / nr) * 6.2832 + td * (2 + 2.5 * c.k), rr = R * (2.4 - 0.9 * c.k);
      const q: V3 = [p[0] + Math.cos(th) * rr, p[1] + Math.sin(th * 2 + j) * R * 0.3, p[2] + Math.sin(th) * rr];
      this.B.seg(L_SPARK, q, q, 0.1 + 0.02 * n, 0.5 + 0.5 * c.k, c.seat * 5 + j, P.rune, th, 0.15, 0);
    }
  }

  shake(t: number): THREE.Vector3 | null {
    this.jolt.set(0, 0, 0);
    for (const h of this.hits) {
      const s = t - h.t;
      if (s < 0 || s > 0.3 || h.n < 2) continue;
      const a = Math.min(0.06, 0.013 * (h.n - 1.6)) * Math.exp(-s / 0.07) * Math.cos(s * 70);
      this.jolt.x += h.ux * a; this.jolt.z += h.uz * a;
    }
    return this.jolt;
  }

  reset(): void { this.B.begin(); this.B.end(); for (const v of this.vols) v.mesh.visible = false; this.hits.length = 0; }
  dispose(): void { this.B.dispose(); for (const v of this.vols) v.dispose(); }
}
