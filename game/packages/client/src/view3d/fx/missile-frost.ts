/**
 * The Frost boulder (Earth's missile carrying Cold): a packed snowball, not a rock with frost on it. Earth gives the
 * shape (a heavy ball the sim's rock's size, flying dead straight and fast); Cold gives all of the material
 * (spell-look.md ## Cold): white snow with blue-grey shading and a dark steel line for contrast on the pale floor.
 * Spec and rounds: docs/reference/spell-critiques/2026-12-03-frost-boulder.md.
 *
 * - **Flight:** the ball tumbling slowly, shedding fine powder that starts as wide as the ball, tapers, hangs where the
 *   ball passed and sinks (never rises).
 * - **Charge:** a small snowball forming at the staff, powder drawn in to it (ChargeRec).
 * - **Impact:** the ball breaks into chunks of packed snow thrown on the way it flew, and the frost puff rolls ON along
 *   the flight line, sinking and spreading low over the sim's splash disc (MissileRec.splash, effects.ts splash: radius
 *   SHAPES.splashRadius + splashPerRune a carried rune past the first, centred half its radius ahead of where the flight
 *   ended), then thins over about two seconds.
 *   The bodies' Chilled is drawn by body-frost.ts.
 *
 * By `mode` (the structure, knob `3d.missile.frost.mode`):
 * 0. a toon snowball mesh (lumpy, three stepped tones, a steel rim) and a ray-marched powder volume (the trail, the
 *    puff, the bursts), lit by a probe toward the sun so its shade is blue-grey, not flat white;
 * 1. all volume: the packed head is the densest part of the same ray-marched snow, so the ball, its powder and its
 *    puff are one material;
 * 2. the toon snowball mesh shedding the Frost spray's painted mist puffs (the smoke flipbook in cold tones) as its
 *    trail, and a wash of them as the puff.
 * Every mode: chunks of packed snow on the hit (toon meshes), a few flakes settling after it.
 *
 * Everything is a pure function of (td, the records): rollback and frozen frames draw the same.
 */
import * as THREE from 'three';
import { EL } from '@wizard-sim/sim';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { ChargeRec, MissileLook, MissileRec } from './missile-look';
import { hash, type V3 } from './lightning';
import { knobUniforms } from './knobs3d';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

const K = knobUniforms('3d.missile.frost', {
  uKMode: [3, { min: 0, max: 3, step: 1, help: 'the structure: 0 a toon snowball in ray-marched powder, 1 all ray-marched snow (the head the densest part), 2 a toon snowball shedding painted mist puffs, 3 mode 2\'s ball and trail with a ray-marched rolling front of powder as the hit' }],
  uKSize: [1, { min: 0.5, max: 1.6, help: 'the ball against the sim rock\'s radius' }],
  uKTrail: [1, { min: 0.3, max: 2.5, help: 'the powder trail\'s length' }],
  uKWash: [1, { min: 0.3, max: 2, help: 'how far the puff rolls on the way the ball flew' }],
  uKLight: [1, { min: 0, max: 3, help: 'the cold light of the hit' }],
});

const G = 9.8;
/** The splash's radius when a record has none (config.ts SHAPES.splashRadius) and its growth per extra Cold rune. */
const PUFF_R = 1.4, PUFF_PER = 0.3;
/** Volumes (modes 0 and 1): one per ball in flight, ending or charging. */
const MAX_VOL = 8;
/** The sun's direction (the kit's sun: view3d.ts, up and to the west and south). */
const SUN: V3 = [-0.53, 0.71, 0.39];

// ---- the snow volume (modes 0 and 1) -----------------------------------------------------------------------------------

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
// uImp: s since it ended (-1 in flight); uChg: the charge 0..1 (-1 not charging); uFloorL: the floor in the frame (u)
uniform float uClock, uR, uTail, uImp, uChg, uFloorL, uFlown, uSalt, uSpeed, uRp, uWash, uHead, uTumble, uLife;
// uFront: the puff as a rolling front (mode 3) instead of a cloud; uTrailOn: the volume draws the trail
uniform float uFront, uTrailOn;
// bursts where a charged ball went through a body: (u along the frame, z across, s since, 1 if set)
uniform vec4 uT0, uT1;
in vec3 vWorld;
out vec4 fxColor;
const vec3 SUNW = normalize(vec3(${SUN.join(', ')}));
vec3 SUNL;
float gHead = 0.0, gN = 0.5;

// the puff at impact time i: its centre and radii in the frame (it rolls on, sinks to the floor and spreads low)
void puffAt(float i, out vec3 c, out vec3 rad) {
  float e1 = 1.0 - exp(-i / 0.16), e2 = 1.0 - exp(-i / 0.3);
  c = vec3(uWash * uRp * 0.55 * e2, mix(0.0, uFloorL + 0.1, e1), 0.0);
  rad = vec3(mix(uR * 1.2, uRp, e2), mix(uR * 1.15, 0.5 + 0.06 * uRp, e1), mix(uR * 1.2, uRp * 0.88, e2));
}
// the front's place along the line at impact time i (u from the break): from just behind the break, fast, then slowing,
// to the far edge of the sim's disc (centred half its radius on, so its far edge is 1.5 radii on)
float frontAt(float i) { return uRp * (-0.5 + 2.1 * uWash * (1.0 - exp(-i / 0.15))) + 0.12 * i; }
// mode 3's puff: ONE low wash of powder over the sim's whole disc, laid down behind a front that rolls on along the line
// from the break (a blast wave in a snowy landscape); the front is the wash's own leading edge, billowing taller while
// it runs and settling into it, so it never parts from the haze behind; it all thins over two seconds. A burst of
// powder at the break for its first moments.
float frontB(vec3 l) {
  float i = uImp, yF = l.y - uFloorL;
  // the disc: radius uRp, centred half of it on along the line
  float rr = length(vec2(l.x - 0.5 * uRp, l.z)) / uRp;
  // the front is an arc, its middle (on the line) leading
  float zq = l.z / uRp, f = frontAt(i), dx = l.x - f + 0.5 * uRp * zq * zq;
  // laid down behind the front
  float laid = smoothstep(0.2 * uRp, -0.15 * uRp, dx);
  // the leading edge billows up while it runs, then sinks into the wash
  float crest = exp(-dx * dx / (0.08 * uRp * uRp)) * (1.0 - smoothstep(0.25, 0.9, i));
  float H = (0.32 + 0.07 * uRp) * (1.0 - 0.3 * smoothstep(0.3, 1.5, i)) + (0.18 + 0.05 * uRp) * crest;
  // a steep edge just inside the disc, so with the noise's tearing the wash's edge lies on the disc's
  float d = (1.08 - max(rr, yF / H)) * 2.2 + 0.35 * crest - 3.0 * (1.0 - laid) - 2.2 * smoothstep(0.7, 2.3, i);
  // the break: a burst at the ball, carried on and gone in a quarter second
  vec3 bq = (l - vec3(max(frontAt(i), 0.0) * 0.5, -0.5 * smoothstep(0.0, 0.2, i), 0.0)) / vec3(uR * (1.2 + 3.0 * i), uR * (1.1 + 1.0 * i), uR * (1.2 + 2.0 * i));
  return max(d, (1.0 - length(bq)) * 1.3 - 3.0 * smoothstep(0.08, 0.28, i));
}
float puffB(vec3 l) {
  if (uImp < 0.0) return -3.0;
  if (uFront > 0.5) return frontB(l);
  vec3 c, rad; puffAt(uImp, c, rad);
  vec3 q = (l - c) / rad;
  // heavier toward the front: it washes on, it doesn't sit on the impact
  return (1.0 - length(q)) * 1.25 + 0.3 * smoothstep(-0.6, 0.8, q.x) - 1.7 * smoothstep(0.35, 1.25, uImp);
}
// the powder trail: as wide as the ball where it leaves it, tapering, sinking with the time since the ball passed
float trailB(vec3 l) {
  if (uTrailOn < 0.5 || l.x > uR * 0.2 || -l.x > uFlown) return -3.0;
  float d = max(-l.x, 0.0), s = d / max(uTail, 0.05);
  if (s > 1.0) return -3.0;
  float ag = d / max(uSpeed, 1.0) + max(uImp, 0.0);
  float rt = uR * (0.95 * pow(1.0 - s, 0.75) + 0.04) * (1.0 + 0.5 * ag);
  float cy = -(0.3 * ag + 1.1 * ag * ag);
  float q = length(vec2((l.y - cy) / (rt * 0.85), l.z / rt));
  return (1.0 - q) - 1.2 * smoothstep(0.6, 1.0, s) - 2.2 * smoothstep(0.2, uLife, ag);
}
float burstB(vec3 l, vec4 T) {
  if (T.w < 0.5 || T.z > 0.9) return -3.0;
  float s = T.z, e = 1.0 - exp(-s / 0.15);
  vec3 c = vec3(T.x + 1.1 * uWash * e, -0.6 * e, T.y);
  vec3 rad = vec3(uR * (1.0 + 2.2 * e), uR * (0.9 + 0.6 * e), uR * (0.9 + 1.4 * e));
  return (1.0 - length((l - c) / rad)) * 1.2 - 2.0 * smoothstep(0.3, 0.85, s);
}
// the charge: powder spiralling in to a ball forming at the staff
float chargeB(vec3 l) {
  float Rc = uR * (0.35 + 0.65 * uChg), rr = length(l.xz);
  // a thin, broken spiral of powder (not a disc): narrow across, standing a little, torn by the noise
  float ring = 1.0 - abs(rr - Rc * (1.3 + 0.4 * fract(atan(l.z, l.x) / 6.2832 + uClock * 1.1))) / (Rc * 0.32) - abs(l.y) / (Rc * 0.45);
  return max(ring * 0.9, uHead > 0.5 ? (1.0 - length(l) / Rc) * 1.4 : -3.0);
}
// the head (mode 1): a shell of powder drawn out behind into the trail (a teardrop) round a packed core
float headB(vec3 l) {
  if (uHead < 0.5 || uImp >= 0.0) return -3.0;
  vec3 q = l; if (q.x < 0.0) q.x /= 2.4;
  return (1.0 - length(q) / (uR * 1.12)) * 1.4;
}
float shape(vec3 l) {
  if (uChg >= 0.0) return chargeB(l);
  return max(max(max(trailB(l), puffB(l)), max(burstB(l, uT0), burstB(l, uT1))), headB(l));
}
// density at l (the noise fixed in the world: the powder hangs where the ball passed, the puff's rolls carried on with it)
float snow(vec3 l) {
  gHead = 0.0;
  float base = shape(l);
  if (base < -0.8) return 0.0;
  vec3 np;
  float tear = 1.5;
  if (uChg >= 0.0) {
    float a = atan(l.z, l.x), rr = length(l.xz);
    np = vec3(cos(a - uClock * 7.0 + rr * 4.0) * 2.0, l.y * 4.0, sin(a - uClock * 7.0 + rr * 4.0) * 2.0 + rr * 5.0 - uClock * 3.0);
    tear = 1.6;
  } else {
    float i = max(uImp, 0.0);
    vec3 c, rad; puffAt(i, c, rad);
    // the puff's own rolls move on with it; the trail's stay put
    float carry = uImp < 0.0 ? 0.0 : uFront > 0.5 ? (frontAt(i) + 0.5 * uRp) * 0.7 : c.x * 0.8;
    // the front's noise streaked along the line (wash lines); the trail's round
    np = vec3((l.x + uFlown - carry) * (uFront > 0.5 && uImp >= 0.0 ? 0.6 : 1.7), (l.y - uFloorL) * 2.6 + i * 1.3, l.z * 2.6) + uSalt;
    tear = uFront > 0.5 && uImp >= 0.0 ? 1.2 + 0.8 * smoothstep(0.15, 1.1, i) : 1.4 + 1.6 * smoothstep(0.15, 1.1, i);
  }
  vec3 wq = np * 0.5 + vec3(3.1, 7.7, 1.3) + uClock * vec3(0.4, -0.5, 0.3);
  np += (vec3(vnoise3(wq), vnoise3(wq + 4.7), vnoise3(wq + 9.1)) - 0.5) * 1.3;
  float n = fbm3(np * 1.3);
  gN = n;
  float d = base + (n - 0.5) * tear;
  // the packed head: its own lumps, turning with the tumble; a hard edge, near opaque
  float hb = headB(l);
  if (hb > -0.5) {
    float ca = cos(uTumble), sa = sin(uTumble);
    vec3 r = vec3(ca * l.x - sa * l.y, sa * l.x + ca * l.y, l.z) / uR;
    float h = (1.0 - length(r) / 0.8) + (fbm3(r * 2.2 + uSalt) - 0.5) * 0.4;
    if (h > 0.0) { gHead = 1.0; return 30.0 * h + 2.0; }
    // the shell: powder streaming back round the core in streaks that wind with the tumble
    float st = vnoise3(vec3(l.x / uR * 1.2,atan(l.y, l.z) * 2.5 + uTumble * 0.4, uSalt));
    float sd = hb * 3.0 + (st - 0.5) * 2.4;
    if (sd > d) { d = sd; gHead = 0.5; }
  }
  return max(d, 0.0);
}
vec3 snowCol(float lv) {
  // stepped tones (toon), softened a little: white lit, pale blue, blue-grey shade
  vec3 lit = vec3(1.45, 1.55, 1.68), mid = vec3(0.6, 0.78, 1.08), sh = vec3(0.24, 0.37, 0.66);
  return mix(sh, mix(mid, lit, smoothstep(0.74, 0.82, lv)), smoothstep(0.4, 0.48, lv));
}
void main() {
  SUNL = vec3(dot(SUNW, uDir), SUNW.y, dot(SUNW, uSide));
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec3 lo = vec3(dot(ro - uP, uDir), ro.y - uP.y, dot(ro - uP, uSide)), ld = vec3(dot(rd, uDir), rd.y, dot(rd, uSide));
  vec3 inv = 1.0 / ld, t0 = (uLo - lo) * inv, t1 = (uHi - lo) * inv, tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  // on the hit, look a little past what's behind, so the puff wraps round a body's feet
  tOut = min(tOut, scene / max(dot(rd, fwd), 1e-3) + 0.3 * step(0.0, uImp));
  if (tOut <= tIn) discard;
  float dt = (tOut - tIn) / ${STEPS}.0;
  float t = tIn + dt * rnd(dot(floor(gl_FragCoord.xy), vec2(1.0, 517.0)), 3.0 + fract(uClock * 7.0));
  vec3 colr = vec3(0.0); float acc = 0.0;
  float probe = uR * 0.6 + 0.2;
  for (int i = 0; i < ${STEPS}; i++) {
    vec3 l = lo + ld * t;
    if (l.y > uFloorL) {
      float d = snow(l);
      if (d > 0.0) {
        float lv;
        if (gHead > 0.25 && gHead < 0.75) {
          // the shell: lit as the ball it wraps (its far side in blue-grey shade), see-through
          vec3 nn = normalize(l);
          lv = dot(nn, SUNL) * 0.5 + 0.5 + (gN - 0.5) * 0.5;
          float a = (1.0 - exp(-d * 9.0 * dt)) * smoothstep(0.0, 0.25, d);
          colr += (1.0 - acc) * a * snowCol(lv);
          acc += (1.0 - acc) * a;
          t += dt; continue;
        }
        if (gHead > 0.75) {
          // the head: a ball's light, its lumps breaking the bands, a dark steel line at its silhouette
          vec3 nn = normalize(l);
          lv = dot(nn, SUNL) * 0.5 + 0.5 + (vnoise3(nn * 4.0 + uTumble) - 0.5) * 0.35;
          float facing = abs(dot(nn, -ld));
          vec3 c = snowCol(lv) * mix(1.0, 0.3, smoothstep(0.35, 0.12, facing));
          colr += (1.0 - acc) * c; acc = 1.0; break;
        }
        // mist: shaded where there is more of it toward the sun (a probe of the shape alone), lit on its tops
        float sh = shape(l + SUNL * probe) - shape(l);
        // mode 3's hit: thinner and softer (see-through haze, blue-grey in its body), the edges a long fade
        float fr = uFront * step(0.0, uImp);
        lv = 0.38 - sh * 3.0 + (l.y - uFloorL) * 0.35 + (gN - 0.5) * 1.6 - 0.32 * fr;
        float a = (1.0 - exp(-d * mix(5.5, 3.4, fr) * dt)) * smoothstep(0.0, mix(0.25, 0.55, fr), d);
        colr += (1.0 - acc) * a * snowCol(lv);
        acc += (1.0 - acc) * a;
        if (acc > 0.97) break;
      }
    }
    t += dt;
  }
  if (acc < 0.004) discard;
  fxColor = vec4(colr, acc);
}`;

class SnowVol {
  readonly mesh: THREE.Mesh;
  readonly u = {
    ...FX_U,
    uP: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uSide: { value: new THREE.Vector3(0, 0, 1) },
    uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() },
    uClock: { value: 0 }, uR: { value: 0.3 }, uTail: { value: 1 }, uImp: { value: -1 }, uChg: { value: -1 }, uFloorL: { value: -1.25 },
    uFlown: { value: 0 }, uSalt: { value: 0 }, uSpeed: { value: 16 }, uRp: { value: 1.4 }, uWash: { value: 1 }, uHead: { value: 0 },
    uTumble: { value: 0 }, uLife: { value: 0.6 }, uFront: { value: 0 }, uTrailOn: { value: 1 },
    uT0: { value: new THREE.Vector4() }, uT1: { value: new THREE.Vector4() }, uSeed: { value: 0 },
  };
  constructor() {
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, side: THREE.BackSide }));
    m.depthTest = false;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
    this.mesh.name = 'missile.frost.snow';
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

// ---- packed snow: the ball and its chunks (toon meshes) ---------------------------------------------------------------

const SNOW_VERT = /* glsl */ `
${HASH}
${NOISE}
uniform float uLump;
out vec3 vW, vN, vO;
void main() {
  vec3 d = normalize(position);
  // packed snow: a few broad lumps, finer clods on them, and a grain of small ones (uneven, never a smooth ball)
  float r = length(position) * (1.0 + uLump * ((vnoise3(d * 2.2 + 3.0) - 0.5) * 0.3 + (vnoise3(d * 5.5 + 9.0) - 0.5) * 0.16 + (vnoise3(d * 12.0 + 4.0) - 0.5) * 0.07));
  vec4 w = modelMatrix * instanceMatrix * vec4(d * r, 1.0);
  vW = w.xyz; vO = d;
  vN = normalize(mat3(modelMatrix * instanceMatrix) * d);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/**
 * Packed snow: soft rounded light (the sphere's own normal, with only a little of the lumps' facets, so it never reads
 * as cut ice) in three tones blended softly (white, pale blue, blue-grey), a fine packed grain, and a dark steel line at
 * the silhouette.
 */
const SNOW_FRAG = /* glsl */ `
${HASH}
${NOISE}
in vec3 vW, vN, vO;
out vec4 fxColor;
void main() {
  vec3 nf = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 v = normalize(cameraPosition - vW);
  if (dot(nf, v) < 0.0) nf = -nf;
  vec3 n = normalize(mix(normalize(vN), nf, 0.5));
  float grain = vnoise3(vO * 9.0) - 0.5;
  float d = dot(n, normalize(vec3(${SUN.join(', ')}))) + grain * 0.22;
  vec3 c = mix(vec3(0.27, 0.4, 0.68), mix(vec3(0.66, 0.83, 1.12), vec3(1.42, 1.52, 1.66), smoothstep(0.6, 0.85, d)), smoothstep(0.15, 0.45, d));
  float facing = abs(dot(normalize(vN), v));
  c = mix(c, vec3(0.06, 0.11, 0.24), smoothstep(0.42, 0.12, facing) * 0.5);
  fxColor = vec4(c, 1.0);
}`;

function snowMesh(geo: THREE.BufferGeometry, cap: number, lump: number, name: string): THREE.InstancedMesh {
  const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uSeed: { value: 0 }, uLump: { value: lump } }, vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG }));
  // drawn among the effects (by renderOrder, after the snow volume, which doesn't depth-test), writing depth for its own facets
  m.depthWrite = true;
  const im = new THREE.InstancedMesh(geo, m, cap);
  im.frustumCulled = false; im.renderOrder = 5; im.count = 0; im.name = name;
  return im;
}

// ---- the pieces: painted mist puffs (mode 2) and flakes (every mode) --------------------------------------------------

const P = { sheet: 0, flake: 1 } as const;
const CAP = 900;
const FLOATS = 14;

const PVERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC; in vec4 aW, aX;
out float vAlong, vAcross, vLen, vHalf, vViewZ;
out vec4 vW, vX;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float H = aW.x;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along;
  vec3 side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0);
  vec3 wp = p + side * aC.y * H;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = H; vViewZ = mv.z; vW = aW; vX = aX;
  gl_Position = projectionMatrix * mv;
}`;

const PFRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
uniform sampler2D uSmoke;
${SHEET_GLSL}
in float vAlong, vAcross, vLen, vHalf, vViewZ;
in vec4 vW, vX;
out vec4 fxColor;
void main() {
  float kind = vX.x, age = vX.y, shade = vX.z;
  float k = vW.y, seed = vW.w, H = vHalf;
  vec4 c = vec4(0.0);
  if (kind < 0.5) {
    // a painted puff of cold mist (the Frost spray's), white where thick and lit, blue-grey in its shade
    vec2 q = vec2(vAcross / H * 0.5 + 0.5, clamp((vAlong + H) / (vLen + 2.0 * H), 0.0, 1.0));
    if (fract(seed * 0.618) > 0.5) q.x = 1.0 - q.x;
    float lum = flipbook(uSmoke, q, 0.0, age, 4.0, 1.0).r, m = smoothstep(0.03, 0.6, lum);
    float lv = lum + 0.3 * (1.0 - shade) - 0.15;
    vec3 col = mix(vec3(0.26, 0.4, 0.72), mix(vec3(0.72, 0.9, 1.18), vec3(1.45, 1.55, 1.68), smoothstep(0.55, 0.7, lv)), smoothstep(0.25, 0.4, lv));
    float fade = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.55, 1.0, age));
    float a = m * fade * 0.62 * k;
    c = vec4(col * a, a);
  } else {
    // a flake: a soft white point
    float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
    float s = length(vec2(vAcross, o)) / H;
    if (s >= 1.0) discard;
    float g = smoothstep(1.0, 0.2, s);
    c = vec4(vec3(1.6, 1.7, 1.8) * g, g * 0.8) * k;
  }
  if (c.a < 0.003) discard;
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  fxColor = c * clamp((scene + vViewZ) / 0.3, 0.0, 1.0);
}`;

class Pieces {
  readonly mesh: THREE.Mesh;
  private a = new Float32Array(CAP * 4 * 3); private b = new Float32Array(CAP * 4 * 3);
  private w = new Float32Array(CAP * 4 * 4); private x = new Float32Array(CAP * 4 * 4);
  private buf = new Float32Array(CAP * FLOATS);
  private n = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), c = new Float32Array(CAP * 4 * 2), idx = new Uint32Array(CAP * 6);
    for (let i = 0; i < CAP; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CAP * 4 * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aW', new THREE.BufferAttribute(this.w, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aX', new THREE.BufferAttribute(this.x, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, uSmoke: { value: FIRE_TEX.smokeburn } }, vertexShader: PVERT, fragmentShader: PFRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.name = 'missile.frost.mist';
  }
  begin(): void { this.n = 0; (this.mesh.material as THREE.ShaderMaterial).uniforms.uSmoke.value = FIRE_TEX.smokeburn; }
  /** One piece: p to q (a dot if they meet), `half` its half-width, `k` its strength, `shade` 0 lit .. 1 in shade. */
  seg(p: V3, q: V3, half: number, k: number, seed: number, kind: number, age: number, shade: number): void {
    if (this.n >= CAP || k <= 0.003 || half <= 0) return;
    this.buf.set([p[0], p[1], p[2], q[0], q[1], q[2], half, k, 0, seed % 1000, kind, age, shade, 0], this.n * FLOATS);
    this.n++;
  }
  end(): void {
    for (let i = 0; i < this.n; i++) {
      const f = i * FLOATS;
      for (let v = 0; v < 4; v++) {
        const j = i * 4 + v;
        this.a.set(this.buf.subarray(f, f + 3), j * 3); this.b.set(this.buf.subarray(f + 3, f + 6), j * 3);
        this.w.set(this.buf.subarray(f + 6, f + 10), j * 4); this.x.set(this.buf.subarray(f + 10, f + 14), j * 4);
      }
    }
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aW', 'aX']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const smooth = (e0: number, e1: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const add = (p: V3, d: V3, s: number): V3 => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];

/** A ball's frame and timing at one moment. */
interface Ball {
  r: MissileRec; n: number; cold: number; R: number; Rp: number; sp: number; dir: V3; side: V3;
  /** s since it left; s it flew (to the end, or now); s since it ended (-1 in flight). */
  tau: number; fl: number; imp: number;
  head: V3; tail: number; floor: number;
}

const MAX_BALLS = 12, MAX_CHUNKS = 160;

export class FrostBoulder implements MissileLook {
  readonly group = new THREE.Group();
  readonly after = 2.4;
  private B = new Pieces();
  private vols: SnowVol[] = [];
  private balls: THREE.InstancedMesh;
  private chunks: THREE.InstancedMesh;
  private jolt = new THREE.Vector3();
  private hits: { t: number; n: number; ux: number; uz: number }[] = [];
  private m = new THREE.Matrix4(); private m2 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  private ax = new THREE.Vector3(); private v = new THREE.Vector3(); private s = new THREE.Vector3();
  private nb = 0; private nc = 0;

  constructor(private heightAt: HeightAt) {
    this.balls = snowMesh(new THREE.IcosahedronGeometry(1, 5), MAX_BALLS, 1, 'missile.frost.ball');
    // chunks: a few big facets, squashed (broken packed snow, not pebbles)
    const cg = new THREE.IcosahedronGeometry(1, 1); cg.scale(1, 0.75, 0.9);
    this.chunks = snowMesh(cg, MAX_CHUNKS, 1.6, 'missile.frost.chunks');
    this.group.add(this.B.mesh, this.balls, this.chunks);
    for (let i = 0; i < MAX_VOL; i++) { const v = new SnowVol(); this.vols.push(v); this.group.add(v.mesh); }
  }

  /** Where rock r's centre is at s into its flight. */
  private at(r: MissileRec, s: number): V3 {
    const x = r.x0 + r.vx * s, z = r.z0 + r.vz * s;
    return [x, this.heightAt(x, z) + r.y, z];
  }

  update(td: number, rocks: readonly MissileRec[], charges: readonly ChargeRec[], lights: SpellLights | null): void {
    const mode = Math.round(K.k.uKMode.v);
    this.B.begin(); this.nb = 0; this.nc = 0;
    this.hits.length = 0;
    let vi = 0;
    for (const r of rocks) {
      const tau = td - r.t0;
      if (tau < 0) continue;
      const tEnd = r.end - r.t0, fl = Math.min(tau, tEnd), imp = r.end === Infinity ? -1 : td - r.end;
      if (imp > this.after) continue;
      const sp = Math.hypot(r.vx, r.vz) || 1, dir: V3 = [r.vx / sp, 0, r.vz / sp], side: V3 = [-dir[2], 0, dir[0]];
      const n = r.n, cold = Math.max(1, Math.round(r.share[EL.cold - 1] * n));
      // the sim's splash (every carried rune widens it); the old Cold-only rule if the record has none
      const R = r.r * K.k.uKSize.v, Rp = r.splash > 0 ? r.splash : PUFF_R + PUFF_PER * (cold - 1);
      const head = this.at(r, fl);
      const tail = Math.min(sp * fl, (1.3 + 0.4 * n) * K.k.uKTrail.v * Math.max(0.7, sp / 16));
      const b: Ball = { r, n, cold, R, Rp, sp, dir, side, tau, fl, imp, head, tail, floor: this.heightAt(head[0], head[2]) };
      if (imp >= 0) this.hits.push({ t: r.end, n, ux: dir[0], uz: dir[2] });
      if (mode !== 1 && imp < 0.034) this.ball(b);
      if (mode >= 2) this.sheets(b, mode === 2);
      // mode 3: the volume draws only the hit's rolling front (the painted puffs are the trail)
      if (mode !== 2 && vi < MAX_VOL) this.snowVol(this.vols[vi++], b, td, mode === 1, mode === 3);
      if (imp >= 0) { this.chunksOf(b); this.flakes(b); }
      for (const h of r.through) this.passChunks(b, h);
      // a pale cold light on the hit, on the puff
      if (imp >= 0 && imp < 1) {
        const c = add(head, dir, Rp * 0.5 * K.k.uKWash.v);
        lights?.add(c[0], b.floor + 0.7, c[2], 0x8fd4ff, (1.6 + 0.5 * n) * Math.exp(-imp / 0.35) * K.k.uKLight.v, Rp + 2);
      }
    }
    for (const c of charges) {
      const dir: V3 = [c.ax, 0, c.az], R = c.r * K.k.uKSize.v, p: V3 = [c.x, c.y, c.z];
      const Rc = R * (0.35 + 0.65 * c.k);
      if (mode !== 1) this.place(this.balls, this.nb++, p, Rc, td * 1.5 + c.seat, dir);
      // every mode: powder curling in to the ball forming at the staff (the volume's charge)
      if (vi < MAX_VOL) this.chargeVol(this.vols[vi++], p, dir, R, c, td, mode === 1);
    }
    for (let i = vi; i < MAX_VOL; i++) this.vols[i].mesh.visible = false;
    this.balls.count = Math.min(this.nb, MAX_BALLS); this.balls.instanceMatrix.needsUpdate = true;
    this.chunks.count = Math.min(this.nc, MAX_CHUNKS); this.chunks.instanceMatrix.needsUpdate = true;
    this.B.end();
  }

  /** One snow mesh instance at p, radius `rad`, turned `ang` about the axis across `dir` (tumbling forward). */
  private place(im: THREE.InstancedMesh, i: number, p: V3, rad: number, ang: number, dir: V3, sq: V3 = [1, 1, 1], spin = 0): void {
    if (i >= im.instanceMatrix.count) return;
    this.ax.set(dir[2], 0, -dir[0]);
    this.q.setFromAxisAngle(this.ax, ang);
    this.q2.setFromAxisAngle(this.ax.set(0.3, 1, 0.2).normalize(), spin);
    this.q.multiply(this.q2);
    this.m.compose(this.v.set(p[0], p[1], p[2]), this.q, this.s.set(rad * sq[0], rad * sq[1], rad * sq[2]));
    im.setMatrixAt(i, this.m);
  }

  /**
   * The snowball in flight: tumbling forward slowly (a turn about every five of its widths), stretched along its flight
   * (in the world, not with the tumble) to sell its speed; squashed as it leaves the charge, and flattened against what
   * it hits for the moment before it breaks.
   */
  private ball(b: Ball): void {
    const d = b.fl * b.sp, i = this.nb++;
    if (i >= MAX_BALLS) return;
    this.place(this.balls, i, b.head, b.R, -d / (b.R * 5) - (b.r.seed % 10) * 0.6, b.dir, [1, 1, 1], b.r.seed);
    let along: number, across: number;
    if (b.imp >= 0) { along = 0.84; across = 1.1; }
    else {
      const k = smooth(0, 0.07, b.tau);
      along = 0.85 + (1.4 - 0.85) * k; across = 1.1 + (0.88 - 1.1) * k;
    }
    // the stretch, applied in the world after the tumble: S = across I + (along - across) dir dirᵀ
    const [x, , z] = b.dir, s = along - across, M = this.m2;
    M.set(across + s * x * x, 0, s * x * z, 0, 0, across, 0, 0, s * x * z, 0, across + s * z * z, 0, 0, 0, 0, 1);
    this.balls.getMatrixAt(i, this.m);
    const p = this.v.setFromMatrixPosition(this.m).clone();
    this.m.setPosition(0, 0, 0).premultiply(M).setPosition(p);
    // flattened against the hit: its centre a little back, so its front stays where it struck
    if (b.imp >= 0) this.m.setPosition(p.x - b.dir[0] * b.R * 0.2, p.y, p.z - b.dir[2] * b.R * 0.2);
    this.balls.setMatrixAt(i, this.m);
  }

  // ---- modes 0 and 1 ----

  private snowVol(v: SnowVol, b: Ball, td: number, headInVol: boolean, front: boolean): void {
    const u = v.u, { R, Rp, imp, head, dir, side, r } = b;
    u.uFront.value = front ? 1 : 0; u.uTrailOn.value = front ? 0 : 1;
    const wash = K.k.uKWash.v;
    u.uFlown.value = b.fl * b.sp; u.uSpeed.value = b.sp;
    u.uP.value.set(head[0], head[1], head[2]); u.uDir.value.set(dir[0], 0, dir[2]); u.uSide.value.set(side[0], 0, side[2]);
    u.uR.value = R; u.uTail.value = Math.max(0.05, b.tail); u.uImp.value = imp; u.uChg.value = -1; u.uClock.value = td; u.uWash.value = wash;
    u.uRp.value = Rp; u.uHead.value = headInVol ? 1 : 0; u.uTumble.value = -(b.fl * b.sp) / (R * 5); u.uLife.value = 0.55 + 0.06 * b.n;
    u.uSalt.value = (r.seed % 97) * 0.37; u.uSeed.value = r.seed % 997;
    u.uFloorL.value = b.floor + 0.02 - head[1];
    let lox = -(Math.min(b.tail * 1.2, b.fl * b.sp) + R * 1.3);
    const T = [u.uT0.value, u.uT1.value];
    for (let i = 0; i < 2; i++) {
      const h = r.through[i];
      if (!h) { T[i].set(0, 0, 0, 0); continue; }
      const dx = h.x - head[0], dz = h.z - head[2], ua = dx * dir[0] + dz * dir[2], za = dx * side[0] + dz * side[2];
      T[i].set(ua, za, td - h.t, 1);
      lox = Math.min(lox, ua - R * 2);
    }
    const hit = imp >= 0;
    if (hit) lox = Math.min(lox, -Rp * 0.75);
    u.uLo.value.set(lox, b.floor - head[1], -(hit ? Rp * 1.3 : R * 2.4));
    u.uHi.value.set(hit ? wash * Rp * 2.5 + R : R * 1.6, R * 1.8 + 0.3, hit ? Rp * 1.3 : R * 2.4);
    // mode 3 draws nothing in it before the hit unless a pierce burst is on
    v.mesh.visible = imp < this.after && (!front || imp >= 0 || r.through.length > 0);
  }

  private chargeVol(v: SnowVol, p: V3, dir: V3, R: number, c: ChargeRec, td: number, headInVol: boolean): void {
    const u = v.u;
    u.uP.value.set(p[0], p[1], p[2]); u.uDir.value.set(dir[0], 0, dir[2]); u.uSide.value.set(-dir[2], 0, dir[0]);
    u.uR.value = R; u.uTail.value = 0.05; u.uImp.value = -1; u.uChg.value = c.k; u.uClock.value = td; u.uSalt.value = c.seat * 3.1;
    u.uHead.value = headInVol ? 1 : 0; u.uTumble.value = td * 1.5;
    u.uT0.value.set(0, 0, 0, 0); u.uT1.value.set(0, 0, 0, 0);
    const fy = this.heightAt(p[0], p[2]);
    u.uFloorL.value = fy + 0.02 - p[1];
    u.uLo.value.set(-R * 2.6, Math.max(fy - p[1], -R * 1.4), -R * 2.6); u.uHi.value.set(R * 2.6, R * 1.4, R * 2.6);
    v.mesh.visible = true;
  }

  // ---- mode 2 ----

  /** Painted mist puffs: shed off the ball as its trail, then washed on as the puff. */
  private sheets(b: Ball, puff: boolean): void {
    const { r, n, R, Rp, sp, dir, side, tau, fl, imp } = b, up: V3 = [0, 1, 0];
    // shed off the ball: born on it, keeping a tenth of its speed, sinking, as wide as the ball and shrinking
    // the classic tail: as wide as the ball where it leaves it, narrowing to nothing, and sinking to the floor behind
    const rate = 70 + 16 * n, life = (0.38 + 0.09 * n) * K.k.uKTrail.v;
    const k0 = Math.max(0, Math.floor((tau - life) * rate)), k1 = Math.floor(fl * rate);
    for (let k = k0; k <= k1; k++) {
      const ts = k / rate, a = tau - ts;
      if (a < 0 || a > life || ts > fl) continue;
      const q = a / life, sd = r.seed * 0.13 + k * 7.77;
      // shed off the ball's surface, drifting out a little from the line as it slows, sinking, shrinking and thinning
      const ang = hash(sd) * 6.2832, rad = R * (0.25 + 0.35 * hash(sd + 1)) * (0.6 + 0.8 * q);
      let p = this.at(r, ts);
      const fy = this.heightAt(p[0], p[2]) + 0.12 + 0.1 * hash(sd + 3);
      p = add(add(add(p, side, Math.cos(ang) * rad), up, Math.sin(ang) * rad * 0.4), dir, sp * 0.1 * a - R * 0.5);
      // sinking: settling toward the floor, faster the older it is
      p[1] += (fy - p[1]) * (1 - Math.exp(-a / (0.07 + 0.02 * n)));
      const half = R * (1.25 * Math.pow(1 - q, 3.0) + 0.02) * (0.8 + 0.4 * hash(sd + 2));
      this.B.seg(add(p, dir, half * 0.3), add(p, dir, -half * 0.8), half, (imp < 0 ? 1 : Math.exp(-imp / 0.3)) * Math.pow(1 - q, 0.6), sd, P.sheet, q * 0.8, 0.3 + 0.5 * q);
    }
    // a charged ball going through a body: a burst of mist carried on past it, sinking (mode 3: the volume's burst)
    for (const h of puff ? r.through : []) {
      const t0 = tau - (h.t - r.t0);
      if (t0 < 0 || t0 > 0.9) continue;
      const y0 = this.heightAt(h.x, h.z) + r.y, fy = this.heightAt(h.x, h.z);
      for (let j = 0; j < 8 + 2 * n; j++) {
        const sd = r.seed * 0.37 + h.who * 11 + j * 9.3, t = t0 - hash(sd) * 0.05, life2 = 0.6 + 0.3 * hash(sd + 1);
        if (t < 0 || t > life2) continue;
        const q = t / life2, th = (hash(sd + 2) - 0.5) * 1.4, e = 1 - Math.exp(-t / 0.15);
        const vd: V3 = [dir[0] * Math.cos(th) + side[0] * Math.sin(th), 0, dir[2] * Math.cos(th) + side[2] * Math.sin(th)];
        const p: V3 = [h.x + vd[0] * 1.3 * e, y0 + (fy + 0.35 - y0) * e, h.z + vd[2] * 1.3 * e];
        const half = R * (0.8 + 1.2 * e);
        this.B.seg(add(p, dir, half * 0.4), add(p, dir, -half * 0.4), half, 1 - smooth(0.5, 1, q), sd, P.sheet, q, 0.3 + 0.4 * e);
      }
    }
    if (imp < 0 || !puff) return;
    // the puff: puffs thrown on down the line, slowing, sinking to the floor and spreading over the disc
    const wash = K.k.uKWash.v, m = 18 + 6 * b.cold;
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.71 + j * 13.1, t = imp - hash(sd) * 0.08, life2 = 0.9 + 0.5 * hash(sd + 1);
      if (t < 0 || t > life2) continue;
      const q = t / life2;
      // where it ends up along the line: most of them in a low front that runs on past the break (the disc's far half),
      // a thin tail of them behind; narrower across toward the back, so it reads as a wash, not a mound
      // each puff leaves the break with the ball's momentum and runs on down the line, slowing: none goes back toward
      // the caster; they end over the disc (its far half densest), and keep drifting on, low, as they thin
      const f = Math.pow(hash(sd + 2), 0.6), ua = (0.05 + 1.4 * f) * Rp * wash;
      const za = (hash(sd + 3) - 0.5) * 2 * Rp * (0.25 + 0.6 * f);
      const e = 1 - Math.exp(-t / 0.26), e1 = 1 - Math.exp(-t / 0.14);
      const on = ua * e + 0.4 * t;
      const p: V3 = [b.head[0] + dir[0] * on + side[0] * za * e, b.head[1] + (b.floor + 0.12 + 0.15 * hash(sd + 4) * (1 - f) - b.head[1]) * e1, b.head[2] + dir[2] * on + side[2] * za * e];
      const half = (R * 0.9 + (0.3 + 0.25 * hash(sd + 5)) * e) * (0.85 + 0.3 * q) * (0.8 + 0.35 * f);
      // drawn out along the line while it is moving fast (streaked, a wave rolling on), rounder as it settles
      const st = 1 + 1.6 * (1 - e);
      this.B.seg(add(p, dir, half * 0.4), add(p, dir, -half * 0.6 * st), half, (1 - smooth(0.6, 1, q)) * (0.6 + 0.4 * f), sd, P.sheet, q, 0.2 + 0.6 * e1);
    }
  }

  // ---- every mode ----

  /** The ball breaking: chunks of packed snow thrown on the way it flew, arcing down, crumbling. */
  private chunksOf(b: Ball): void {
    const { r, n, R, dir, side, imp, head, floor } = b;
    if (imp > 0.9) return;
    const m = 10 + 3 * n;
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.63 + j * 7.9, life = 0.3 + 0.3 * hash(sd + 1);
      if (imp > life) continue;
      const th = (hash(sd + 2) - 0.5) * 1.6, spd = 2.5 + 5 * hash(sd + 3), vy = 0.5 + 2.5 * hash(sd + 4);
      const vx = (dir[0] * Math.cos(th) + side[0] * Math.sin(th)) * spd, vz = (dir[2] * Math.cos(th) + side[2] * Math.sin(th)) * spd;
      const y0 = head[1] + (hash(sd + 5) - 0.5) * R;
      // to the floor, then sliding a little and stopping
      const t1 = (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, y0 - floor))) / G;
      const tt = Math.min(imp, t1), slide = Math.max(0, imp - t1);
      const sl = 0.25 * (1 - Math.exp(-slide / 0.1));
      const p: V3 = [head[0] + vx * (tt + sl), Math.max(floor + 0.02, y0 + vy * tt - 0.5 * G * tt * tt), head[2] + vz * (tt + sl)];
      const size = R * (0.18 + 0.24 * hash(sd + 6)) * (1 - smooth(0.4, 1, imp / life));
      if (size < 0.01) continue;
      this.place(this.chunks, this.nc++, p, size, imp * 9 * (hash(sd + 7) - 0.3), dir, [1, 1, 1], sd);
    }
  }

  /** A charged ball going through a body: a few chunks knocked off on past it. */
  private passChunks(b: Ball, h: MissileRec['through'][number]): void {
    const { r, R, dir, side } = b, t0 = b.tau - (h.t - r.t0);
    if (t0 < 0 || t0 > 0.6) return;
    const y0 = this.heightAt(h.x, h.z) + r.y, floor = this.heightAt(h.x, h.z);
    for (let j = 0; j < 4 + b.n; j++) {
      const sd = r.seed * 0.37 + h.who * 11 + j * 9.3, life = 0.35 + 0.2 * hash(sd + 1);
      if (t0 > life) continue;
      const th = (hash(sd + 2) - 0.5) * 1.8, spd = 3 + 4 * hash(sd + 3), vy = 1 + 2 * hash(sd + 4);
      const t = t0, y = Math.max(floor + 0.02, y0 + vy * t - 0.5 * G * t * t);
      const p: V3 = [h.x + (dir[0] * Math.cos(th) + side[0] * Math.sin(th)) * spd * t, y, h.z + (dir[2] * Math.cos(th) + side[2] * Math.sin(th)) * spd * t];
      this.place(this.chunks, this.nc++, p, R * (0.1 + 0.12 * hash(sd + 5)) * (1 - smooth(0.4, 1, t0 / life)), t * 8, dir, [1, 1, 1], sd);
    }
  }

  /** Flakes settling over the puff after the hit. */
  private flakes(b: Ball): void {
    const { r, Rp, dir, side, imp, head, floor } = b;
    for (let j = 0; j < 8 + 3 * b.cold; j++) {
      const sd = r.seed * 0.47 + j * 6.3, born = 0.1 + 0.4 * hash(sd), life = 0.7 + 0.5 * hash(sd + 1), a = imp - born;
      if (a < 0 || a > life) continue;
      const ua = (0.5 + (hash(sd + 2) - 0.5) * 1.5) * Rp * K.k.uKWash.v, za = (hash(sd + 3) - 0.5) * Rp * 1.5;
      const y = floor + (0.4 + 0.9 * hash(sd + 4)) * (1 - a / life) + 0.04;
      const p: V3 = [head[0] + dir[0] * ua + side[0] * za + Math.sin(a * 4 + j) * 0.1, y, head[2] + dir[2] * ua + side[2] * za];
      const tw = hash(sd * 3 + Math.floor(imp * 10));
      this.B.seg(p, p, tw > 0.7 ? 0.06 : 0.035, 1 - smooth(0.7, 1, a / life), sd, P.flake, 0, 0);
    }
  }

  shake(t: number): THREE.Vector3 | null {
    this.jolt.set(0, 0, 0);
    for (const h of this.hits) {
      const s = t - h.t;
      if (s < 0 || s > 0.3 || h.n < 3) continue;
      const a = 0.02 * (h.n - 2) * Math.exp(-s / 0.07) * Math.cos(s * 70);
      this.jolt.x += h.ux * a; this.jolt.z += h.uz * a;
    }
    return this.jolt;
  }

  reset(): void { this.B.begin(); this.B.end(); for (const v of this.vols) v.mesh.visible = false; this.balls.count = 0; this.chunks.count = 0; this.hits.length = 0; }
  dispose(): void {
    this.B.dispose(); for (const v of this.vols) v.dispose();
    for (const im of [this.balls, this.chunks]) { im.geometry.dispose(); (im.material as THREE.Material).dispose(); }
  }
}
