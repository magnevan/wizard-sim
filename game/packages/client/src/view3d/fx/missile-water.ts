/**
 * The Mud ball (Earth's missile carrying Water): a heavy ball of silty water, not a rock that is wet. Earth gives the
 * shape (a heavy ball the sim's rock's size, flying dead straight and fast); Water gives all of the material
 * (spell-look.md ## Water): a translucent teal body with brown-gold silt swirling in it, a white foamy front, pale aqua at
 * its rim, almost no light. Spec and rounds: docs/reference/spell-critiques/2026-12-03-mud-ball.md.
 *
 * - **Flight:** the ball wobbling as liquid does, its front foaming, a tail of water drawn out behind it that tapers,
 *   drips falling out of it and specks of silt.
 * - **Charge:** a ball of water gathering and wobbling at the staff, drops drawn in to it (ChargeRec).
 * - **Impact:** a heavy directional slosh (Water's splash pushes, sim effects.ts splash): the water thrown ON the way the
 *   ball flew, arcing down and slapping onto the floor out to the sim's outer ring (MissileRec.rings, drawn as ONE splash,
 *   its reach the outer ring's), then a wet patch over that ground: a live film for a moment, then dull dark damp with
 *   silt streaks, drying from its edge (never a live hazard). Knob `rings` draws the sim's zones for checking.
 *
 * By `mode` (the structure, knob `3d.missile.water.mode`):
 * 0. one liquid surface: the ball, its tail and the slosh are ray-marched blobs melted together (a signed distance
 *    field), so drops pinch off the tail and the slosh is one body of water spreading and flattening onto the floor;
 * 1. a wobbling ball mesh and particles: the tail is streamers, beads and foam shed off the ball, the slosh a fan of
 *    hundreds of streaks and beads thrown on;
 * 2. a wobbling ball mesh and sheets: the tail a continuous tapering sheet of water (as the Water spray's), the slosh a
 *    fan-shaped sheet whose strands fly on and fall to the floor, torn into beads at its lip;
 * 3. mode 0's liquid ball and tail; the slosh a thin, low liquid sheet smeared on along the line, its front
 *    mode 1's streamers and droplets flung on over it (no foam puffs);
 * 4. mode 0's liquid ball and tail; the landing one travelling crest (a sheet: a thin film back to the break, a
 *    shoulder, a lip curling forward and over the target, one side first), as wide as the outer ring where it is, running
 *    on as the wet patch's front does and collapsing into a film; streamers and a few unequal drops torn off its lip;
 * 5. a water balloon: a solid ball mesh (a murky teal body, a pale rim, a dark outline, so it reads on the sand) with a
 *    tail of drips; on the hit its skin bursts in a flash of foam and the water is flung out at once (petals of sheet,
 *    streamers, blobs of uneven sizes), radial but farther on along the flight, splattering onto the floor;
 * 6. (the default) mode 5's balloon and its one-frame burst, then the Water nova's own splash (water.ts
 *    drawWaterSplash: the foam wall, its beads, the bluish wet floor) as one splash to the outer ring, its centre sliding
 *    on along the flight and its wall taller and beads farther toward the way the ball flew; no drop meshes;
 * 7. mode 5's balloon and burst, then a splash sheet drawn on the floor by a shader (a signed distance field: a film, a
 *    raised rim, fingers tearing into droplets that skid to a stop, lit from the thickness's normals);
 * 8. mode 5's balloon and burst, then the Water spray's sheet (water-sheet.ts) on a radial head, released at once.
 *
 * Everything is a pure function of (td, the records): rollback and frozen frames draw the same.
 */
import * as THREE from 'three';
import { GroundDecal, type HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { ChargeRec, MissileLook, MissileRec } from './missile-look';
import { hash, type V3 } from './lightning';
import { knobUniforms } from './knobs3d';
import { ringsOf } from './missile-fire';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';
import { Slot as WaterSlot, drawWaterSplash, waterSplashFront } from './water';
import { WaterSheet } from './water-sheet';

const K = knobUniforms('3d.missile.water', {
  uKMode: [6, { min: 0, max: 8, step: 1, help: 'the structure: 0 one ray-marched liquid surface (ball, tail and slosh melted together), 1 a ball mesh shedding streamers and beads, the slosh a fan of streaks, 2 a ball mesh with a sheet of water as its tail and a fan-shaped sheet as the slosh, 3 mode 0\'s liquid ball and tail, the slosh a thin liquid sheet under streamers and droplets flung on, 4 mode 0\'s ball and tail, the landing one travelling crest whose lip curls over and on, 5 a solid water balloon that pops: petals of sheet, streamers and blobs flung out, splattering; 6..8 mode 5\'s balloon and burst, then: 6 the Water nova\'s own splash pushed on along the flight, 7 a splash sheet drawn on the floor in a shader (fingers breaking into droplets), 8 the Water spray\'s sheet thrown out all round' }],
  uKLead: [0.6, { min: 0, max: 1, help: 'mode 6: how much taller and farther the nova\'s splash throws on along the flight (and lower behind)' }],
  uKCrown: [0, { min: 0, max: 1, step: 1, help: 'mode 6: also throw mode 5\'s crown of torn sheets after the flash (they read as ice shards)' }],
  uKAhead: [0.2, { min: 0, max: 0.4, help: 'mode 6: how far on along the flight the nova\'s centre slides as it spreads, of the outer ring\'s radius (the sim\'s: 0.3)' }],
  uKSize: [1, { min: 0.5, max: 1.6, help: 'the ball against the sim rock\'s radius' }],
  uKTail: [1, { min: 0.3, max: 2.5, help: 'the tail\'s length' }],
  uKSlosh: [1, { min: 0.4, max: 1.6, help: 'how far the slosh throws on, of the sim\'s outer ring' }],
  uKWet: [1, { min: 0, max: 2, help: 'the wet patch left on the floor' }],
  uKRings: [0, { min: 0, max: 1, step: 1, help: 'debug: draw the sim\'s three splash rings on the floor after the hit' }],
});

const G = 9.8;
/** The sun's direction (the kit's sun: view3d.ts). */
const SUN: V3 = [-0.53, 0.71, 0.39];
const SUN_GLSL = `normalize(vec3(${SUN.join(', ')}))`;

/** Water's colours (spell-look.md ## Water: white foam, pale aqua, deep teal), the silt a muddy gold-brown. */
const WATER_GLSL = /* glsl */ `
const vec3 W_DEEP = vec3(0.004, 0.07, 0.09), W_TEAL = vec3(0.02, 0.24, 0.26), W_PALE = vec3(0.22, 0.58, 0.62);
const vec3 W_FOAM = vec3(1.25, 1.36, 1.4), W_SILT = vec3(0.55, 0.32, 0.08), W_MUD = vec3(0.16, 0.12, 0.06);
`;

/** How far the sim's outer ring reaches from the break in direction th off the flight line (centred 0.3 of it on). */
const farR = (r3: number, th: number): number => 0.3 * r3 * Math.cos(th) + Math.sqrt(Math.max(0, r3 * r3 * (1 - 0.09 * Math.sin(th) ** 2)));
const smooth = (e0: number, e1: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const add = (p: V3, d: V3, s: number): V3 => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];

// ---- the ball (modes 1 and 2, and every charge) ----------------------------------------------------------------------

const BALL_VERT = /* glsl */ `
${HASH}
${NOISE}
uniform float uClock;
in vec4 aW;
out vec3 vW, vN, vO;
out vec4 vX;
void main() {
  vec3 d = normalize(position);
  // liquid: slow broad wobbles, never lumps; a teardrop drawn out behind (-x is behind: the frame's x is the flight)
  float wob = aW.y * ((vnoise3(d * 1.8 + vec3(uClock * 2.6 + aW.x)) - 0.5) * 0.55 + (vnoise3(d * 3.7 + vec3(4.0, uClock * 4.0, aW.x)) - 0.5) * 0.2);
  vec3 p = d * (1.0 + wob);
  if (p.x < 0.0) p.x *= 1.0 + aW.z * (0.6 + 0.4 * (1.0 - abs(d.y)));
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vW = w.xyz; vO = d; vX = aW;
  vN = normalize(mat3(modelMatrix * instanceMatrix) * d);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/**
 * Silty water: deep teal through its middle, pale aqua at its rim (fresnel), brown-gold silt swirling through it, a
 * white foam cap on its front, a small sun glint; see-through in the middle.
 */
const BALL_FRAG = /* glsl */ `
${HASH}
${NOISE}
${WATER_GLSL}
uniform float uClock, uSolid;
in vec3 vW, vN, vO;
in vec4 vX;
out vec4 fxColor;
void main() {
  vec3 nf = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 v = normalize(cameraPosition - vW);
  if (dot(nf, v) < 0.0) nf = -nf;
  vec3 n = normalize(mix(normalize(vN), nf, 0.45));
  float fres = pow(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 1.6);
  vec3 S = ${SUN_GLSL};
  float lit = clamp(dot(n, S) * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = mix(W_DEEP, W_TEAL, 0.35 + 0.5 * lit);
  // the silt: bands swirling round inside, carried back along the flight
  vec3 q = vec3(vO.x * 1.6 + uClock * 2.2, vO.y * 2.4 + 0.6 * sin(vO.z * 3.0 + uClock * 3.0), vO.z * 2.4) + vX.x;
  float s = fbm3(q * 1.4);
  float band = smoothstep(0.42, 0.55, s) * (1.0 - smoothstep(0.6, 0.78, s));
  c = mix(c, W_SILT * (0.7 + 0.6 * lit), band * 0.75);
  c = mix(c, W_PALE, fres * 0.5);
  // foam on the front, torn by noise
  float fn = vnoise3(vO * 5.0 + vec3(uClock * 6.0, 0.0, vX.x));
  float foam = min(vX.w, 1.0) * 0.9 * smoothstep(0.5, 0.85, vO.x + (fn - 0.5) * 0.6);
  c = mix(c, W_FOAM * (0.75 + 0.3 * lit), foam);
  float spec = pow(max(dot(reflect(-v, n), S), 0.0), 30.0);
  c += vec3(1.3, 1.4, 1.4) * spec * (1.0 - foam);
  float a = clamp(mix(0.8, 0.97, fres) + foam, 0.0, 1.0);
  if (uSolid > 0.5) {
    // a solid ball that reads on the sand: a murky teal body, a pale band inside its rim, a dark outline at the edge
    // (rebuilt, not layered on the see-through look: murky, with the silt showing as mud swirls)
    c = mix(W_DEEP, W_TEAL, 0.15 + 0.5 * lit);
    c = mix(c, mix(W_SILT, W_MUD, 0.55) * (0.5 + 0.4 * lit), band * 0.55);
    c = mix(c, W_FOAM * (0.75 + 0.3 * lit), foam * 0.6);
    c = mix(c, W_PALE * (0.7 + 0.4 * lit), smoothstep(0.35, 0.55, fres) * (1.0 - smoothstep(0.6, 0.72, fres)) * 0.3);
    // one soft highlight, from the smooth normal (the wobble's facets would scatter glints and look like glass)
    vec3 ns = normalize(vN);
    c += vec3(0.5, 0.6, 0.6) * pow(max(dot(reflect(-v, ns), S), 0.0), 6.0) * 0.35;
    c = mix(c, vec3(0.004, 0.02, 0.025), smoothstep(0.72, 0.84, fres));
    a = 1.0;
    // the skin bursting (foam over 1.5): the whole ball whitening, bright tear lines running over it (thin lines from
    // a noise's mid level, never spots: repeated dots on a surface are out)
    float fl = clamp(vX.w - 1.5, 0.0, 1.0);
    float tearL = smoothstep(0.07, 0.0, abs(vnoise3(vO * vec3(1.2, 3.5, 3.5) + vec3(vX.x)) - 0.5));
    c = mix(c, W_FOAM * (0.8 + 0.25 * lit), fl * 0.55);
    c = mix(c, W_FOAM * 1.15, fl * tearL);
  }
  fxColor = vec4(c * a, a);
}`;

function ballMesh(cap: number, name: string): { mesh: THREE.InstancedMesh; w: Float32Array } {
  const geo = new THREE.IcosahedronGeometry(1, 5);
  const w = new Float32Array(cap * 4);
  geo.setAttribute('aW', new THREE.InstancedBufferAttribute(w, 4).setUsage(THREE.DynamicDrawUsage));
  const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uSeed: { value: 0 }, uClock: { value: 0 }, uSolid: { value: 0 } }, vertexShader: BALL_VERT, fragmentShader: BALL_FRAG }));
  const im = new THREE.InstancedMesh(geo, m, cap);
  im.frustumCulled = false; im.renderOrder = 5; im.count = 0; im.name = name;
  return { mesh: im, w };
}

// ---- mode 0: the liquid surface (ray-marched blobs) -------------------------------------------------------------------

const NB = 48;
const STEPS = 56;

const VOL_VERT = /* glsl */ `
uniform vec3 uP, uDir, uSide, uLo, uHi;
out vec3 vWorld;
void main() {
  vec3 l = mix(uLo, uHi, position * 0.5 + 0.5);
  vec3 wp = uP + uDir * l.x + vec3(0.0, l.y, 0.0) + uSide * l.z;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const VOL_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
${WATER_GLSL}
uniform vec3 uP, uDir, uSide, uLo, uHi;
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
// each blob: (centre in the frame, radius) and (its stretch along, up, across; its foam 0..1)
uniform vec4 uB[${NB}], uS[${NB}];
uniform int uNB;
uniform float uK, uFloorL, uClock, uSalt;
in vec3 vWorld;
out vec4 fxColor;
float gFoam = 0.0;
float field(vec3 l) {
  float d = 1e3; gFoam = 0.0;
  for (int i = 0; i < ${NB}; i++) {
    if (i >= uNB) break;
    vec3 rr = max(uB[i].w * uS[i].xyz, vec3(1e-3));
    vec3 q = l - uB[i].xyz;
    float k0 = length(q / rr), k1 = length(q / (rr * rr));
    float e = k0 * (k0 - 1.0) / max(k1, 1e-4);
    float h = clamp(0.5 + 0.5 * (e - d) / uK, 0.0, 1.0);
    d = mix(e, d, h) - uK * h * (1.0 - h);
    gFoam = mix(uS[i].w, gFoam, h);
  }
  // a liquid's ripples on the surface, and nothing below the floor (what lands lies flat on it)
  d += (vnoise3(l * 5.0 + vec3(uClock * 3.0, 0.0, uSalt)) - 0.5) * 0.05;
  return max(d, uFloorL - l.y);
}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec3 lo = vec3(dot(ro - uP, uDir), ro.y - uP.y, dot(ro - uP, uSide)), ld = vec3(dot(rd, uDir), rd.y, dot(rd, uSide));
  vec3 inv = 1.0 / ld, t0 = (uLo - lo) * inv, t1 = (uHi - lo) * inv, tn = min(t0, t1);
  float tIn = max(max(max(tn.x, tn.y), tn.z), 0.0), tOut = length(vWorld - ro);
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  tOut = min(tOut, scene / max(dot(rd, fwd), 1e-3));
  if (tOut <= tIn) discard;
  float t = tIn; bool hit = false;
  for (int i = 0; i < ${STEPS}; i++) {
    float d = field(lo + ld * t);
    if (d < 0.004) { hit = true; break; }
    t += max(d * 0.85, 0.006);
    if (t > tOut) break;
  }
  if (!hit) discard;
  vec3 l = lo + ld * t;
  float foam = gFoam;
  vec2 e = vec2(0.01, -0.01);
  vec3 n = normalize(e.xyy * field(l + e.xyy) + e.yyx * field(l + e.yyx) + e.yxy * field(l + e.yxy) + e.xxx * field(l + e.xxx));
  vec3 S = vec3(dot(${SUN_GLSL}, uDir), ${SUN_GLSL}.y, dot(${SUN_GLSL}, uSide));
  float fres = pow(1.0 - clamp(abs(dot(n, -ld)), 0.0, 1.0), 1.6);
  float lit = clamp(dot(n, S) * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = mix(W_DEEP, W_TEAL, 0.35 + 0.5 * lit);
  // broad swirls of silt: the noise bent round so the bands curl, carried back along the flight
  vec3 sp = vec3(l.x * 0.9 + uClock * 1.2, l.y * 1.8, l.z * 1.8) + uSalt;
  sp += 0.8 * vec3(sin(sp.y * 2.0 + uClock), sin(sp.z * 2.0), sin(sp.x * 2.0 - uClock));
  float s = fbm3(sp);
  float band = smoothstep(0.38, 0.48, s) * (1.0 - smoothstep(0.62, 0.78, s));
  c = mix(c, W_SILT * (0.75 + 0.5 * lit), band * 0.9);
  c = mix(c, W_PALE, fres * 0.35);
  float fn = vnoise3(l * 3.5 + vec3(uClock * 5.0, 0.0, uSalt));
  // foam as a lacy rim, strongest at the silhouette (white water torn at the edge), never a solid cap
  float lace = smoothstep(0.45, 0.7, vnoise3(l * 9.0 + vec3(uClock * 4.0, uSalt, 0.0)));
  float f = 0.75 * smoothstep(0.35, 0.75, foam + (fn - 0.5) * 0.6) * (0.35 + 0.65 * fres) * (0.4 + 0.6 * lace);
  c = mix(c, W_FOAM * (0.75 + 0.3 * lit), f);
  c += vec3(1.1, 1.2, 1.2) * pow(max(dot(reflect(ld, n), S), 0.0), 40.0) * (1.0 - f) * 0.7;
  // thin where it lies on the floor: see-through
  float flat_ = smoothstep(0.12, 0.02, l.y - uFloorL);
  float a = clamp(mix(0.9, 0.97, fres) + f, 0.0, 1.0) * mix(1.0, 0.72, flat_);
  fxColor = vec4(c * a, a);
}`;

class LiquidVol {
  readonly mesh: THREE.Mesh;
  readonly u = {
    ...FX_U,
    uP: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uSide: { value: new THREE.Vector3(0, 0, 1) },
    uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() },
    uB: { value: Array.from({ length: NB }, () => new THREE.Vector4()) }, uS: { value: Array.from({ length: NB }, () => new THREE.Vector4()) },
    uNB: { value: 0 }, uK: { value: 0.2 }, uFloorL: { value: -1 }, uClock: { value: 0 }, uSalt: { value: 0 }, uSeed: { value: 0 },
  };
  n = 0;
  constructor() {
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, side: THREE.BackSide }));
    m.depthTest = false;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false;
    this.mesh.name = 'missile.water.liquid';
  }
  /** A blob at l (the frame: along, up, across), radius rad, stretched by st, its foam f. */
  blob(l: V3, rad: number, st: V3, f: number): void {
    if (this.n >= NB || rad <= 0.005) return;
    this.u.uB.value[this.n].set(l[0], l[1], l[2], rad); this.u.uS.value[this.n].set(st[0], st[1], st[2], f); this.n++;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

// ---- mode 2: sheets of water ------------------------------------------------------------------------------------------

const NR = 18, NC = 11, MAX_SHEETS = 16;

const SHEET_VERT = /* glsl */ `
in vec2 aUV; in vec4 aK;
out vec2 vUV; out vec4 vK; out vec3 vW; out float vViewZ;
void main() {
  vUV = aUV; vK = aK; vW = position;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}`;

/**
 * A sheet of silty water (the Water spray's material): translucent teal, thicker in the middle, streaked along the flow,
 * silt in it, its edges and its far end torn by noise into holes and beads; foam on a slosh's leading lip.
 */
const SHEET_FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
${WATER_GLSL}
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar; uniform float uClock;
in vec2 vUV; in vec4 vK; in vec3 vW; in float vViewZ;
out vec4 fxColor;
void main() {
  float along = vUV.x, across = vUV.y, k = vK.x, age = vK.y, fan = vK.z, sd = vK.w;
  float ax = abs(across);
  // streaks along the flow (the tail's run back from the ball, the slosh's run out from the break)
  float flow = vnoise3(vec3(along * 7.0 - uClock * 4.0 * (1.0 - fan), across * 5.0, sd));
  float tear = fbm3(vec3(along * 5.0 + sd, across * 3.0, age * 2.0 + sd * 0.3));
  // torn edges and holes, more of them toward the far end and as it ages
  float edge = 1.0 - smoothstep(0.55 - 0.25 * along, 1.0, ax + (tear - 0.5) * 0.7);
  float ag = min(age, 1.0), thr = 0.64 + 0.15 * (1.0 - along) * (1.0 - ag) - 0.18 * ag;
  float holes = smoothstep(thr, thr + 0.12, tear + 0.1 * along);
  float body = edge * (1.0 - holes * 0.85);
  if (body <= 0.01) discard;
  vec3 c = mix(W_TEAL, W_DEEP, (1.0 - ax) * 0.6);
  c = mix(c, W_PALE, smoothstep(0.5, 0.8, flow) * 0.55 + ax * 0.3);
  float s = fbm3(vec3(vW.x * 1.6, vW.z * 1.6, sd) + vec3(uClock * 0.8));
  c = mix(c, W_SILT, smoothstep(0.45, 0.6, s) * (1.0 - smoothstep(0.62, 0.8, s)) * 0.6);
  // foam: a slosh's leading lip (along 0) and its torn edges
  // (fan between 0 and 1, as the mode 4 crest uses, is a sheet with a body: less foam, more teal)
  float foam = fan * (smoothstep(max(0.22 * fan, 0.05), 0.0, along) + 0.6 * smoothstep(0.7, 0.95, ax)) * smoothstep(0.35, 0.7, tear + 0.2);
  foam += (1.0 - fan) * smoothstep(0.12, 0.0, along) * 0.8;
  c = mix(c, W_FOAM, clamp(foam, 0.0, 1.0));
  // mode 5's crown (fan 0.12): the saturated deep teal-blue of its drops, not pale (pale sheets read as cloud)
  if (fan > 0.05 && fan < 0.2) c = mix(c, vec3(0.03, 0.24, 0.4), 0.55);
  float glint = smoothstep(0.82, 0.95, vnoise3(vec3(along * 18.0 - uClock * 6.0, across * 4.0, sd + 9.0)));
  c += vec3(1.2, 1.3, 1.3) * glint * 0.5;
  float a = k * body * clamp(mix(0.82, 0.55, ax) + foam, 0.0, 1.0);
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  a *= clamp((scene + vViewZ) / 0.25, 0.0, 1.0);
  if (a < 0.004) discard;
  fxColor = vec4(c * a, a);
}`;

class Sheets {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(MAX_SHEETS * NR * NC * 3);
  private k = new Float32Array(MAX_SHEETS * NR * NC * 4);
  n = 0;
  readonly u = { ...FX_U, uClock: { value: 0 }, uSeed: { value: 0 } };
  constructor() {
    const g = new THREE.BufferGeometry(), uv = new Float32Array(MAX_SHEETS * NR * NC * 2), idx: number[] = [];
    for (let s = 0; s < MAX_SHEETS; s++) {
      const o = s * NR * NC;
      for (let i = 0; i < NR; i++) for (let j = 0; j < NC; j++) {
        const v = o + i * NC + j;
        uv[v * 2] = i / (NR - 1); uv[v * 2 + 1] = (j / (NC - 1)) * 2 - 1;
        if (i < NR - 1 && j < NC - 1) { const a = v, b = v + 1, c = v + NC, d = v + NC + 1; idx.push(a, c, b, b, c, d); }
      }
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aK', new THREE.BufferAttribute(this.k, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.name = 'missile.water.sheet';
  }
  /** Fill the next sheet: pt(i, j) gives row i (along), column j (across)'s point; k its strength, age, fan 0/1, seed. */
  sheet(pt: (i: number, j: number) => V3, k: (i: number) => number, age: number, fan: number, seed: number): void {
    if (this.n >= MAX_SHEETS) return;
    const o = this.n * NR * NC;
    for (let i = 0; i < NR; i++) {
      const ki = k(i);
      for (let j = 0; j < NC; j++) {
        const v = o + i * NC + j, p = pt(i, j);
        this.pos.set(p, v * 3); this.k.set([ki, age, fan, seed % 97], v * 4);
      }
    }
    this.n++;
  }
  end(): void {
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aK.needsUpdate = true;
    g.setDrawRange(0, this.n * (NR - 1) * (NC - 1) * 6);
    this.mesh.visible = this.n > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

// ---- pieces: beads, streamers, foam and silt (every mode) -------------------------------------------------------------

const P = { bead: 0, streamer: 1, foam: 2, silt: 3, drop: 4, splat: 5 } as const;
const CAP = 1400;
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
  // a splat (kind 5) lies flat on the floor instead of facing the camera
  if (aX.x > 4.5) { vec3 fs = cross(dir, vec3(0.0, 1.0, 0.0)); float fl = length(fs); side = fl > 1e-4 ? fs / fl : vec3(1.0, 0.0, 0.0); }
  vec3 wp = p + side * aC.y * H;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = H; vViewZ = mv.z; vW = aW; vX = aX;
  gl_Position = projectionMatrix * mv;
}`;

const PFRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE}
${WATER_GLSL}
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
in float vAlong, vAcross, vLen, vHalf, vViewZ;
in vec4 vW, vX;
out vec4 fxColor;
void main() {
  float kind = vX.x, age = vX.y;
  float k = vW.y, seed = vW.w, H = vHalf;
  // the distance from the segment, of the half-width; and how far along it (0 head .. 1 tail)
  float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  float s = length(vec2(vAcross, o)) / H;
  float f = clamp(vAlong / max(vLen, 1e-3), 0.0, 1.0);
  vec4 c = vec4(0.0);
  if (kind < 0.5) {
    // a bead of water: pale aqua with a bright glint, a darker teal edge
    if (s >= 1.0) discard;
    float g = smoothstep(1.0, 0.3, s), core = smoothstep(0.5, 0.0, length(vec2(vAcross / H + 0.3, o / H + 0.3)));
    vec3 col = mix(W_PALE, vec3(1.4, 1.5, 1.5), core * 0.7);
    c = vec4(col * g, g) * 0.8 * k;
  } else if (kind < 1.5) {
    // a streamer of water torn off: teal, its edges pale, thinning to its tail, torn by noise
    float n = vnoise3(vec3(vAlong * 3.0 / H, vAcross * 2.0 / H, seed));
    float w = 1.0 - f * 0.7;
    float m = smoothstep(w, w * 0.55, s + (n - 0.5) * 0.5);
    if (m <= 0.0) discard;
    vec3 col = mix(W_TEAL, W_PALE, smoothstep(0.3, 0.9, s / w) * 0.8 + 0.2 * n);
    col = mix(col, W_SILT, smoothstep(0.62, 0.75, vnoise3(vec3(vAlong * 1.5 / H, vAcross / H, seed + 5.0))) * 0.5);
    float a = m * (0.85 - 0.4 * f);
    c = vec4(col * a, a) * k;
  } else if (kind < 2.5) {
    // foam: white, broken into clumps by noise, grey-blue in its shade
    float n = fbm3(vec3(vAlong * 2.2 / H, vAcross * 2.2 / H, seed + age * 2.0));
    float m = smoothstep(1.0, 0.5, s + (0.5 - n) * 0.9);
    if (m <= 0.0) discard;
    vec3 col = mix(vec3(0.55, 0.75, 0.8), W_FOAM, smoothstep(0.35, 0.65, n));
    float a = m * 0.85;
    c = vec4(col * a, a) * k;
  } else if (kind > 4.5) {
    // a splat lying on the floor: a round body of wet water with a few short soft fingers thrown on, a glossy rim,
    // thinning as it soaks in (age 0..1)
    vec2 q = vec2(vAlong - vLen * 0.5, vAcross) / H;
    float r = length(q), ang = atan(q.y, q.x);
    float fing = pow(max(0.0, sin(ang * 3.0 + seed * 1.7)), 6.0) * 0.35 + pow(max(0.0, sin(ang * 5.0 + seed * 3.1)), 8.0) * 0.25;
    float edge = 0.55 + 0.75 * fing * smoothstep(-0.2, 1.0, cos(ang)) + 0.08 * (vnoise3(vec3(q * 2.0, seed)) - 0.5);
    float m = smoothstep(edge, edge - 0.12, r);
    if (m <= 0.0) discard;
    vec3 col = mix(vec3(0.02, 0.17, 0.25), vec3(0.08, 0.36, 0.46), smoothstep(0.3, 1.0, r / edge));
    float rim = smoothstep(0.7, 0.95, r / edge) * smoothstep(0.35, 0.65, vnoise3(vec3(q * 3.0, seed + 2.0)));
    col = mix(col, vec3(0.5, 0.72, 0.8), rim * 0.4);
    float a = m * 0.85 * (1.0 - 0.5 * age);
    c = vec4(col * a, a) * k;
  } else if (kind > 3.5) {
    // a wet drop or ribbon (mode 5, as Water's own drops and rope are lit): a solid saturated body, deep through its
    // middle and lighter at its edge, a bright highlight running along one side, a crisp edge barely torn
    float n = vnoise3(vec3(vAlong * 2.5 / H, vAcross * 2.0 / H, seed));
    // a round head; a short soft tail (no point: a hard taper reads as an ice shard)
    float w = 1.0 - 0.25 * f;
    float m = smoothstep(w, w * 0.8, s + (n - 0.5) * 0.15) * (1.0 - 0.75 * smoothstep(0.35, 1.0, f));
    if (m <= 0.0) discard;
    float ax = vAcross / H;
    // lit as the Water spray's rope: a saturated deep teal-blue body, darker through its thickness, a thin darker contact
    // edge (never a pale or white rim: those read as glass beads or ice), one sharp highlight along one side
    vec3 col = mix(vec3(0.02, 0.2, 0.36), vec3(0.05, 0.33, 0.52), smoothstep(0.2, 0.8, s / w));
    col = mix(col, vec3(0.01, 0.08, 0.14), smoothstep(0.86, 1.0, s / w));
    col = mix(col, W_SILT * 0.55, smoothstep(0.62, 0.75, vnoise3(vec3(vAlong * 1.2 / H, ax, seed + 5.0))) * 0.35);
    // the glint: a short crescent on the head's round shoulder (a band along the length read as a candy stripe)
    vec2 hq = vec2(vAlong, vAcross) / H;
    float hr = length(hq), ha = atan(hq.y, -hq.x);
    float hl = exp(-pow(hr - 0.6, 2.0) * 90.0) * exp(-pow(ha - 0.9, 2.0) * 3.0);
    col = mix(col, vec3(1.3, 1.45, 1.5), hl * 0.7);
    // the front, where it's thrown, a touch of foam
    col = mix(col, vec3(0.75, 0.88, 0.92), smoothstep(0.2, 0.0, f) * smoothstep(0.6, 0.85, n) * 0.3);
    float a = m * (0.97 - 0.15 * f);
    c = vec4(col * a, a) * k;
  } else {
    // a clod of silt: dark wet mud, a pale wet glint
    if (s >= 1.0) discard;
    float g = smoothstep(1.0, 0.8, s), gl = smoothstep(0.5, 0.0, length(vec2(vAcross / H + 0.35, o / H + 0.35)));
    vec3 col = mix(W_MUD, vec3(0.5, 0.48, 0.38), gl * 0.6);
    c = vec4(col * g, g) * k;
  }
  if (c.a < 0.003) discard;
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  fxColor = c * clamp((scene + vViewZ) / 0.2, 0.0, 1.0);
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
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, uSeed: { value: 0 } }, vertexShader: PVERT, fragmentShader: PFRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.name = 'missile.water.drops';
  }
  begin(): void { this.n = 0; }
  /** One piece from p (its head) to q (its tail; a dot if they meet), `half` its half-width, `k` its strength. */
  seg(p: V3, q: V3, half: number, k: number, seed: number, kind: number, age: number): void {
    if (this.n >= CAP || k <= 0.003 || half <= 0.004) return;
    this.buf.set([p[0], p[1], p[2], q[0], q[1], q[2], half, k, 0, seed % 1000, kind, age, 0, 0], this.n * FLOATS);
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

// ---- the wet patch (every mode) ---------------------------------------------------------------------------------------

/**
 * Where the slosh landed: laid behind the water racing out (the outer ring's reach), heavier toward the middle and
 * streaked along the line; a live film of water with froth at its front for a moment, then dull dark damp with silt in
 * it, drying from its edge in. Its edge, broken, about the outer ring.
 */
const WET = /* glsl */ `
${WATER_GLSL}
uniform vec2 uC, uDir; uniform vec3 uR; uniform float uAge, uSalt, uK, uRings;
float farOf(float ang, float r3) { float s = sin(ang); return 0.3 * r3 * cos(ang) + sqrt(max(0.0, r3 * r3 * (1.0 - 0.09 * s * s))); }
vec4 decal(vec3 wp) {
  if (uAge < 0.0) return vec4(0.0);
  vec2 d = wp.xz - uC; float ux = dot(d, uDir), uz = dot(d, vec2(-uDir.y, uDir.x));
  float R3 = uR.z, R2 = uR.y;
  vec4 ring = vec4(0.0);
  if (uRings > 0.5) {
    float r0 = length(d), q2 = length(vec2(ux - 0.3 * R2, uz)), q3 = length(vec2(ux - 0.3 * R3, uz));
    float ln = max(max(smoothstep(0.05, 0.0, abs(r0 - uR.x)), smoothstep(0.05, 0.0, abs(q2 - R2))), smoothstep(0.05, 0.0, abs(q3 - R3)));
    ring = vec4(vec3(1.4, 0.3, 0.3) * ln, ln);
  }
  float rr = length(vec2(ux - 0.3 * R3, uz)) / max(R3, 0.01);
  if (rr > 1.3) return ring;
  float dist = length(vec2(ux, uz)), far = max(farOf(atan(uz, ux), R3), 0.01);
  float reach = 1.0 - exp(-uAge / 0.16);
  float laid = smoothstep(0.06, -0.04, dist / far - 1.04 * reach);
  float edgeN = fbm3(vec3(wp.xz * 1.3, uSalt + 3.0));
  float inside = 1.0 - smoothstep(0.84, 1.0, rr + 0.22 * (edgeN - 0.5));
  // streaks along the line the water ran, and the heavy middle (the reduced ring)
  float streak = vnoise3(vec3(ux * 0.7, uz * 4.5, uSalt));
  float core = 1.0 - smoothstep(0.1, 1.0, length(vec2(ux - 0.3 * R2, uz)) / max(R2, 0.01));
  float wet = inside * laid * clamp(0.5 + 0.45 * core + 0.45 * (streak - 0.5), 0.0, 1.0);
  // drying from the edge in
  wet *= 1.0 - smoothstep(1.4, 3.4, uAge + 1.2 * rr);
  if (wet <= 0.0) return ring;
  // live: a film of dark teal water with a glossy sheen streaked along the line; then dull damp, silt in its middle
  float live = 1.0 - smoothstep(0.4, 1.1, uAge);
  float silt = smoothstep(0.5, 0.68, fbm3(vec3(ux * 0.8, uz * 2.2, uSalt + 11.0))) * (0.3 + 0.7 * core);
  // damp: a light darkening of the floor (never a black stain or a shadow), a faint sheen along its edge
  vec3 c = mix(vec3(0.05, 0.06, 0.06), W_MUD * 0.7, silt * 0.6);
  float sheen = smoothstep(0.6, 0.85, vnoise3(vec3(ux * 0.6, uz * 3.0, uSalt + 9.0)));
  float rim = smoothstep(0.62, 0.84, rr + 0.22 * (edgeN - 0.5)) * smoothstep(0.35, 0.6, streak);
  c += vec3(0.16, 0.2, 0.21) * rim * (0.5 + 0.5 * sheen);
  c = mix(c, vec3(0.03, 0.12, 0.14) + vec3(0.25, 0.35, 0.38) * sheen, live * (1.0 - 0.6 * silt));
  float a = wet * (0.44 + 0.16 * live) * uK;
  // the water's front edge as it runs out: a thin wet rim, a little paler, streaked (no foam blobs)
  float front = exp(-pow((dist / far - reach) * 14.0, 2.0)) * live * inside * smoothstep(0.35, 0.6, streak);
  c = mix(c, vec3(0.2, 0.42, 0.45), front * 0.6);
  return vec4(c * a, a) + ring * (1.0 - a);
}`;

class Wet {
  readonly decal: GroundDecal;
  readonly u = { uC: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) }, uR: { value: new THREE.Vector3() }, uAge: { value: -1 }, uSalt: { value: 0 }, uK: { value: 1 }, uRings: { value: 0 } };
  constructor(heightAt: HeightAt) {
    this.decal = new GroundDecal({ look: WET, uniforms: this.u, order: -1, step: 0.25 }, heightAt);
    this.decal.mesh.name = 'missile.water.wet';
  }
}

// ---- mode 7: the splash sheet on the floor (a shader) -----------------------------------------------------------------

/**
 * The balloon's water landing as one sheet on the floor, drawn as a signed distance field in flight-local polar terms:
 * a film spreading out to a ragged front (the outer ring's reach, farther on along the flight), a raised rim at the
 * front, fingers of water running out past the rim (one per sector, some sectors without), each tearing into one to
 * three droplets that skid on and stop. Every shape is radial and fixed in its sector, so nothing turns; a droplet is
 * stretched along its radius only while it moves. Lit with normals from the thickness: a deep teal-blue body, lighter
 * where thin, a thin dark contact edge, the sun's glint on the rim and the drops; the film soaks away in about a second.
 */
const SPLASH = /* glsl */ `
${WATER_GLSL}
uniform vec2 uC, uDir; uniform float uR3, uAge, uSalt, uK;
float farOf(float ang, float r3) { float s = sin(ang); return 0.3 * r3 * cos(ang) + sqrt(max(0.0, r3 * r3 * (1.0 - 0.09 * s * s))); }
float frontAt(float ang, float t) {
  float rag = 0.84 + 0.3 * vnoise3(vec3(cos(ang) * 2.2 + 5.0, sin(ang) * 2.2 + 5.0, uSalt));
  return farOf(ang, uR3) * 0.7 * rag * (1.0 - exp(-t / 0.08));
}
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
// x: the distance to the water's edge (u, negative inside); y: its thickness (0 a thin film .. 1 the rim, a finger, a drop)
vec2 field(vec2 q, float t) {
  float rr = length(q), ang = atan(q.y, q.x + 1e-5);
  float fr = frontAt(ang, t);
  float dSheet = rr - fr;
  float rimW = 0.05 + 0.025 * uR3;
  float dP = abs(rr - fr + rimW) - rimW;
  float NF = floor(9.0 + 2.5 * uR3), sec = 6.2831853 / NF, id0 = floor((ang + 3.14159265) / sec);
  for (int k = -1; k <= 1; k++) {
    float id = mod(id0 + float(k), NF);
    if (rnd(id, uSalt) < 0.4) continue;
    float a0 = (id + 0.05 + 0.9 * rnd(id, uSalt + 1.0)) * sec - 3.14159265;
    vec2 u = vec2(cos(a0), sin(a0)), n = vec2(-u.y, u.x);
    float al = dot(q, u), ac = dot(q, n);
    float far = farOf(a0, uR3), f0 = frontAt(a0, t), grow = 1.0 - exp(-t / 0.12);
    // lengths spread wide (a few long, most short), longer on along the flight
    float L = far * (0.03 + 0.32 * pow(rnd(id, uSalt + 2.0), 1.8)) * (0.7 + 0.6 * max(u.x, 0.0)) * grow;
    float w = far * (0.025 + 0.035 * rnd(id, uSalt + 3.0)) + 0.025;
    float s = clamp((al - f0 * 0.8) / max(f0 * 0.2 + L, 1e-3), 0.0, 1.0);
    float dF = length(vec2(al - clamp(al, f0 * 0.8, f0 + L), ac)) - w * (1.5 - 1.1 * s);
    dP = smin(dP, dF, 0.06);
    // droplets torn off its tip: thrown on, slowing to a stop (stretched along their radius only while they move)
    float nd = 1.0 + floor(2.99 * rnd(id, uSalt + 4.0));
    for (int j = 0; j < 3; j++) {
      if (float(j) >= nd) break;
      float hj = rnd(id * 3.0 + float(j), uSalt + 5.0), tj = 0.15 + 0.06 * float(j) + 0.05 * hj;
      float go = 1.0 - exp(-t / tj), vel = exp(-t / tj);
      float dr = f0 + L + far * (0.06 + 0.1 * float(j) + 0.1 * hj) * go;
      float rad = w * (1.3 - 0.3 * float(j)) * (0.6 + 0.7 * hj);
      float st = 1.0 + 2.2 * vel;
      vec2 dq = vec2((al - dr) / st, ac - w * 2.0 * (hj - 0.5) * float(j));
      dP = min(dP, length(dq) - rad);
    }
  }
  float film = mix(0.55, 0.15, smoothstep(0.06, 0.45, t)) * (1.0 - smoothstep(-0.02, 0.01, dSheet));
  float thick = max(film, clamp(-dP / (0.06 + 0.02 * uR3), 0.0, 1.0));
  return vec2(min(dSheet, dP), thick);
}
vec4 decal(vec3 wp) {
  float t = uAge - 0.03;
  if (t <= 0.0) return vec4(0.0);
  vec2 d = wp.xz - uC, side = vec2(-uDir.y, uDir.x);
  vec2 q = vec2(dot(d, uDir), dot(d, side));
  if (length(q) > uR3 * 1.9 + 0.5) return vec4(0.0);
  vec2 f = field(q, t);
  float m = 1.0 - smoothstep(-0.012, 0.012, f.x);
  if (m <= 0.0) return vec4(0.0);
  // normals from the thickness (a raised rim, fingers and drops)
  float e = 0.035;
  float hx = field(q + vec2(e, 0.0), t).y, hz = field(q + vec2(0.0, e), t).y;
  vec2 gl = vec2(hx - f.y, hz - f.y) / e * 0.09;
  vec2 gw = gl.x * uDir + gl.y * side;
  vec3 N = normalize(vec3(-gw.x, 1.0, -gw.y)), L = ${SUN_GLSL}, V = normalize(cameraPosition - wp);
  // lit as the balloon's water: a saturated deep teal-blue, lighter where thin, a thin dark contact edge
  // (one body colour, denser where thick; a darker rim read as a drawn outline)
  vec3 c = mix(vec3(0.08, 0.38, 0.54), vec3(0.04, 0.3, 0.48), smoothstep(0.1, 0.8, f.y));
  c = mix(c, W_SILT * 0.5, smoothstep(0.6, 0.78, vnoise3(vec3(q.x * 1.2, q.y * 3.0, uSalt + 7.0))) * 0.3 * (1.0 - f.y));
  c *= 0.75 + 0.35 * max(dot(N, L), 0.0);
  c = mix(c, vec3(0.02, 0.12, 0.2), smoothstep(-0.025, -0.006, f.x) * 0.5);
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 36.0) * smoothstep(0.15, 0.6, f.y);
  // foam at the rim only while it runs out
  float foam = smoothstep(0.62, 0.8, vnoise3(vec3(q * 5.0, uSalt + 3.0))) * smoothstep(0.5, 0.9, f.y) * (1.0 - smoothstep(0.08, 0.3, t));
  c = mix(c, vec3(0.85, 0.94, 0.97), foam * 0.6);
  float soak = 1.0 - smoothstep(0.5, 1.4, t + 0.25 * (1.0 - f.y));
  float a = m * mix(0.55, 0.95, f.y) * soak * uK;
  return vec4(c * a + vec3(1.3, 1.4, 1.45) * spec * 0.8 * soak * m, a);
}`;

class SplashSheet {
  readonly decal: GroundDecal;
  readonly u = { uC: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) }, uR3: { value: 1 }, uAge: { value: -1 }, uSalt: { value: 0 }, uK: { value: 1 } };
  constructor(heightAt: HeightAt) {
    this.decal = new GroundDecal({ look: SPLASH, uniforms: this.u, order: 0, step: 0.15 }, heightAt);
    this.decal.mesh.name = 'missile.water.splash';
  }
}

// ---- mode 8: the Water spray's sheet thrown out all round ---------------------------------------------------------------

/**
 * The head the Water spray's sheet (water-sheet.ts) is drawn on, made radial: its columns, instead of a fan from the
 * hands, are strands leaving the break all the way round (the middle column on along the flight, the edges back toward
 * the thrower), each flying straight to the sim's outer ring's reach in its direction, arcing from the ball's height down
 * to the floor. Released at once (a burst, not a held spray), so the sheet's own release falls, scatters and ends it.
 */
const RADIAL_HEAD = /* glsl */ `
uniform float uKSpeed, uKStraight, uKDrop, uHalf, uR3, uH0, uFloor, uLift;
uniform vec2 uO, uDir2;
vec4 aimAt(float ago) { return vec4(uDir2, 0.0, 1.0); }
float fanW(vec4 A, float s) { return 0.6; }
float axisH(float s) { return uH0 * (1.0 - s) + uLift * 4.0 * s * (1.0 - s); }
float farR(float ang) { float s = sin(ang); return 0.3 * uR3 * cos(ang) + sqrt(max(0.0, uR3 * uR3 * (1.0 - 0.09 * s * s))); }
vec3 jetAt(vec4 A, float s, float a, float l, float h) {
  float c = cos(a), sn = sin(a);
  vec2 u = vec2(A.x * c - A.y * sn, A.x * sn + A.y * c);
  vec2 p = uO + u * s * farR(a) * 0.95;
  return vec3(p.x, uFloor + h, p.y);
}`;

class RadialSheet {
  readonly sheet: WaterSheet;
  readonly u = {
    uTime: { value: 0 }, uEnd: { value: 0.12 }, uKSpeed: { value: 2.4 }, uKStraight: { value: 1 }, uKDrop: { value: 0.6 }, uHalf: { value: Math.PI },
    uR3: { value: 1 }, uH0: { value: 0.6 }, uFloor: { value: 0 }, uLift: { value: 0.4 }, uO: { value: new THREE.Vector2() }, uDir2: { value: new THREE.Vector2(1, 0) },
  };
  constructor(seed: number) {
    this.sheet = new WaterSheet(RADIAL_HEAD, this.u, seed);
    this.sheet.mesh.name = 'missile.water.spraysheet';
    this.sheet.mesh.visible = false;
  }
}

// ---- the look ---------------------------------------------------------------------------------------------------------

/** A ball's frame and timing at one moment. */
interface Ball {
  r: MissileRec; n: number; R: number; sp: number; dir: V3; side: V3;
  /** The splash's rings (outer radii, u): the impact on the end; the reduced and the outer centred 0.3 of their own on. */
  rg: [number, number, number];
  /** s since it left; s it flew (to the end, or now); s since it ended (-1 in flight). */
  tau: number; fl: number; imp: number;
  head: V3; tail: number; floor: number;
}

const MAX_BALLS = 48, MAX_VOL = 8, MAX_WET = 8;

export class MudBall implements MissileLook {
  readonly group = new THREE.Group();
  readonly after = 3.4;
  private B = new Pieces();
  private S = new Sheets();
  private vols: LiquidVol[] = [];
  private wets: Wet[] = [];
  /** Water's own splash parts, one per popped ball (mode 6). */
  private novas: WaterSlot[] = [];
  /** The splash sheets on the floor (mode 7). */
  private splashes: SplashSheet[] = [];
  /** The Water spray's sheet made radial (mode 8). */
  private radials: RadialSheet[] = [];
  private balls: THREE.InstancedMesh;
  private ballW: Float32Array;
  private jolt = new THREE.Vector3();
  private hits: { t: number; n: number; ux: number; uz: number }[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion();
  private v = new THREE.Vector3(); private s = new THREE.Vector3(); private x = new THREE.Vector3(1, 0, 0); private d = new THREE.Vector3();
  private nb = 0;

  constructor(private heightAt: HeightAt) {
    const b = ballMesh(MAX_BALLS, 'missile.water.ball');
    this.balls = b.mesh; this.ballW = b.w;
    this.group.add(this.B.mesh, this.S.mesh, this.balls);
    for (let i = 0; i < MAX_VOL; i++) { const v = new LiquidVol(); this.vols.push(v); this.group.add(v.mesh); }
    for (let i = 0; i < MAX_WET; i++) { const w = new Wet(heightAt); this.wets.push(w); this.group.add(w.decal.mesh); }
    for (let i = 0; i < MAX_WET; i++) { const s = new SplashSheet(heightAt); this.splashes.push(s); this.group.add(s.decal.mesh); }
    for (let i = 0; i < MAX_WET; i++) { const s = new RadialSheet(401 + i * 13); this.radials.push(s); this.group.add(s.sheet.mesh); }
  }

  /** Where rock r's centre is at s into its flight. */
  private at(r: MissileRec, s: number): V3 {
    const x = r.x0 + r.vx * s, z = r.z0 + r.vz * s;
    return [x, this.heightAt(x, z) + r.y, z];
  }

  update(td: number, rocks: readonly MissileRec[], charges: readonly ChargeRec[], lights: SpellLights | null): void {
    const mode = Math.round(K.k.uKMode.v);
    this.B.begin(); this.S.n = 0; this.nb = 0; this.hits.length = 0;
    const bu = (this.balls.material as THREE.ShaderMaterial).uniforms;
    bu.uClock.value = td; bu.uSolid.value = mode === 5 ? 1 : 0;
    this.S.u.uClock.value = td;
    let vi = 0, wi = 0, ni = 0, si = 0, ri = 0;
    for (const r of rocks) {
      const tau = td - r.t0;
      if (tau < 0) continue;
      const tEnd = r.end - r.t0, fl = Math.min(tau, tEnd), imp = r.end === Infinity ? -1 : td - r.end;
      if (imp > this.after) continue;
      const sp = Math.hypot(r.vx, r.vz) || 1, dir: V3 = [r.vx / sp, 0, r.vz / sp], side: V3 = [-dir[2], 0, dir[0]];
      const n = r.n, rg = ringsOf(r), R = r.r * K.k.uKSize.v;
      const head = this.at(r, fl);
      const tail = Math.min(sp * fl, (1.6 + 0.55 * n) * K.k.uKTail.v);
      const b: Ball = { r, n, R, sp, dir, side, tau, fl, imp, head, tail, floor: this.heightAt(head[0], head[2]), rg };
      if (imp >= 0) this.hits.push({ t: r.end, n: rg[2], ux: dir[0], uz: dir[2] });
      // modes 6 and up: mode 5's balloon in flight and its burst, then another of Water's own looks carries the water out
      const balloon = mode >= 5;
      if (mode === 0 || mode === 3 || mode === 4) { if (vi < MAX_VOL) this.liquid(this.vols[vi++], b, td, mode === 3, mode === 4); }
      else if (balloon) { if (imp < 0) this.ball(b, true); }
      else if (imp < 0.06) this.ball(b);
      if (mode === 1) this.streamTail(b);
      if (mode === 2) this.sheetTail(b);
      this.drips(b, balloon);
      if (imp >= 0) {
        if (mode === 1 || mode === 3) this.sloshPieces(b, mode === 3);
        if (mode === 2) this.sloshSheet(b);
        if (mode === 5) this.pop(b);
        else if (mode === 6) { this.pop(b, false, K.k.uKCrown.v > 0.5); if (ni < MAX_WET) this.nova(this.waterSlot(ni++), b, td, lights); }
        else if (mode === 7) { this.pop(b, false); if (si < MAX_WET) this.sheetSplash(this.splashes[si++], b); }
        else if (mode === 8) { this.pop(b, false); if (ri < MAX_WET) this.spraySheet(this.radials[ri++], b); }
        else if (mode === 4) { this.crest(b); this.crestSpray(b); } else this.sloshEdge(b, mode);
        if (mode !== 6 && wi < MAX_WET) this.wet(this.wets[wi++], b);
        if (imp < 0.6 && mode !== 6) {
          const c = add(head, dir, 0.3 * rg[1]);
          lights?.add(c[0], b.floor + 0.6, c[2], 0x9fdcff, (0.6 + 0.25 * rg[2]) * Math.exp(-imp / 0.2), rg[2] + 1);
        }
      }
      for (const h of r.through) this.passSplash(b, h);
    }
    for (const c of charges) this.charge(c, td);
    for (let i = vi; i < MAX_VOL; i++) this.vols[i].mesh.visible = false;
    for (let i = wi; i < MAX_WET; i++) this.wets[i].decal.mesh.visible = false;
    for (let i = ni; i < this.novas.length; i++) this.novas[i].hide();
    for (let i = si; i < MAX_WET; i++) this.splashes[i].decal.mesh.visible = false;
    for (let i = ri; i < MAX_WET; i++) this.radials[i].sheet.mesh.visible = false;
    this.balls.count = Math.min(this.nb, MAX_BALLS); this.balls.instanceMatrix.needsUpdate = true;
    (this.balls.geometry.attributes.aW as THREE.BufferAttribute).needsUpdate = true;
    this.B.end(); this.S.end();
  }

  /** One ball instance at p, radius `rad`, its frame's x along `dir`, scaled (along, up, across); its wobble, tear and foam. */
  private place(p: V3, rad: number, dir: V3, sc: V3, seed: number, wob: number, tear: number, foam: number): void {
    const i = this.nb++;
    if (i >= MAX_BALLS) return;
    this.q.setFromUnitVectors(this.x, this.d.set(dir[0], dir[1], dir[2]).normalize());
    this.m.compose(this.v.set(p[0], p[1], p[2]), this.q, this.s.set(rad * sc[0], rad * sc[1], rad * sc[2]));
    this.balls.setMatrixAt(i, this.m);
    this.ballW.set([seed % 97, wob, tear, foam], i * 4);
  }

  /**
   * The ball in flight: stretched along its flight and drawn out behind into a teardrop (the faster, the more), squashed
   * as it leaves the charge, and flattened wide against what it hits for the moment before it bursts.
   */
  private ball(b: Ball, solid = false): void {
    let sc: V3, p = b.head;
    if (b.imp >= 0) { sc = [0.7, 0.9, 1.35]; p = add(p, b.dir, -b.R * 0.25); }
    else {
      const k = smooth(0, 0.08, b.tau);
      sc = [0.85 + (1.25 - 0.85) * k, 1.1 + (0.9 - 1.1) * k, 1.1 + (0.92 - 1.1) * k];
      // mode 5: a water balloon, a little bigger than the rock, its skin jiggling along the flight
      if (solid) { const j = 0.08 * Math.sin(b.tau * 26 + (b.r.seed % 7)) * k; sc = [sc[0] + j, sc[1] - j, sc[2] - 0.5 * j]; }
    }
    this.place(p, b.R * (solid ? 1.25 : 1), b.dir, sc, b.r.seed, 0.22, b.imp >= 0 ? 0 : (solid ? 0.6 : 0.45) * smooth(0, 0.1, b.tau), 1);
  }

  private charge(c: ChargeRec, td: number): void {
    const dir: V3 = [c.ax, 0, c.az], R = c.r * K.k.uKSize.v, p: V3 = [c.x, c.y, c.z];
    const Rc = R * (0.35 + 0.65 * c.k);
    this.place(p, Rc, dir, [1, 1, 1], c.seat * 7 + 3, 0.35, 0, 0.35);
    // drops drawn in to it, spiralling
    const m = 10 + 2 * c.n;
    for (let j = 0; j < m; j++) {
      const sd = c.seat * 31 + j * 5.3, per = 0.5 + 0.3 * hash(sd), ph = ((td / per + hash(sd + 1)) % 1 + 1) % 1;
      const rad = Rc + R * 1.6 * (1 - ph), ang = hash(sd + 2) * 6.2832 + ph * 2.5, y = (hash(sd + 3) - 0.5) * R * 1.4 * (1 - ph);
      const q: V3 = [p[0] + Math.cos(ang) * rad, p[1] + y, p[2] + Math.sin(ang) * rad];
      const q2: V3 = [p[0] + Math.cos(ang - 0.25) * (rad + R * 0.25), p[1] + y, p[2] + Math.sin(ang - 0.25) * (rad + R * 0.25)];
      this.B.seg(q, q2, 0.035 + 0.025 * hash(sd + 4), smooth(0, 0.2, ph) * (1 - smooth(0.85, 1, ph)), sd, P.bead, 0);
    }
  }

  /** Water thrown on from the break: th off the flight line, a 0 (the first, fastest) .. 1 (the last), `i` s after it. */
  private strand(b: Ball, th: number, a: number, i: number): { p: V3; v: V3; land: number } {
    const T = i - a * 0.12;
    const c = Math.cos(th), s = Math.sin(th), u: V3 = [b.dir[0] * c + b.side[0] * s, 0, b.dir[2] * c + b.side[2] * s];
    if (T <= 0) return { p: b.head, v: [0, 0, 0], land: 0 };
    // heavy water: thrown on at about the ball's speed, slowed hard, the first of it reaching the outer ring
    const D = farR(b.rg[2], th) * (0.84 - 0.45 * a) * K.k.uKSlosh.v * (0.85 + 0.15 * c);
    const tau = 0.13 + 0.07 * a, e = 1 - Math.exp(-T / tau), dist = D * e + 0.15 * T * (1 - a), vh = (D / tau) * (1 - e);
    const vy = 0.8 + 1.8 * (1 - a) * (0.6 + 0.4 * hash(th * 13 + a * 7));
    const y0 = b.head[1], yf = b.floor + 0.03;
    let y = y0 + vy * T - 0.5 * G * T * T, vyy = vy - G * T, land = 0;
    if (y <= yf) { y = yf; vyy = 0; land = 1; }
    return { p: [b.head[0] + u[0] * dist, y, b.head[2] + u[2] * dist], v: [u[0] * vh, vyy, u[2] * vh], land };
  }

  // ---- mode 0 ----

  /** The liquid: the head, its tail as blobs melting into it and pinching off, then the slosh as blobs flattening on. */
  private liquid(v: LiquidVol, b: Ball, td: number, thin = false, noSlosh = false): void {
    const { R, imp, head, dir, side, r, sp } = b, u = v.u;
    v.n = 0;
    const loc = (p: V3): V3 => { const dx = p[0] - head[0], dz = p[2] - head[2]; return [dx * dir[0] + dz * dir[2], p[1] - head[1], dx * side[0] + dz * side[2]]; };
    // the head: stretched in flight, gone into the slosh on the hit
    const hk = imp < 0 ? 1 : 1 - smooth(0, 0.08, imp);
    const sq = smooth(0, 0.08, b.tau);
    // (a liquid's squash and stretch: the ball pulsing along its flight as it wobbles)
    const pulse = 0.1 * Math.sin(b.tau * 22 + (r.seed % 7)) * sq;
    if (hk > 0) v.blob([imp < 0 ? 0 : -R * 0.2, 0, 0], R * hk, [0.85 + 0.45 * sq + pulse, 1.1 - 0.2 * sq - 0.5 * pulse, 1.1 - 0.18 * sq - 0.5 * pulse], 0.5);
    // the tail: drops left along the path, sinking and shrinking with the time since the ball passed
    const NT = 11;
    for (let k = 1; k <= NT; k++) {
      const dd = (k / NT) * b.tail, s = b.fl - dd / sp;
      if (s < 0) break;
      const age = b.tau - s, q = k / NT;
      const p = this.at(r, s);
      p[1] -= 0.9 * age * age + 0.25 * age;
      const rad = R * (0.72 * Math.pow(1 - q, 1.1) + 0.06) * (imp < 0 ? 1 : 1 - smooth(0, 0.35, imp));
      v.blob(loc(p), rad, [1.7, 0.85, 0.9], 0.1 + 0.3 * (1 - q) * (k === 1 ? 1 : 0));
    }
    // the slosh: water thrown on in a fan, arcing down and lying flat as it lands, thinning away (mode 4: the crest)
    if (imp >= 0 && !noSlosh) {
      // a forward wave: its first water a crest standing at the front, the rest a thin sheet behind it, draining
      // quickly into the wet patch once it lies flat (no standing pool)
      const NA = 11, NAA = 3;
      for (let j = 0; j < NA; j++) for (let k = 0; k < NAA; k++) {
        const th = ((j + 0.5) / NA - 0.5) * 2.0 + (hash(r.seed + j * 3 + k) - 0.5) * 0.12, a = k / (NAA - 1);
        // mode 3: no crest (the thrown streamers are the front); the sheet behind it thin and low, smeared on
        if (thin && k === 0) continue;
        const st = this.strand(b, th, a, imp);
        if (imp - a * 0.12 <= 0) continue;
        const grow = smooth(0, 0.06, imp - a * 0.12), fl = st.land;
        const fade = 1 - smooth(0.45, 1.0 - 0.1 * a, imp);
        // big enough to meet its neighbours across the fan on a big splash (one body of water, never a ring of blobs)
        const rad = Math.max(R * (0.55 - 0.2 * a), (0.15 - 0.04 * a) * b.rg[2]) * grow * fade * (thin ? 0.75 : 1);
        const crest = 1 - a;
        if (thin) v.blob(loc(st.p), rad, [2.2 + 0.6 * fl, 0.5 - 0.25 * fl, 1.3 + 0.3 * fl], 0);
        else v.blob(loc(st.p), rad, [1.5 + 0.6 * fl, (0.65 - 0.25 * fl) * (0.55 + 0.45 * crest), 1.15 + 0.3 * fl], a < 0.3 ? 0.45 : 0);
      }
    }
    // mode 4: the wave's body, a row of liquid under the crest's shoulder and back (the sheet is only its lip and film)
    // (it melts into the film as the wave collapses: no row of drops left standing)
    if (imp >= 0 && noSlosh && imp < 0.8) {
      const NCB = 9, melt = 1 - smooth(0.45, 0.8, imp);
      for (let j = 0; j < NCB; j++) {
        const vv = ((j + 0.5) / NCB) * 2 - 1;
        const top = this.crestAt(b, vv, 0.32, imp), H = top[1] - b.floor;
        if (H < 0.15) continue;
        for (const q of [0.42, 0.62]) {
          const p = this.crestAt(b, vv, q, imp);
          p[1] = b.floor + H * (q < 0.5 ? 0.42 : 0.25);
          v.blob(loc(p), H * (q < 0.5 ? 0.55 : 0.42) * melt, [1.3, 1.0, 1.35], q < 0.5 ? 0.3 : 0);
        }
      }
    }
    u.uP.value.set(head[0], head[1], head[2]); u.uDir.value.set(dir[0], 0, dir[2]); u.uSide.value.set(side[0], 0, side[2]);
    u.uNB.value = v.n; u.uK.value = R * 0.55 + 0.06 + (imp >= 0 ? 0.1 * smooth(0, 0.15, imp) : 0); u.uFloorL.value = b.floor + 0.01 - head[1];
    u.uClock.value = td; u.uSalt.value = (r.seed % 97) * 0.37; u.uSeed.value = r.seed % 997;
    // the box: round every blob
    const lo = new THREE.Vector3(1e3, 1e3, 1e3), hi = new THREE.Vector3(-1e3, -1e3, -1e3);
    for (let i = 0; i < v.n; i++) {
      const B = u.uB.value[i], S = u.uS.value[i], k = u.uK.value + 0.05;
      lo.min(this.v.set(B.x - B.w * S.x - k, B.y - B.w * S.y - k, B.z - B.w * S.z - k));
      hi.max(this.v.set(B.x + B.w * S.x + k, B.y + B.w * S.y + k, B.z + B.w * S.z + k));
    }
    lo.y = Math.max(lo.y, u.uFloorL.value - 0.02);
    u.uLo.value.copy(lo); u.uHi.value.copy(hi);
    v.mesh.visible = v.n > 0;
  }

  // ---- mode 1 ----

  /** The tail as pieces shed off the ball: streamers drawn out behind it, beads and foam flecks, sinking. */
  private streamTail(b: Ball): void {
    const { r, n, R, sp, dir, side, tau, fl, imp } = b, up: V3 = [0, 1, 0];
    const rate = 60 + 14 * n, life = (0.3 + 0.07 * n) * K.k.uKTail.v;
    const k0 = Math.max(0, Math.floor((tau - life) * rate)), k1 = Math.floor(fl * rate);
    for (let k = k0; k <= k1; k++) {
      const ts = k / rate, a = tau - ts;
      if (a < 0 || a > life || ts > fl) continue;
      const q = a / life, sd = r.seed * 0.13 + k * 7.77;
      const ang = hash(sd) * 6.2832, rad = R * (0.2 + 0.5 * hash(sd + 1)) * (0.5 + 0.7 * q);
      let p = this.at(r, ts);
      p = add(add(add(p, side, Math.cos(ang) * rad), up, Math.sin(ang) * rad * 0.6), dir, sp * 0.12 * a - R * 0.4);
      p[1] -= 0.5 * G * 0.35 * a * a;
      const kind = hash(sd + 5) < 0.55 ? P.streamer : hash(sd + 6) < 0.7 ? P.bead : P.foam;
      const fade = (imp < 0 ? 1 : Math.exp(-imp / 0.25)) * Math.pow(1 - q, 0.7);
      if (kind === P.streamer) {
        const half = R * (0.9 * Math.pow(1 - q, 1.6) + 0.05) * (0.7 + 0.5 * hash(sd + 2));
        const len = half * (2.2 + 1.5 * (1 - q));
        this.B.seg(add(p, dir, half * 0.2), add(p, dir, -len), half, fade, sd, P.streamer, q);
      } else if (kind === P.bead) {
        this.B.seg(p, add(add(p, dir, -0.08 - 0.12 * (1 - q)), up, 0.03), 0.04 + 0.04 * hash(sd + 3), fade, sd, P.bead, q);
      } else {
        this.B.seg(p, add(p, dir, -R * 0.3), R * (0.25 + 0.25 * hash(sd + 3)) * (1 - q), fade * 0.8, sd, P.foam, q);
      }
    }
  }

  /** The slosh as a fan of streaks, beads and foam thrown on, arcing down, sliding and thinning on the floor. */
  private sloshPieces(b: Ball, front = false): void {
    const { r, R, imp, rg } = b;
    if (imp > 1.6) return;
    // front (mode 3): only the first water, flung on as long thin streaks and droplets over the liquid sheet, no foam
    const m = Math.round(front ? 50 + 18 * rg[2] : 70 + 22 * rg[2]);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.61 + j * 4.37;
      const th = Math.sign(hash(sd) - 0.5) * Math.pow(Math.abs(hash(sd) - 0.5) * 2, 1.3) * 1.25;
      const a = front ? 0.45 * Math.pow(hash(sd + 1), 1.5) : hash(sd + 1);
      const st = this.strand(b, th, a, imp);
      if (imp - a * 0.12 <= 0) continue;
      const life = front ? 0.55 + 0.35 * hash(sd + 2) : 0.9 + 0.5 * hash(sd + 2), q = imp / life;
      if (q >= 1) continue;
      const k = (1 - smooth(0.55, 1, q)) * (st.land ? 0.85 : 1);
      const vlen = Math.hypot(st.v[0], st.v[1], st.v[2]);
      const kind = hash(sd + 3) < (front ? 0.55 : 0.62) ? P.streamer : front || hash(sd + 4) < 0.8 ? P.bead : P.foam;
      const back = Math.min((kind === P.bead ? 0.012 : front ? 0.07 : 0.045) * vlen, R * (front ? 3.5 : 2.5)) + 0.02;
      const tl: V3 = vlen > 1e-3 ? add(st.p, st.v, -back / vlen) : st.p;
      const half = kind === P.streamer ? R * (front ? 0.22 + 0.2 * (1 - a) : 0.32 + 0.3 * (1 - a)) * (0.7 + 0.6 * hash(sd + 5)) * (st.land ? 1.3 : 1)
        : kind === P.bead ? (0.04 + 0.05 * hash(sd + 5)) * (front ? 0.8 + 0.1 * rg[2] : 1) : R * (0.3 + 0.3 * hash(sd + 5));
      this.B.seg(st.p, tl, half, k, sd, kind, q);
    }
  }

  // ---- mode 2 ----

  /** The tail as one sheet of water: as wide as the ball where it leaves it, tapering, its old end sinking and torn. */
  private sheetTail(b: Ball): void {
    const { r, R, sp, side, tau, fl, imp, tail } = b;
    if (tail < 0.05) return;
    const fade = imp < 0 ? 1 : Math.exp(-imp / 0.22);
    if (fade < 0.02) return;
    this.S.sheet((i, j) => {
      const a = i / (NR - 1), v = (j / (NC - 1)) * 2 - 1;
      const dd = a * tail, s = Math.max(0, fl - dd / sp), age = tau - s;
      const p = this.at(r, s);
      const w = R * (0.92 * Math.pow(1 - a, 1.2) + 0.04) * (1 + 0.3 * age);
      return [p[0] + side[0] * v * w, p[1] - 0.8 * age * age - 0.2 * age + w * 0.55 * (1 - v * v) - R * 0.15, p[2] + side[2] * v * w];
    }, (i) => fade * (1 - smooth(0.75, 1, i / (NR - 1))), imp < 0 ? 0 : imp, 0, r.seed);
  }

  /** The slosh as a fan-shaped sheet: each column a strand of water flying on and falling flat, the first of it the lip. */
  private sloshSheet(b: Ball): void {
    const { r, imp } = b;
    if (imp > 1.6) return;
    const fade = 1 - smooth(0.6, 1.5, imp);
    this.S.sheet((i, j) => {
      const a = i / (NR - 1), th = ((j / (NC - 1)) * 2 - 1) * 1.2;
      return this.strand(b, th, a, imp).p;
    }, (i) => fade * (1 - 0.4 * (i / (NR - 1))), imp, 1, r.seed);
  }

  // ---- mode 4 ----

  /**
   * A point on the travelling crest, `i` s after the hit: column v (-1..1 across), row q (0 the lip's tip .. 1 the
   * thin film back at the break). The crest runs on along the flight as the wet patch's front does, its middle leading,
   * its width the outer ring's chord where it is; its lip curls forward and over, one side first, and the wave collapses
   * into a film by about 0.9 s.
   */
  private crestAt(b: Ball, v: number, q: number, i: number): V3 {
    const { rg, R, dir, side, head, floor } = b, R3 = rg[2];
    const ii = Math.max(0, i - 0.05 * (v + 1));
    const xe = 1.3 * R3 * K.k.uKSlosh.v;
    const xc = xe * (1 - Math.exp(-ii / 0.16)) * (1 - 0.25 * v * v);
    const H = ((R * 1.2 + 0.25 * R3) * smooth(0, 0.07, ii) * (1 - smooth(0.3, 0.85, ii)) + 0.03) * (1 - 0.55 * v * v);
    const curl = smooth(0.04, 0.45, ii);
    const qs = 0.32;
    let x: number, y: number;
    const xs = xc - 0.15 * H;
    if (q >= qs) {
      // the wave's back: from the shoulder down to a thin film at the break
      const t = (q - qs) / (1 - qs);
      x = xs * (1 - t); y = Math.max(0.03, H * Math.pow(1 - t, 2.2));
    } else {
      // the lip: an arc from the shoulder's top, leaving up and on, turning over and down as it curls
      const t = 1 - q / qs, L = 0.6 * H + 0.05, Phi = 0.5 + 2.4 * curl, rho = L / Phi, a0 = 1.0, s = t * L;
      x = xs + rho * (Math.sin(a0) - Math.sin(a0 - s / rho));
      y = Math.max(0.03, H - rho * Math.cos(a0) + rho * Math.cos(a0 - s / rho));
    }
    const hw = Math.sqrt(Math.max(0, R3 * R3 - (x - 0.3 * R3) ** 2)) * 0.9;
    const z = v * hw;
    return [head[0] + dir[0] * x + side[0] * z, floor + y, head[2] + dir[2] * x + side[2] * z];
  }

  private crest(b: Ball): void {
    const { r, imp } = b;
    if (imp > 1.3) return;
    const fade = 1 - smooth(0.75, 1.3, imp);
    this.S.sheet((i, j) => this.crestAt(b, (j / (NC - 1)) * 2 - 1, i / (NR - 1), imp),
      (i) => fade * (0.97 - 0.4 * smooth(0.4, 1, i / (NR - 1))), imp * 0.6, 0.45, r.seed);
  }

  /** Spray torn off the lip as it curls: long streamers and a few unequal drops flung on and up (more on a big splash). */
  private crestSpray(b: Ball): void {
    const { r, R, imp, rg, dir, floor } = b, R3 = rg[2];
    const m = Math.round(4 + 5 * R3);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.83 + j * 5.9, born = 0.07 + 0.3 * hash(sd), a = imp - born, life = 0.45 + 0.3 * hash(sd + 1);
      if (a < 0 || a > life) continue;
      const v = (hash(sd + 2) - 0.5) * 1.7, p0 = this.crestAt(b, v, 0, born);
      const fwd = 2 + 3 * hash(sd + 3) + 0.25 * R3, up = 1.5 + 2.5 * hash(sd + 4) + 0.2 * R3;
      const y = p0[1] + up * a - 0.5 * G * a * a;
      if (y < floor + 0.02) continue;
      const p: V3 = [p0[0] + dir[0] * fwd * a, y, p0[2] + dir[2] * fwd * a];
      const vel: V3 = [dir[0] * fwd, up - G * a, dir[2] * fwd], vl = Math.hypot(vel[0], vel[1], vel[2]) || 1;
      const k = 1 - smooth(0.6, 1, a / life), drop = hash(sd + 5) < 0.3;
      if (drop) this.B.seg(p, add(p, vel, -0.02 / vl), R * (0.12 + 0.22 * hash(sd + 6)), k, sd, P.bead, a);
      else this.B.seg(p, add(p, vel, -(0.08 + 0.06 * hash(sd + 6)) * Math.min(vl, 6) / vl), R * (0.15 + 0.3 * hash(sd + 7)), k, sd, P.streamer, a);
    }
  }

  // ---- mode 5 ----

  /**
   * Where a piece of the pop is `T` s after it: thrown off the break in direction th to land `D` on, `vy` up; slowed in
   * the air so it lands at D. Its landing time and whether it has landed.
   */
  private flung(b: Ball, th: number, D: number, vy: number, T: number): { p: V3; v: V3; tl: number; u: V3 } {
    const c = Math.cos(th), s = Math.sin(th), u: V3 = [b.dir[0] * c + b.side[0] * s, 0, b.dir[2] * c + b.side[2] * s];
    const h = Math.max(0.05, b.head[1] - b.floor);
    const tl = (vy + Math.sqrt(vy * vy + 2 * G * h)) / G, tau = 0.22, norm = 1 - Math.exp(-tl / tau);
    const Tc = Math.min(T, tl), e = 1 - Math.exp(-Tc / tau);
    const dist = (D * e) / norm, vh = T < tl ? (D / tau) * (1 - e) / norm : 0;
    const y = T < tl ? b.head[1] + vy * T - 0.5 * G * T * T : b.floor + 0.02;
    return { p: [b.head[0] + u[0] * dist, Math.max(b.floor + 0.02, y), b.head[2] + u[2] * dist], v: [u[0] * vh, T < tl ? vy - G * T : 0, u[2] * vh], tl, u };
  }

  /**
   * The water balloon popping: its skin bursts in a flash of torn foam, and the water inside is flung out at once as
   * petals of sheet, streamers and blobs of uneven sizes, radial but thrown farther on along the flight (the sim's outer
   * ring's reach), falling and splattering onto the floor into the wet patch. More runes: a bigger, more violent pop.
   */
  private pop(b: Ball, pieces = true, crown = true): void {
    const { r, R, imp, rg, head } = b, R3 = rg[2], Rb = R * 1.25;
    const g = Math.min(1, Math.max(0, (b.n - 2) / 3)), slosh = K.k.uKSlosh.v;
    // the rupture: the skin blown out white for an instant
    if (imp < 0.06) {
      const k = imp / 0.06;
      this.place(head, Rb * (1 + (0.4 + 0.5 * g) * k), b.dir, [1, 1 - 0.3 * k, 1], r.seed, 0.4, 0, 1.5 + (1 - k));
    }
    // a big pop: heavy sheets of water thrown on along the flight on top of the crown
    const heavy = g > 0.3 ? 2 : 0;
    // petals: the burst skin and the water behind it thrown out as sheets, a crown opening and falling flat
    // (short-lived and torn: they tear into the streamers, which carry the water out to the reach)
    if (imp < 0.4 && crown) {
      // a few wide, torn sheets rooted round the burst skin (not at one centre point, which reads as an umbrella's ribs),
      // their outer edges ragged
      const np = 4 + Math.round(2 * g), fade = 1 - smooth(0.12, 0.4, imp);
      for (let p = 0; p < np + heavy; p++) {
        const fw = p >= np, sd = r.seed * 0.37 + p * 7.13;
        // the heavy ones: either side of the flight line, thrown farther and lower
        const th0 = fw ? (p - np - 0.5) * 0.7 + (hash(sd) - 0.5) * 0.3 : ((p + 0.7 * hash(sd)) / np) * Math.PI * 2 - Math.PI;
        const w = fw ? 0.38 : (Math.PI / np) * (0.75 + 0.3 * hash(sd + 1));
        const reach = (fw ? 0.75 + 0.15 * hash(sd + 2) : 0.4 + 0.25 * hash(sd + 2)) * slosh, vy0 = (fw ? 1.2 : 1.5 + 1.5 * g) * (0.7 + 0.6 * hash(sd + 3));
        this.S.sheet((i, j) => {
          const s = i / (NR - 1), cj = (j / (NC - 1)) * 2 - 1, th = th0 + cj * w;
          const rag = 1 + (0.22 * Math.sin(cj * 5.3 + sd) + 0.12 * Math.sin(cj * 11.7 + sd * 1.7)) * (1 - s);
          const D = farR(R3, th) * reach * (1 - 0.75 * s) * rag + Rb * 0.75;
          return this.flung(b, th, D, vy0 * (1 - 0.6 * s), imp).p;
        }, (i) => fade * smooth(0, 0.025, imp) * (1 - 0.25 * (i / (NR - 1))), imp * 2.5, 0.12, sd);
      }
    }
    if (!pieces) return;
    // streamers and blobs, uneven, thrown out in every direction and more of them on along the flight
    // (few and big, sizes spread wide: a few heavy gouts, some medium, a handful small; never a field of equal chips)
    const m = Math.round(8 + 8 * g + R3);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.71 + j * 3.37;
      const th = hash(sd) < 0.45 ? (hash(sd + 1) - 0.5) * 1.5 : (hash(sd + 1) - 0.5) * Math.PI * 2;
      const D = farR(R3, th) * (0.55 + 0.5 * hash(sd + 2)) * slosh, vy = (0.8 + 2.0 * hash(sd + 3)) * (1 + 0.4 * g);
      // the first few are gouts: heavy chunks of the balloon's own water (its solid body), arcing down and flattening
      // into splats; even a small pop has three
      const ng = 3 + Math.round(5 * g), gout = j < ng;
      const sz = gout ? R * (0.22 + 0.38 * hash(sd + 4)) * (1 + 0.2 * g) : R * (0.18 + 0.75 * hash(sd + 4) ** 1.3) * (1 + 0.3 * g), kd = gout ? 1 : hash(sd + 5);
      // (the gouts carry the ball's momentum: thrown on and to the sides, low, landing within about 0.35 s)
      // (spread evenly across the forward arc, jittered: never all to one side)
      const tg = ((j + 0.2 + 0.6 * hash(sd + 9)) / ng - 0.5) * 2.6;
      const f = gout ? this.flung(b, tg, farR(R3, tg) * (0.6 + 0.35 * hash(sd + 2)) * slosh, -1.5 + 1.8 * hash(sd + 3), imp) : this.flung(b, th, D, vy, imp), vl = Math.hypot(f.v[0], f.v[1], f.v[2]) || 1;
      if (gout) {
        // drawn as torn streamers (soft ragged edges, stretched along the throw), two overlapping of unequal width so
        // no two read alike; never a disc with a rim
        const a = imp - f.tl;
        if (a < 0) {
          const len = sz * 0.9 * Math.min(vl, 8) / 8;
          this.B.seg(f.p, add(f.p, f.v, -len / vl), sz * 1.05, 1, sd, P.drop, imp);
          const off: V3 = [f.v[2] / vl * sz * 0.35, 0, -f.v[0] / vl * sz * 0.35];
          this.B.seg(add(f.p, off, 1), add(add(f.p, off, 1), f.v, -0.6 * len / vl), sz * (0.35 + 0.3 * hash(sd + 10)), 0.9, sd + 1, P.drop, imp);
        } else if (a < 0.55) this.splat(f.p, f.u, sz * 1.05, a, sd);
        continue;
      }
      if (imp < f.tl) {
        // a blob is a short fat streamer (water, not a ball with an outline); the rest long streamers and a few drops
        const len = sz * (0.3 + 0.9 * Math.min(vl, 8) / 8);
        this.B.seg(f.p, add(f.p, f.v, -len / vl), kd < 0.35 ? sz * 1.2 : sz * 0.7, smooth(0, 0.02, imp), sd, P.drop, imp);
        // a big one is two lobes still joined (a gout tearing in two), not a single bead or a long smear
        if (sz > R * 0.5) {
          const off: V3 = [f.v[2] / vl * sz * 0.6, 0.15 * sz, -f.v[0] / vl * sz * 0.6];
          this.B.seg(add(f.p, off, 1), add(add(f.p, off, 1), f.v, -0.7 * len / vl), sz * (0.5 + 0.3 * hash(sd + 11)), smooth(0, 0.02, imp), sd + 2, P.drop, imp);
        }
      } else if (imp - f.tl < 0.5 && sz > R * 0.3) this.splat(f.p, f.u, kd < 0.35 ? sz * 1.2 : sz * 0.7, imp - f.tl, sd);
    }
  }

  /**
   * A drop landed `a` s ago at p, flying along u: it slaps flat where it lands and spreads a little, sliding on only a
   * short way against the floor's friction (never shooting on), then soaks away into the wet patch.
   */
  private splat(p: V3, u: V3, half: number, a: number, sd: number): void {
    const sp = smooth(0, 0.06, a), slide = half * 0.5 * (1 - Math.exp(-a / 0.05)), gone = 1 - smooth(0.12, 0.5, a);
    // (head and tail about the middle, so it lies round, not as a cone)
    this.B.seg(add(p, u, slide + half * 0.15), add(p, u, slide - half * 0.15), half * (1.3 + 0.6 * sp), 0.95 * gone, sd, P.splat, a / 0.5);
  }

  // ---- mode 6 ----

  private waterSlot(i: number): WaterSlot {
    while (this.novas.length <= i) { const s = new WaterSlot(733 + this.novas.length * 19, this.heightAt); this.novas.push(s); this.group.add(s.group); }
    return this.novas[i];
  }

  /**
   * After the pop, the Water nova's own splash (water.ts: the foam wall thrown out under drag, its beads, the bluish wet
   * floor) carries the water out, as one splash whose reach is the sim's outer ring: its centre slides on along the flight
   * to the outer ring's as it spreads (so it runs on farther than back), its wall taller and its beads thrown farther
   * toward the way the ball flew.
   */
  private nova(s: WaterSlot, b: Ball, td: number, lights: SpellLights | null): void {
    const { head, dir, rg, r, imp } = b, R3 = rg[2], on = K.k.uKAhead.v;
    const k = Math.min(1, waterSplashFront(R3, imp) / (R3 * 1.05));
    const cx = head[0] + dir[0] * on * R3 * k, cz = head[2] + dir[2] * on * R3 * k;
    drawWaterSplash(s, {
      key: `mud:${r.slot}:${r.t0}`, a: imp, clock: td, R: R3 * K.k.uKSlosh.v, douse: false, cx, cy: cz, beadX: head[0], beadY: head[2],
      wetX: cx, wetY: cz, coverX: head[0] + dir[0] * on * R3, coverY: head[2] + dir[2] * on * R3,
      face: Math.atan2(dir[2], dir[0]), half: Math.PI, lead: K.k.uKLead.v, sheen: 0.2,
    }, this.heightAt, lights);
  }

  // ---- mode 7 ----

  private sheetSplash(s: SplashSheet, b: Ball): void {
    const { head, dir, rg, r, imp } = b, R3 = rg[2] * K.k.uKSlosh.v;
    const cx = head[0] + dir[0] * 0.3 * R3, cz = head[2] + dir[2] * 0.3 * R3, p = R3 * 1.6 + 0.6;
    s.decal.cover({ x0: cx - p, z0: cz - p, x1: cx + p, z1: cz + p });
    s.u.uC.value.set(head[0], head[2]); s.u.uDir.value.set(dir[0], dir[2]); s.u.uR3.value = R3;
    s.u.uAge.value = imp; s.u.uSalt.value = Math.floor(r.seed % 997); s.u.uK.value = 1;
  }

  // ---- mode 8 ----

  private spraySheet(s: RadialSheet, b: Ball): void {
    const { head, dir, rg, imp } = b, u = s.u;
    s.sheet.mesh.visible = imp < 0.8;
    u.uTime.value = imp; u.uR3.value = rg[2] * K.k.uKSlosh.v; u.uO.value.set(head[0], head[2]); u.uDir2.value.set(dir[0], dir[2]);
    u.uFloor.value = b.floor; u.uH0.value = Math.max(0.1, head[1] - b.floor); u.uLift.value = 0.25 + 0.12 * rg[2];
  }

  // ---- every mode ----

  /** Drips falling out of the ball's tail as it flies, and specks of silt. */
  /** `big`: mode 5's balloon sheds bigger, uneven drips, teal streaks that read at the game camera. */
  private drips(b: Ball, big = false): void {
    const { r, n, R, side, tau, fl } = b;
    const rate = 22 + 6 * n, life = 0.5;
    const k0 = Math.max(0, Math.floor((tau - life) * rate)), k1 = Math.floor(fl * rate);
    for (let k = k0; k <= k1; k++) {
      const ts = k / rate, a = tau - ts;
      if (a < 0 || a > life || ts > fl) continue;
      const sd = r.seed * 0.29 + k * 3.91;
      // uneven: some skipped, the rest shed at jittered moments (never an evenly spaced row of beads); mode 5 sheds in
      // clusters with gaps between them (a run of 3 moments on or off together), fewer of them
      if (hash(sd + 7) < (big ? 0.3 : 0.45)) continue;
      if (big && hash(r.seed * 0.13 + Math.floor(k / 3) * 7.7) < 0.35) continue;
      const p0 = this.at(r, ts - hash(sd + 8) * 0.8 / rate);
      const off = (hash(sd) - 0.5) * R * 1.2;
      const y = p0[1] - R * 0.5 - 0.5 * G * a * a, fy = this.heightAt(p0[0], p0[2]);
      if (y < fy) continue;
      const p: V3 = [p0[0] + side[0] * off, y, p0[2] + side[2] * off];
      const kk = 1 - smooth(0.7, 1, a / life);
      if (big) {
        // sizes spread wide, a few long dribbles, fading quickly
        const sz = (0.05 + 0.16 * hash(sd + 2) ** 2) * (0.8 + 0.15 * n), dl = hash(sd + 3) < 0.2 ? 4 : 1.2;
        const kq = 1 - smooth(0.35, 0.7, a / life);
        this.B.seg(p, [p[0] - b.dir[0] * sz * dl, p[1] + sz * (0.5 + 0.4 * dl) + G * a * 0.04, p[2] - b.dir[2] * sz * dl], sz, kq, sd, P.drop, 0);
      } else this.B.seg(p, [p[0], p[1] + 0.05 + G * a * 0.02, p[2]], (0.045 + 0.04 * hash(sd + 2)) * (0.8 + 0.15 * n), kk, sd, P.bead, 0);
    }
  }

  /** The slosh's lip torn into beads and foam (all modes: few in mode 1, which is all pieces), and a burst on the break. */
  private sloshEdge(b: Ball, mode: number): void {
    const { r, R, imp, head, dir, side, rg } = b;
    if (imp > 1.2) return;
    // the burst on the break: foam and beads flung up and on, short
    // (more, higher and further on a big splash: the burst of water a full charge needs)
    const m0 = Math.round(8 + 7 * rg[2]), big = 0.7 + 0.15 * rg[2];
    for (let j = 0; j < m0; j++) {
      const sd = r.seed * 0.77 + j * 6.1, life = 0.35 + 0.3 * hash(sd), q = imp / life;
      if (q >= 1) continue;
      const th = (hash(sd + 1) - 0.5) * 2.2, c = Math.cos(th), s = Math.sin(th);
      const spd = (2.5 + 4 * hash(sd + 2)) * big, vy = (1.5 + 3 * hash(sd + 3)) * big;
      const u: V3 = [dir[0] * c + side[0] * s, 0, dir[2] * c + side[2] * s];
      const y = Math.max(b.floor + 0.03, head[1] + vy * imp - 0.5 * G * imp * imp);
      const p: V3 = [head[0] + u[0] * spd * imp, y, head[2] + u[2] * spd * imp];
      const foam = hash(sd + 4) < 0.08;
      if (foam) this.B.seg(p, add(p, u, -R * 0.4), R * (0.3 + 0.35 * hash(sd + 5)) * (1 + q), 1 - smooth(0.4, 1, q), sd, P.foam, q);
      else this.B.seg(p, [p[0] - u[0] * spd * 0.012, p[1] - (vy - G * imp) * 0.012, p[2] - u[2] * spd * 0.012], (0.04 + 0.05 * hash(sd + 5)) * (0.8 + 0.1 * rg[2]), 1 - smooth(0.6, 1, q), sd, P.bead, q);
    }
    if (mode === 1) return;
    // beads off the slosh's lip, on the strands' fronts
    const m = Math.round(16 + 9 * rg[2]);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.53 + j * 8.3, th = (hash(sd) - 0.5) * 2.5, a = 0.05 * hash(sd + 1);
      const st = this.strand(b, th + (hash(sd + 2) - 0.5) * 0.2, a, imp - 0.02 * hash(sd + 3));
      if (st.land && imp > 0.7) continue;
      const vl = Math.hypot(st.v[0], st.v[1], st.v[2]);
      const p = add(st.p, st.v, vl > 1e-3 ? 0.06 * hash(sd + 4) : 0);
      const tl = vl > 1e-3 ? add(p, st.v, -0.01) : p;
      this.B.seg(p, tl, (0.04 + 0.05 * hash(sd + 5)) * (0.8 + 0.1 * rg[2]), (1 - smooth(0.5, 0.9, imp)), sd, P.bead, imp);
    }
  }

  /** A charged ball going through a body: a splash of beads and a streamer or two carried on past it. */
  private passSplash(b: Ball, h: MissileRec['through'][number]): void {
    const { r, R, dir, side } = b, t0 = b.tau - (h.t - r.t0);
    if (t0 < 0 || t0 > 0.6) return;
    const y0 = this.heightAt(h.x, h.z) + r.y, floor = this.heightAt(h.x, h.z);
    for (let j = 0; j < 10 + 2 * b.n; j++) {
      const sd = r.seed * 0.37 + h.who * 11 + j * 9.3, life = 0.35 + 0.25 * hash(sd + 1);
      if (t0 > life) continue;
      const th = (hash(sd + 2) - 0.5) * 1.8, spd = 3 + 5 * hash(sd + 3), vy = 1 + 2.5 * hash(sd + 4);
      const u: V3 = [dir[0] * Math.cos(th) + side[0] * Math.sin(th), 0, dir[2] * Math.cos(th) + side[2] * Math.sin(th)];
      const y = Math.max(floor + 0.03, y0 + vy * t0 - 0.5 * G * t0 * t0);
      const p: V3 = [h.x + u[0] * spd * t0, y, h.z + u[2] * spd * t0];
      const tl: V3 = [p[0] - u[0] * spd * 0.03, p[1] - (vy - G * t0) * 0.03, p[2] - u[2] * spd * 0.03];
      const streamer = j < 3;
      this.B.seg(p, streamer ? add(p, u, -R * 1.2) : tl, streamer ? R * 0.35 : 0.04 + 0.04 * hash(sd + 5), 1 - smooth(0.5, 1, t0 / life), sd, streamer ? P.streamer : P.bead, t0);
    }
  }

  private wet(w: Wet, b: Ball): void {
    const { head, dir, rg, r, imp } = b, R3 = rg[2];
    const cx = head[0] + dir[0] * 0.3 * R3, cz = head[2] + dir[2] * 0.3 * R3, p = R3 * 1.35 + 0.5;
    w.decal.cover({ x0: cx - p, z0: cz - p, x1: cx + p, z1: cz + p });
    w.u.uC.value.set(head[0], head[2]); w.u.uDir.value.set(dir[0], dir[2]); w.u.uR.value.set(rg[0], rg[1], rg[2]);
    w.u.uAge.value = imp; w.u.uSalt.value = (r.seed % 97) * 0.53; w.u.uK.value = K.k.uKWet.v; w.u.uRings.value = K.k.uKRings.v;
  }

  shake(t: number): THREE.Vector3 | null {
    this.jolt.set(0, 0, 0);
    for (const h of this.hits) {
      const s = t - h.t;
      if (s < 0 || s > 0.3 || h.n < 2) continue;
      const a = Math.min(0.05, 0.011 * (h.n - 1.6)) * Math.exp(-s / 0.08) * Math.cos(s * 55);
      this.jolt.x += h.ux * a; this.jolt.z += h.uz * a;
    }
    return this.jolt;
  }

  reset(): void {
    this.B.begin(); this.B.end(); this.S.n = 0; this.S.end();
    for (const v of this.vols) v.mesh.visible = false;
    for (const w of this.wets) w.decal.mesh.visible = false;
    for (const s of this.novas) s.hide();
    for (const s of this.splashes) s.decal.mesh.visible = false;
    for (const s of this.radials) s.sheet.mesh.visible = false;
    this.balls.count = 0; this.hits.length = 0;
  }
  dispose(): void {
    for (const s of this.radials) s.sheet.dispose();
    this.B.dispose(); this.S.dispose(); for (const v of this.vols) v.dispose(); for (const w of this.wets) w.decal.dispose();
    for (const s of this.splashes) s.decal.dispose();
    for (const s of this.novas) s.dispose();
    this.balls.geometry.dispose(); (this.balls.material as THREE.Material).dispose();
  }
}
